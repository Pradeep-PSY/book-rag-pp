import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dbQuery: vi.fn(),
  readFile: vi.fn(),
  extractPdfPages: vi.fn(),
  createBookPages: vi.fn(),
  createPageRangeSummaries: vi.fn(),
  insertChunks: vi.fn(),
  recordUsage: vi.fn(),
  generateEmbeddings: vi.fn(),
}));

vi.mock('../db.js', () => ({ default: { query: mocks.dbQuery } }));
vi.mock('fs/promises', () => ({ default: { readFile: mocks.readFile } }));
vi.mock('../utils/pdf-extractor.js', () => ({
  extractPdfDocument: async (...args) => ({
    pages: await mocks.extractPdfPages(...args),
    chapters: [],
  }),
}));
vi.mock('../services/pdf.service.js', () => ({ createBookPages: mocks.createBookPages }));
vi.mock('../services/summary.service.js', () => ({
  createPageRangeSummaries: mocks.createPageRangeSummaries,
}));
vi.mock('../services/vector.service.js', () => ({ insertChunks: mocks.insertChunks }));
vi.mock('../services/usage.service.js', () => ({ recordUsage: mocks.recordUsage }));
vi.mock('../utils/embedding-client.js', () => ({
  EMBEDDING_MODEL: 'gemini-embedding-001',
  generateEmbeddings: mocks.generateEmbeddings,
}));
vi.mock('../utils/config.js', () => ({
  chunkSizeChars: 1200,
  chunkOverlapChars: 200,
  embeddingBatchSize: 64,
}));
vi.mock('../utils/file-storage.js', () => ({ getPdfPath: bookId => `/uploads/${bookId}.pdf` }));

import { processIngestionJob } from './ingest-worker.js';

describe('PDF ingestion worker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.dbQuery.mockResolvedValue({ rowCount: 1, rows: [] });
    mocks.readFile.mockResolvedValue(Buffer.from('%PDF-'));
    mocks.extractPdfPages.mockResolvedValue([
      { page_number: 1, content: 'Small habits compound over time.' },
      { page_number: 2, content: 'Improvements become significant.' },
    ]);
    mocks.generateEmbeddings.mockImplementation(async texts => ({
      embeddings: texts.map(() => Array(768).fill(0.2)),
      inputTokens: 20,
    }));
  });

  it('extracts, stores, embeds, summarizes, and completes a text PDF', async () => {
    await processIngestionJob({ id: 'job-id', book_id: 'book-id' });

    expect(mocks.createBookPages).toHaveBeenCalledWith(
      'book-id',
      2,
      expect.arrayContaining([expect.objectContaining({ page_number: 1 })]),
    );
    expect(mocks.generateEmbeddings).toHaveBeenCalledWith(
      [expect.stringContaining('Small habits')],
      'RETRIEVAL_DOCUMENT',
    );
    expect(mocks.insertChunks).toHaveBeenCalledWith(
      'book-id',
      [expect.objectContaining({ embedding: Array(768).fill(0.2) })],
    );
    expect(mocks.createPageRangeSummaries)
      .toHaveBeenCalledWith('book-id', expect.any(Array), []);
    expect(mocks.recordUsage).toHaveBeenCalledWith(
      'book-id',
      'gemini-embedding-001',
      'document_embedding',
      { inputTokens: 20, outputTokens: 0 },
    );
    expect(mocks.dbQuery).toHaveBeenCalledWith(expect.stringContaining("status = 'ready'"), ['book-id']);
    expect(mocks.dbQuery).toHaveBeenCalledWith(
      expect.stringContaining("stage = 'completed'"),
      ['job-id'],
    );
  });

  it('marks scanned or empty PDFs failed with an actionable message', async () => {
    mocks.extractPdfPages.mockResolvedValue([{ page_number: 1, content: '' }]);

    await expect(processIngestionJob({ id: 'job-id', book_id: 'book-id' }))
      .rejects.toThrow('Scanned or image-only PDFs are not supported');

    expect(mocks.dbQuery).toHaveBeenCalledWith(
      expect.stringContaining("stage = 'failed'"),
      ['job-id', expect.stringContaining('NO_EXTRACTABLE_TEXT')],
    );
    expect(mocks.generateEmbeddings).not.toHaveBeenCalled();
  });
});
