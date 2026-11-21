import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMBEDDING_DIMENSIONS, generateEmbeddings } from './embedding-client.js';

const vector = Array(EMBEDDING_DIMENSIONS).fill(0.25);

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.GEMINI_API_KEY;
});

describe('Gemini embeddings', () => {
  it('sends batches with the requested task type and validates vector dimensions', async () => {
    process.env.GEMINI_API_KEY = 'test-key';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ embeddings: [{ values: vector }, { values: vector }] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateEmbeddings(['document one', 'document two'], 'RETRIEVAL_DOCUMENT');
    const request = JSON.parse(fetchMock.mock.calls[0][1].body);

    expect(request.requests).toHaveLength(2);
    expect(request.requests[0].taskType).toBe('RETRIEVAL_DOCUMENT');
    expect(request.requests[0].outputDimensionality).toBe(768);
    expect(result.embeddings).toHaveLength(2);
    expect(result.inputTokens).toBeGreaterThan(0);
  });

  it('retries transient provider failures', async () => {
    process.env.GEMINI_API_KEY = 'test-key';
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: { get: () => '0' },
        text: async () => 'temporarily unavailable',
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ embeddings: [{ values: vector }] }),
      });
    vi.stubGlobal('fetch', fetchMock);

    await expect(generateEmbeddings(['query'], 'RETRIEVAL_QUERY')).resolves.toMatchObject({
      embeddings: [vector],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('waits for the Gemini retryDelay plus five seconds after a 429', async () => {
    process.env.GEMINI_API_KEY = 'test-key';
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: { get: () => null },
        text: async () => JSON.stringify({
          error: {
            details: [{
              '@type': 'type.googleapis.com/google.rpc.RetryInfo',
              retryDelay: '34s',
            }],
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ embeddings: [{ values: vector }] }),
      });
    const delays = [];
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('setTimeout', (callback, delay) => {
      delays.push(delay);
      queueMicrotask(callback);
      return 0;
    });

    await expect(generateEmbeddings(['query'], 'RETRIEVAL_QUERY')).resolves.toMatchObject({
      embeddings: [vector],
    });

    expect(delays).toEqual([39_000]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid provider vector dimensions', async () => {
    process.env.GEMINI_API_KEY = 'test-key';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ embeddings: [{ values: [0.1] }] }),
    }));

    await expect(generateEmbeddings(['text'])).rejects.toThrow('invalid 768-dimension embedding');
  });

  it('rejects batches over the Gemini batch limit and non-string text', async () => {
    await expect(generateEmbeddings(Array(101).fill('text')))
      .rejects.toThrow('cannot exceed 100 texts');
    await expect(generateEmbeddings([null]))
      .rejects.toThrow('non-empty text strings');
  });
});
