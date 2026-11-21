import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dbQuery: vi.fn(),
  connect: vi.fn(),
  clientQuery: vi.fn(),
  release: vi.fn(),
}));

vi.mock('../db.js', () => ({
  default: { query: mocks.dbQuery, connect: mocks.connect },
}));

import {
  getBookAnalytics,
  getBookById,
  listBooks,
  queueBookReindex,
} from './books.service.js';

describe('books service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists books with their latest ingestion and page/date metadata', async () => {
    const books = [{
      id: 'book-id',
      title: 'Book.pdf',
      filename: 'Book.pdf',
      total_pages: 238,
      status: 'ready',
      created_at: '2026-11-12T10:00:00.000Z',
      ingestion: { stage: 'completed', progress: 100 },
    }];
    mocks.dbQuery.mockResolvedValue({ rows: books });

    await expect(listBooks()).resolves.toEqual(books);

    const [query] = mocks.dbQuery.mock.calls[0];
    expect(query).toContain('LEFT JOIN LATERAL');
    expect(query).toContain('total_pages');
    expect(query).toContain('created_at');
  });

  it('returns book details with content counts and latest ingestion', async () => {
    const book = { id: 'book-id', chunk_count: 21, summary_count: 8 };
    mocks.dbQuery.mockResolvedValue({ rows: [book] });

    await expect(getBookById('book-id')).resolves.toEqual(book);

    const [query, bookId] = mocks.dbQuery.mock.calls[0];
    expect(query).toContain('chunk_count');
    expect(query).toContain('summary_count');
    expect(bookId).toEqual(['book-id']);
  });

  it('returns token and cost totals grouped by operation and model', async () => {
    mocks.dbQuery.mockImplementation(async query => {
      if (query.includes('SELECT id FROM books')) {
        return { rowCount: 1, rows: [{ id: 'book-id' }] };
      }
      if (query.includes('GROUP BY operation')) {
        return {
          rows: [{
            operation: 'answer_generation',
            input_tokens: '10',
            output_tokens: '2',
            total_tokens: '12',
            cost: '0.0001',
          }],
        };
      }
      if (query.includes('GROUP BY model')) {
        return {
          rows: [{
            model: 'model-a',
            input_tokens: '5',
            output_tokens: '4',
            total_tokens: '9',
            cost: '0.0001',
          }],
        };
      }
      return {
        rows: [{
          event_count: 2,
          input_tokens: '15',
          output_tokens: '4',
          total_tokens: '19',
          cost: 0.0002,
        }],
      };
    });

    await expect(getBookAnalytics('book-id')).resolves.toEqual({
      totals: {
        event_count: 2,
        input_tokens: 15,
        output_tokens: 4,
        total_tokens: 19,
        cost: 0.0002,
      },
      by_operation: [{
        operation: 'answer_generation',
        input_tokens: 10,
        output_tokens: 2,
        total_tokens: 12,
        cost: 0.0001,
      }],
      by_model: [{
        model: 'model-a',
        input_tokens: 5,
        output_tokens: 4,
        total_tokens: 9,
        cost: 0.0001,
      }],
    });
  });

  it('queues reindexing and moves the book out of the ready state', async () => {
    mocks.clientQuery.mockImplementation(async query => {
      if (query.includes('SELECT id, status FROM books')) {
        return { rowCount: 1, rows: [{ id: 'book-id', status: 'ready' }] };
      }
      if (query.includes('SELECT id FROM ingestion_jobs')) return { rowCount: 0, rows: [] };
      if (query.includes('INSERT INTO ingestion_jobs')) {
        return { rows: [{ id: 'ingestion-id' }] };
      }
      return { rows: [] };
    });
    mocks.connect.mockResolvedValue({
      query: mocks.clientQuery,
      release: mocks.release,
    });

    await expect(queueBookReindex('book-id')).resolves.toEqual({
      book_id: 'book-id',
      ingestion_id: 'ingestion-id',
      status: 'started',
    });

    expect(mocks.clientQuery).toHaveBeenCalledWith(
      expect.stringContaining("SET status = 'uploaded'"),
      ['book-id'],
    );
    expect(mocks.clientQuery).toHaveBeenCalledWith('COMMIT');
    expect(mocks.release).toHaveBeenCalledOnce();
  });

  it('rejects reindexing while an ingestion job is active', async () => {
    mocks.clientQuery.mockImplementation(async query => {
      if (query.includes('SELECT id, status FROM books')) {
        return { rowCount: 1, rows: [{ id: 'book-id', status: 'processing' }] };
      }
      return { rowCount: 1, rows: [{ id: 'active-job' }] };
    });
    mocks.connect.mockResolvedValue({
      query: mocks.clientQuery,
      release: mocks.release,
    });

    await expect(queueBookReindex('book-id')).rejects.toMatchObject({
      status: 409,
      code: 'INGESTION_IN_PROGRESS',
    });
    expect(mocks.clientQuery).toHaveBeenCalledWith('ROLLBACK');
    expect(mocks.release).toHaveBeenCalledOnce();
  });
});
