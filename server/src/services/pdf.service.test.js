import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  clientQuery: vi.fn(),
  connect: vi.fn(),
}));

vi.mock('../db.js', () => ({ default: { connect: mocks.connect } }));

import { createBookPages } from './pdf.service.js';

describe('page persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.clientQuery.mockResolvedValue({ rows: [] });
    mocks.connect.mockResolvedValue({
      query: mocks.clientQuery,
      release: vi.fn(),
    });
  });

  it('batch-inserts all page rows and updates the book page count atomically', async () => {
    const pages = [1, 2, 3].map(page_number => ({
      page_number,
      content: `text ${page_number}`,
      char_count: 6,
    }));

    await createBookPages('book-id', pages.length, pages);

    const insert = mocks.clientQuery.mock.calls.find(([query]) => query.includes('INSERT INTO book_pages'));
    expect(insert[0]).toContain('($1, $2, $3, $4), ($5, $6, $7, $8), ($9, $10, $11, $12)');
    expect(insert[1]).toHaveLength(12);
    expect(mocks.clientQuery).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE books SET total_pages = $2'),
      ['book-id', 3],
    );
    expect(mocks.clientQuery).toHaveBeenCalledWith('COMMIT');
  });
});
