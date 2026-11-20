import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dbQuery: vi.fn(),
  generateGeminiText: vi.fn(),
  recordUsage: vi.fn(),
}));

vi.mock('../db.js', () => ({ default: { query: mocks.dbQuery } }));
vi.mock('./gemini.service.js', () => ({
  generationModel: 'gemini-test',
  generateGeminiText: mocks.generateGeminiText,
}));
vi.mock('./usage.service.js', () => ({ recordUsage: mocks.recordUsage }));
vi.mock('../utils/config.js', () => ({ summaryPageGroupSize: 2 }));

import { createPageRangeSummaries } from './summary.service.js';

describe('stored book summaries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.dbQuery.mockResolvedValue({ rowCount: 1, rows: [] });
    mocks.generateGeminiText.mockResolvedValue({
      text: 'Concise summary.',
      inputTokens: 25,
      outputTokens: 5,
    });
  });

  it('uses PDF outline chapter boundaries and stores page ranges and usage', async () => {
    const pages = [
      { page_number: 1, content: 'Chapter introduction.' },
      { page_number: 2, content: 'More introductory text.' },
      { page_number: 3, content: 'Conclusion.' },
    ];

    await createPageRangeSummaries('book-id', pages, [
      { title: 'Introduction', page_number: 1 },
      { title: 'Conclusion', page_number: 3 },
    ]);

    const inserts = mocks.dbQuery.mock.calls.filter(([query]) =>
      query.includes('INSERT INTO chapter_summaries'),
    );
    expect(inserts).toHaveLength(2);
    expect(inserts[0][1]).toEqual(['book-id', 'Introduction (Pages 1-2)', 'Concise summary.', 1, 2]);
    expect(inserts[1][1]).toEqual(['book-id', 'Conclusion (Page 3)', 'Concise summary.', 3, 3]);
    expect(mocks.recordUsage).toHaveBeenCalledTimes(2);
  });
});
