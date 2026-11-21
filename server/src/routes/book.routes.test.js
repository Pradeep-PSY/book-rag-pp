import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dbQuery: vi.fn(),
  getBookAnalytics: vi.fn(),
  getBookById: vi.fn(),
  listBooks: vi.fn(),
  queueBookReindex: vi.fn(),
}));

vi.mock('../db.js', () => ({
  default: { query: mocks.dbQuery },
}));
vi.mock('../middleware/upload.js', () => ({
  uploadPdf: { single: () => (_req, _res, next) => next() },
}));
vi.mock('../controllers/pdf.controller.js', () => ({
  uploadPdfController: (_req, _res, next) => next(),
}));
vi.mock('../services/books.service.js', () => ({
  getBookAnalytics: mocks.getBookAnalytics,
  getBookById: mocks.getBookById,
  listBooks: mocks.listBooks,
  queueBookReindex: mocks.queueBookReindex,
}));

import express from 'express';
import bookRoutes from './book.routes.js';

const bookId = '00000000-0000-4000-8000-000000000001';
const book = { id: bookId, title: 'Book.pdf', total_pages: 238, status: 'ready' };
const app = express();
app.use('/api/books', bookRoutes);
let server;
let baseUrl;

describe('book routes', () => {
  beforeAll(async () => {
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/books`;
  });

  afterAll(async () => {
    await new Promise((resolve, reject) => {
      server.close(error => (error ? reject(error) : resolve()));
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.dbQuery.mockResolvedValue({ rowCount: 1, rows: [{ id: bookId }] });
    mocks.listBooks.mockResolvedValue([book]);
    mocks.getBookById.mockResolvedValue(book);
    mocks.getBookAnalytics.mockResolvedValue({ totals: { input_tokens: 10 } });
    mocks.queueBookReindex.mockResolvedValue({
      book_id: bookId,
      ingestion_id: 'ingestion-id',
      status: 'started',
    });
  });

  it('returns the book list response', async () => {
    const response = await fetch(baseUrl);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ books: [book] });
  });

  it('returns book details', async () => {
    const response = await fetch(`${baseUrl}/${bookId}`);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ book });
    expect(mocks.getBookById).toHaveBeenCalledWith(bookId);
  });

  it('returns book analytics', async () => {
    const response = await fetch(`${baseUrl}/${bookId}/analytics`);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ totals: { input_tokens: 10 } });
    expect(mocks.getBookAnalytics).toHaveBeenCalledWith(bookId);
  });

  it('queues reindexing with an accepted response', async () => {
    const response = await fetch(`${baseUrl}/${bookId}/reindex`, { method: 'POST' });

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toEqual({
      book_id: bookId,
      ingestion_id: 'ingestion-id',
      status: 'started',
    });
    expect(mocks.queueBookReindex).toHaveBeenCalledWith(bookId);
  });
});
