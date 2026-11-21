import { Router } from 'express';
import { z } from 'zod';
import { uploadPdf } from '../middleware/upload.js';
import { uploadPdfController } from '../controllers/pdf.controller.js';
import db from '../db.js';
import {
  getBookAnalytics,
  getBookById,
  listBooks,
  queueBookReindex,
} from '../services/books.service.js';

const router = Router();
const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

async function getBookIdOr404(bookId) {
  const parsed = z.string().uuid().safeParse(bookId);
  if (!parsed.success) {
    const error = new Error('Book ID must be a UUID');
    error.status = 400;
    error.code = 'INVALID_BOOK_ID';
    throw error;
  }
  const parsedBookId = parsed.data;
  const book = await db.query('SELECT id FROM books WHERE id = $1', [parsedBookId]);
  if (book.rowCount === 0) {
    const error = new Error('Book not found');
    error.status = 404;
    error.code = 'NOT_FOUND';
    throw error;
  }
  return parsedBookId;
}

function sendPaginationError(error, next) {
  if (error instanceof z.ZodError) {
    error.status = 400;
    error.code = 'INVALID_QUERY';
  }
  next(error);
}

/**
 * POST /api/books/upload
 * - Expects multipart/form-data with a single file field named 'file'
 * - Enforces 50 MB limit and PDF MIME type via uploadPdf middleware
 * - Saves the PDF, creates a book row and queues ingestion
 * - Returns { book_id, ingestion_id, status: 'started' } with HTTP 202
 */
router.post('/upload', uploadPdf.single('file'), uploadPdfController);

router.get('/', async (req, res, next) => {
  try {
    return res.json({ books: await listBooks() });
  } catch (error) {
    return next(error);
  }
});

router.post('/:bookId/reindex', async (req, res, next) => {
  try {
    const bookId = await getBookIdOr404(req.params.bookId);
    const result = await queueBookReindex(bookId);
    return res.status(202).json(result);
  } catch (error) {
    return next(error);
  }
});

router.get('/:bookId/analytics', async (req, res, next) => {
  try {
    const bookId = await getBookIdOr404(req.params.bookId);
    const analytics = await getBookAnalytics(bookId);
    if (!analytics) {
      return res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Book not found' },
      });
    }
    return res.json(analytics);
  } catch (error) {
    return next(error);
  }
});

router.get('/:bookId', async (req, res, next) => {
  try {
    const bookId = await getBookIdOr404(req.params.bookId);
    const book = await getBookById(bookId);
    if (!book) {
      return res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Book not found' },
      });
    }
    return res.json({ book });
  } catch (error) {
    return next(error);
  }
});

router.get('/:bookId/ingestion', async (req, res, next) => {
  try {
    const bookId = await getBookIdOr404(req.params.bookId);
    const result = await db.query(
      `SELECT id, stage, progress, error, started_at, completed_at
       FROM ingestion_jobs
       WHERE book_id = $1
       ORDER BY started_at DESC
       LIMIT 1`,
      [bookId],
    );
    if (result.rowCount === 0) {
      return res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Ingestion job not found for this book' },
      });
    }
    return res.json({
      ingestion_id: result.rows[0].id,
      stage: result.rows[0].stage,
      progress: result.rows[0].progress,
      error: result.rows[0].error,
      started_at: result.rows[0].started_at,
      completed_at: result.rows[0].completed_at,
    });
  } catch (error) {
    return sendPaginationError(error, next);
  }
});

router.get('/:bookId/pages', async (req, res, next) => {
  try {
    const bookId = await getBookIdOr404(req.params.bookId);
    const { page, limit } = paginationQuery.parse(req.query);
    const offset = (page - 1) * limit;
    const [count, result] = await Promise.all([
      db.query('SELECT COUNT(*)::int AS total FROM book_pages WHERE book_id = $1', [bookId]),
      db.query(
        `SELECT id, book_id, page_number, content, char_count, created_at
         FROM book_pages WHERE book_id = $1
         ORDER BY page_number LIMIT $2 OFFSET $3`,
        [bookId, limit, offset],
      ),
    ]);
    const totalItems = count.rows[0].total;
    return res.json({
      pages: result.rows,
      pagination: { page, pageSize: limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
    });
  } catch (error) {
    return sendPaginationError(error, next);
  }
});

router.get('/:bookId/chunks', async (req, res, next) => {
  try {
    const bookId = await getBookIdOr404(req.params.bookId);
    const { page, limit } = paginationQuery.parse(req.query);
    const offset = (page - 1) * limit;
    const [count, result] = await Promise.all([
      db.query('SELECT COUNT(*)::int AS total FROM book_chunks WHERE book_id = $1', [bookId]),
      db.query(
        `SELECT id, book_id, chunk_index, content, page_start, page_end, created_at
         FROM book_chunks WHERE book_id = $1
         ORDER BY chunk_index LIMIT $2 OFFSET $3`,
        [bookId, limit, offset],
      ),
    ]);
    const totalItems = count.rows[0].total;
    return res.json({
      chunks: result.rows,
      pagination: { page, pageSize: limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
    });
  } catch (error) {
    return sendPaginationError(error, next);
  }
});

router.get('/:bookId/summaries', async (req, res, next) => {
  try {
    const bookId = await getBookIdOr404(req.params.bookId);
    const { page, limit } = paginationQuery.parse(req.query);
    const offset = (page - 1) * limit;
    const [count, result] = await Promise.all([
      db.query('SELECT COUNT(*)::int AS total FROM chapter_summaries WHERE book_id = $1', [bookId]),
      db.query(
        `SELECT id, book_id, title, summary, page_start, page_end, created_at
         FROM chapter_summaries WHERE book_id = $1
         ORDER BY page_start, id LIMIT $2 OFFSET $3`,
        [bookId, limit, offset],
      ),
    ]);
    const totalItems = count.rows[0].total;
    return res.json({
      summaries: result.rows,
      pagination: { page, pageSize: limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
    });
  } catch (error) {
    return sendPaginationError(error, next);
  }
});

export default router;