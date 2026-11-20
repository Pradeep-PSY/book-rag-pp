import { pathToFileURL } from 'url';
import fs from 'fs/promises';
import path from 'path';
import db from '../db.js';
import { chunkPages, preprocessPages } from '../services/chunk.service.js';
import { createBookPages } from '../services/pdf.service.js';
import { createPageRangeSummaries } from '../services/summary.service.js';
import { insertChunks } from '../services/vector.service.js';
import { recordUsage } from '../services/usage.service.js';
import { generateEmbeddings, EMBEDDING_MODEL } from '../utils/embedding-client.js';
import { embeddingBatchSize } from '../utils/config.js';
import { getPdfPath } from '../utils/file-storage.js';
import { extractPdfDocument } from '../utils/pdf-extractor.js';

const POLL_INTERVAL_MS = 1000;

async function claimPendingJob() {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT id, book_id
       FROM ingestion_jobs
       WHERE stage = 'uploading'
       ORDER BY started_at
       LIMIT 1
       FOR UPDATE SKIP LOCKED
      `,
    );
    if (result.rowCount === 0) {
      await client.query('COMMIT');
      return null;
    }

    const job = result.rows[0];
    await client.query(
      `UPDATE ingestion_jobs
       SET stage = 'extracting', progress = 5, error = NULL
       WHERE id = $1`,
      [job.id],
    );
    await client.query(
      `UPDATE books SET status = 'processing', updated_at = NOW() WHERE id = $1`,
      [job.book_id],
    );
    await client.query('COMMIT');
    return job;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function updateJob(jobId, stage, progress) {
  await db.query(
    `UPDATE ingestion_jobs SET stage = $2, progress = $3 WHERE id = $1`,
    [jobId, stage, progress],
  );
}

async function failJob(job, error) {
  const message = error.message || 'PDF ingestion failed';
  await db.query(
    `UPDATE ingestion_jobs
     SET stage = 'failed', error = $2, completed_at = NOW()
     WHERE id = $1`,
    [job.id, message],
  );
  await db.query(
    `UPDATE books SET status = 'failed', updated_at = NOW() WHERE id = $1`,
    [job.book_id],
  );
}

/**
 * Process one claimed ingestion job from PDF extraction through summaries.
 * @param {{id:string, book_id:string}} job Claimed job.
 */
export async function processIngestionJob(job) {
  try {
    const pdfBuffer = await fs.readFile(getPdfPath(job.book_id));
    const { pages: extractedPages, chapters } = await extractPdfDocument(pdfBuffer);
    const pages = preprocessPages(extractedPages);
    if (pages.length === 0 || !pages.some(page => page.content.length > 0)) {
      const error = new Error(
        'NO_EXTRACTABLE_TEXT: This PDF contains no extractable text. Scanned or image-only PDFs are not supported.',
      );
      error.code = 'NO_EXTRACTABLE_TEXT';
      throw error;
    }

    await createBookPages(job.book_id, pages.length, pages);
    await updateJob(job.id, 'chunking', 25);
    const chunks = chunkPages(pages);
    if (chunks.length === 0) throw new Error('NO_EXTRACTABLE_TEXT: No text remained after preprocessing.');

    await db.query('DELETE FROM book_chunks WHERE book_id = $1', [job.book_id]);
    await updateJob(job.id, 'embedding', 40);
    for (let offset = 0; offset < chunks.length; offset += embeddingBatchSize) {
      const batch = chunks.slice(offset, offset + embeddingBatchSize);
      const result = await generateEmbeddings(batch.map(chunk => chunk.content), 'RETRIEVAL_DOCUMENT');
      await recordUsage(job.book_id, EMBEDDING_MODEL, 'document_embedding', {
        inputTokens: result.inputTokens,
        outputTokens: 0,
      });
      await insertChunks(
        job.book_id,
        batch.map((chunk, index) => ({ ...chunk, embedding: result.embeddings[index] })),
      );
      const progress = 40 + Math.floor(((offset + batch.length) / chunks.length) * 40);
      await updateJob(job.id, 'embedding', progress);
    }

    await updateJob(job.id, 'summarizing', 85);
    await createPageRangeSummaries(job.book_id, pages, chapters);
    await db.query(
      `UPDATE books SET status = 'ready', updated_at = NOW() WHERE id = $1`,
      [job.book_id],
    );
    await db.query(
      `UPDATE ingestion_jobs
       SET stage = 'completed', progress = 100, error = NULL, completed_at = NOW()
       WHERE id = $1`,
      [job.id],
    );
  } catch (error) {
    await failJob(job, error);
    throw error;
  }
}

/**
 * Poll and process pending PDF ingestion jobs.
 */
export async function runWorker() {
  console.log('[INGEST-WORKER] Started');
  while (true) {
    try {
      const job = await claimPendingJob();
      if (!job) {
        await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS));
        continue;
      }
      try {
        await processIngestionJob(job);
        console.log(`[INGEST-WORKER] Completed job ${job.id}`);
      } catch (error) {
        console.error(`[INGEST-WORKER] Job ${job.id} failed:`, error.message);
      }
    } catch (error) {
      console.error('[INGEST-WORKER] Poll failed:', error);
      await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runWorker().catch(error => {
    console.error('[INGEST-WORKER] Fatal error:', error);
    process.exitCode = 1;
  });
}
