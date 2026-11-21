import db from '../db.js';

const latestIngestionJoin = `
  LEFT JOIN LATERAL (
    SELECT id, stage, progress, error, started_at, completed_at
    FROM ingestion_jobs
    WHERE book_id = b.id
    ORDER BY started_at DESC, id DESC
    LIMIT 1
  ) latest_ingestion ON TRUE`;

const latestIngestionFields = `
  CASE WHEN latest_ingestion.id IS NULL THEN NULL ELSE json_build_object(
    'ingestion_id', latest_ingestion.id,
    'stage', latest_ingestion.stage,
    'progress', latest_ingestion.progress,
    'error', latest_ingestion.error,
    'started_at', latest_ingestion.started_at,
    'completed_at', latest_ingestion.completed_at
  ) END AS ingestion`;

function createBookError(message, status, code) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function numericValue(value) {
  return Number(value || 0);
}

export async function listBooks() {
  const result = await db.query(
    `SELECT b.id, b.title, b.filename, b.total_pages, b.status, b.created_at, b.updated_at,
            ${latestIngestionFields}
     FROM books b
     ${latestIngestionJoin}
     ORDER BY b.created_at DESC, b.id`,
  );
  return result.rows;
}

export async function getBookById(bookId) {
  const result = await db.query(
    `SELECT b.id, b.title, b.filename, b.total_pages, b.status, b.created_at, b.updated_at,
            (SELECT COUNT(*)::int FROM book_pages WHERE book_id = b.id) AS page_count,
            (SELECT COUNT(*)::int FROM book_chunks WHERE book_id = b.id) AS chunk_count,
            (SELECT COUNT(*)::int FROM chapter_summaries WHERE book_id = b.id) AS summary_count,
            ${latestIngestionFields}
     FROM books b
     ${latestIngestionJoin}
     WHERE b.id = $1`,
    [bookId],
  );
  return result.rows[0] || null;
}

export async function getBookAnalytics(bookId) {
  const book = await db.query('SELECT id FROM books WHERE id = $1', [bookId]);
  if (book.rowCount === 0) return null;

  const [totalsResult, operationResult, modelResult] = await Promise.all([
    db.query(
      `SELECT COUNT(*)::int AS event_count,
              COALESCE(SUM(input_tokens), 0)::bigint AS input_tokens,
              COALESCE(SUM(output_tokens), 0)::bigint AS output_tokens,
              COALESCE(SUM(input_tokens + output_tokens), 0)::bigint AS total_tokens,
              COALESCE(SUM(cost), 0)::float8 AS cost
       FROM usage_events
       WHERE book_id = $1`,
      [bookId],
    ),
    db.query(
      `SELECT operation,
              COALESCE(SUM(input_tokens), 0)::bigint AS input_tokens,
              COALESCE(SUM(output_tokens), 0)::bigint AS output_tokens,
              COALESCE(SUM(input_tokens + output_tokens), 0)::bigint AS total_tokens,
              COALESCE(SUM(cost), 0)::float8 AS cost
       FROM usage_events
       WHERE book_id = $1
       GROUP BY operation
       ORDER BY operation`,
      [bookId],
    ),
    db.query(
      `SELECT model,
              COALESCE(SUM(input_tokens), 0)::bigint AS input_tokens,
              COALESCE(SUM(output_tokens), 0)::bigint AS output_tokens,
              COALESCE(SUM(input_tokens + output_tokens), 0)::bigint AS total_tokens,
              COALESCE(SUM(cost), 0)::float8 AS cost
       FROM usage_events
       WHERE book_id = $1
       GROUP BY model
       ORDER BY model`,
      [bookId],
    ),
  ]);
  const totals = totalsResult.rows[0];

  return {
    totals: {
      event_count: numericValue(totals.event_count),
      input_tokens: numericValue(totals.input_tokens),
      output_tokens: numericValue(totals.output_tokens),
      total_tokens: numericValue(totals.total_tokens),
      cost: numericValue(totals.cost),
    },
    by_operation: operationResult.rows.map(row => ({
      ...row,
      input_tokens: numericValue(row.input_tokens),
      output_tokens: numericValue(row.output_tokens),
      total_tokens: numericValue(row.total_tokens),
      cost: numericValue(row.cost),
    })),
    by_model: modelResult.rows.map(row => ({
      ...row,
      input_tokens: numericValue(row.input_tokens),
      output_tokens: numericValue(row.output_tokens),
      total_tokens: numericValue(row.total_tokens),
      cost: numericValue(row.cost),
    })),
  };
}

export async function queueBookReindex(bookId) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const bookResult = await client.query(
      'SELECT id, status FROM books WHERE id = $1 FOR UPDATE',
      [bookId],
    );
    if (bookResult.rowCount === 0) {
      throw createBookError('Book not found', 404, 'NOT_FOUND');
    }

    const activeJob = await client.query(
      `SELECT id FROM ingestion_jobs
       WHERE book_id = $1 AND stage NOT IN ('completed', 'failed')
       LIMIT 1`,
      [bookId],
    );
    if (bookResult.rows[0].status === 'processing' || activeJob.rowCount > 0) {
      throw createBookError('Book ingestion is already in progress', 409, 'INGESTION_IN_PROGRESS');
    }

    const ingestion = await client.query(
      `INSERT INTO ingestion_jobs (book_id, stage, progress, error)
       VALUES ($1, 'uploading', 0, NULL)
       RETURNING id`,
      [bookId],
    );
    await client.query(
      `UPDATE books SET status = 'uploaded', updated_at = NOW() WHERE id = $1`,
      [bookId],
    );
    await client.query('COMMIT');

    return {
      book_id: bookId,
      ingestion_id: ingestion.rows[0].id,
      status: 'started',
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
