import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => ({ get: mocks.get, post: mocks.post })),
  },
}));

import {
  ApiError,
  askChat,
  getAnalytics,
  getBook,
  getBooks,
  getChatHistory,
  getChunks,
  getIngestion,
  getPages,
  getRetrievals,
  reindexBook,
  uploadBook,
} from './api.js';

describe('API service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns response data and forwards cancellation signals', async () => {
    const signal = new AbortController().signal;
    const data = { books: [{ id: 'book-1' }] };
    mocks.get.mockResolvedValue({ data });

    await expect(getBooks({ signal })).resolves.toBe(data);
    expect(mocks.get).toHaveBeenCalledWith('/api/books', { signal });
  });

  it('uses the documented pagination parameters for pages', async () => {
    const signal = new AbortController().signal;
    mocks.get.mockResolvedValue({ data: { pages: [], pagination: {} } });

    await getPages('book-1', { page: 3, limit: 20, signal });

    expect(mocks.get).toHaveBeenCalledWith('/api/books/book-1/pages', {
      params: { page: 3, limit: 20 },
      signal,
    });
  });

  it('calls the remaining book and chat endpoints with documented paths', async () => {
    mocks.get.mockResolvedValue({ data: {} });
    mocks.post.mockResolvedValue({ data: {} });
    const signal = new AbortController().signal;
    const question = { book_id: 'book-1', question: 'A question' };

    await getBook('book-1', { signal });
    await getIngestion('book-1', { signal });
    await getChunks('book-1', { page: 2, limit: 10, signal });
    await getAnalytics('book-1', { signal });
    await getChatHistory('session-1', { signal });
    await getRetrievals('message-1', { signal });
    await reindexBook('book-1', { signal });
    await askChat(question, { signal });

    expect(mocks.get.mock.calls).toEqual([
      ['/api/books/book-1', { signal }],
      ['/api/books/book-1/ingestion', { signal }],
      ['/api/books/book-1/chunks', { params: { page: 2, limit: 10 }, signal }],
      ['/api/books/book-1/analytics', { signal }],
      ['/api/chat/session-1', { signal }],
      ['/api/chat/message-1/retrieval', { signal }],
    ]);
    expect(mocks.post.mock.calls).toEqual([
      ['/api/books/book-1/reindex', undefined, { signal }],
      ['/api/chat', question, { signal }],
    ]);
  });

  it('submits the selected file as multipart field file', async () => {
    const file = new File(['%PDF-1.7'], 'book.pdf', { type: 'application/pdf' });
    const signal = new AbortController().signal;
    const onUploadProgress = vi.fn();
    const data = { book_id: 'book-1', ingestion_id: 'job-1', status: 'started' };
    mocks.post.mockResolvedValue({ data });

    await expect(uploadBook(file, { signal, onUploadProgress })).resolves.toBe(data);

    const [url, body, config] = mocks.post.mock.calls[0];
    expect(url).toBe('/api/books/upload');
    expect(body.get('file')).toBe(file);
    expect(config.signal).toBe(signal);
    expect(config.onUploadProgress).toBe(onUploadProgress);
    expect(config.headers).toBeUndefined();
  });

  it('normalizes API error responses through one shared error type', async () => {
    mocks.get.mockRejectedValue({
      response: {
        status: 413,
        data: { error: { code: 'SIZE_TOO_LARGE', message: 'PDF exceeds the limit' } },
      },
    });

    await expect(getBooks()).rejects.toMatchObject({
      name: 'ApiError',
      status: 413,
      code: 'SIZE_TOO_LARGE',
      message: 'PDF exceeds the limit',
    });
    await expect(getBooks()).rejects.toBeInstanceOf(ApiError);
  });
});
