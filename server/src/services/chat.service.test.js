import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dbQuery: vi.fn(),
  clientQuery: vi.fn(),
  connect: vi.fn(),
  searchSimilar: vi.fn(),
  generateGeminiText: vi.fn(),
  generateEmbeddings: vi.fn(),
  recordUsage: vi.fn(),
}));

vi.mock('../db.js', () => ({
  default: { query: mocks.dbQuery, connect: mocks.connect },
}));
vi.mock('./vector.service.js', () => ({ searchSimilar: mocks.searchSimilar }));
vi.mock('./gemini.service.js', () => ({
  generationModel: 'gemini-test',
  generateGeminiText: mocks.generateGeminiText,
}));
vi.mock('../utils/embedding-client.js', () => ({
  EMBEDDING_MODEL: 'gemini-embedding-001',
  generateEmbeddings: mocks.generateEmbeddings,
}));
vi.mock('./usage.service.js', () => ({
  calculateUsageCost: () => 0,
  estimateInputTokens: () => 10,
  recordUsage: mocks.recordUsage,
}));
vi.mock('../utils/config.js', () => ({ retrievalTopK: 6 }));

import { answerBookQuestion } from './chat.service.js';

describe('book chat retrieval and persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.dbQuery.mockImplementation(async query => {
      if (query.includes('SELECT id, status FROM books')) {
        return { rowCount: 1, rows: [{ id: 'book-id', status: 'ready' }] };
      }
      if (query.includes('FROM chapter_summaries')) {
        return {
          rowCount: 1,
          rows: [{
            id: 'summary-id',
            title: 'Pages 1-10',
            summary: 'The book describes small habits.',
            page_start: 1,
            page_end: 10,
          }],
        };
      }
      return { rowCount: 1, rows: [] };
    });
    mocks.clientQuery.mockImplementation(async query => {
      if (query.includes('INSERT INTO chat_sessions')) return { rows: [{ id: 'session-id' }] };
      if (query.includes("VALUES ($1, 'user', $2)")) return { rows: [{ id: 'user-id' }] };
      if (query.includes("VALUES ($1, 'assistant', $2)")) return { rows: [{ id: 'answer-id' }] };
      return { rows: [] };
    });
    mocks.connect.mockResolvedValue({
      query: mocks.clientQuery,
      release: vi.fn(),
    });
    mocks.generateEmbeddings.mockResolvedValue({
      embeddings: [Array(768).fill(0.1)],
      inputTokens: 7,
    });
    mocks.searchSimilar.mockResolvedValue([{
      id: 'chunk-id',
      content: 'Small habits compound over time.',
      page_start: 25,
      page_end: 26,
      similarity_score: 0.84,
    }]);
    mocks.generateGeminiText.mockResolvedValue({
      text: 'Small habits compound over time [Pages 25-26].',
      inputTokens: 50,
      outputTokens: 12,
    });
  });

  it('embeds a question, searches only its book, and saves cited chunk retrieval', async () => {
    const result = await answerBookQuestion({
      bookId: 'book-id',
      question: 'Why are small habits more effective?',
    });

    expect(mocks.generateEmbeddings).toHaveBeenCalledWith(
      ['Why are small habits more effective?'],
      'RETRIEVAL_QUERY',
    );
    expect(mocks.searchSimilar).toHaveBeenCalledWith(expect.any(Array), 'book-id', 6);
    expect(mocks.generateGeminiText.mock.calls[0][0]).toContain('Always cite page numbers');
    expect(mocks.generateGeminiText.mock.calls[0][1]).toContain('"page_start": 25');
    expect(result.citations).toEqual([25, 26]);
    expect(result.message_id).toBe('answer-id');
    expect(mocks.clientQuery).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO message_retrievals'),
      ['answer-id', 'chunk-id', null, 1, 0.84],
    );
    expect(mocks.recordUsage).toHaveBeenNthCalledWith(
      1,
      'book-id',
      'gemini-embedding-001',
      'query_embedding',
      { inputTokens: 7, outputTokens: 0 },
    );
    expect(mocks.recordUsage).toHaveBeenNthCalledWith(
      2,
      'book-id',
      'gemini-test',
      'answer_generation',
      { inputTokens: 50, outputTokens: 12 },
    );
  });

  it('uses stored page-range summaries for summary-style questions', async () => {
    const result = await answerBookQuestion({
      bookId: 'book-id',
      question: 'Give me a summary of this book',
    });

    expect(mocks.generateEmbeddings).not.toHaveBeenCalled();
    expect(mocks.searchSimilar).not.toHaveBeenCalled();
    expect(mocks.generateGeminiText.mock.calls[0][1]).toContain('The book describes small habits.');
    expect(result.citations).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(mocks.clientQuery).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO message_retrievals'),
      ['answer-id', null, 'summary-id', 1, 1],
    );
    expect(mocks.recordUsage).toHaveBeenCalledTimes(1);
    expect(mocks.recordUsage).toHaveBeenCalledWith(
      'book-id',
      'gemini-test',
      'answer_generation',
      { inputTokens: 50, outputTokens: 12 },
    );
  });
});
