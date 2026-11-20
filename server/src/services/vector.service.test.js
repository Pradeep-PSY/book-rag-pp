import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dbQuery: vi.fn(),
  clientQuery: vi.fn(),
  connect: vi.fn(),
}));

vi.mock('../db.js', () => ({
  default: { query: mocks.dbQuery, connect: mocks.connect },
}));

import { insertChunks, searchSimilar } from './vector.service.js';

describe('pgvector chunk persistence and search', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.clientQuery.mockResolvedValue({ rowCount: 2, rows: [] });
    mocks.connect.mockResolvedValue({
      query: mocks.clientQuery,
      release: vi.fn(),
    });
  });

  it('inserts a batch with valid pgvector values and chunk metadata', async () => {
    const chunks = [0, 1].map(chunk_index => ({
      chunk_index,
      content: `chunk ${chunk_index}`,
      page_start: chunk_index + 1,
      page_end: chunk_index + 1,
      embedding: Array(768).fill(0.1),
    }));

    await insertChunks('book-id', chunks);

    const insertCall = mocks.clientQuery.mock.calls.find(([query]) =>
      query.includes('INSERT INTO book_chunks'),
    );
    expect(insertCall[0]).toContain('($1, $2, $3, $4, $5, $6), ($7, $8, $9, $10, $11, $12)');
    expect(insertCall[1]).toHaveLength(12);
    expect(insertCall[1][5]).toMatch(/^\[0\.1/);
    expect(mocks.clientQuery).toHaveBeenCalledWith('COMMIT');
  });

  it('filters cosine search by book id and configured top-K', async () => {
    mocks.dbQuery.mockResolvedValue({
      rows: [{
        id: 'chunk-id',
        content: 'page text',
        page_start: 2,
        page_end: 3,
        similarity_score: '0.75',
      }],
    });

    await expect(searchSimilar(Array(768).fill(0.2), 'book-id', 5)).resolves.toEqual([
      expect.objectContaining({ id: 'chunk-id', similarity_score: 0.75 }),
    ]);
    expect(mocks.dbQuery.mock.calls[0][0]).toContain('WHERE book_id = $2');
    expect(mocks.dbQuery.mock.calls[0][1].slice(1)).toEqual(['book-id', 5]);
  });
});
