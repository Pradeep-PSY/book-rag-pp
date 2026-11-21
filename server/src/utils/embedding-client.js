import { estimateInputTokens } from '../services/usage.service.js';

export const EMBEDDING_MODEL = 'gemini-embedding-001';
export const EMBEDDING_DIMENSIONS = 768;

const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:batchEmbedContents`;
const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

function getGeminiRetryDelay(errorBody) {
  try {
    const body = JSON.parse(errorBody);
    const retryDelay = body.error?.details?.find(detail => detail.retryDelay)?.retryDelay
      || body.error?.retryDelay
      || body.retryDelay;
    const match = /^(\d+(?:\.\d+)?)s$/.exec(retryDelay || '');
    if (!match) return null;

    const delay = Number(match[1]) * 1000 + 5000;
    return Number.isFinite(delay) ? delay : null;
  } catch {
    return null;
  }
}

function getRetryDelay(response, attempt, errorBody) {
  if (response?.status === 429) {
    const retryDelay = getGeminiRetryDelay(errorBody);
    if (retryDelay !== null) return retryDelay;
  }

  const retryAfter = response?.headers?.get('retry-after');
  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1000, 10_000);
  return Math.min(250 * (2 ** attempt), 4000);
}

/**
 * Embed multiple strings in one Gemini batch request.
 * @param {string[]} texts Texts to embed.
 * @param {'RETRIEVAL_DOCUMENT'|'RETRIEVAL_QUERY'} taskType Gemini task type.
 * @returns {Promise<{embeddings: number[][], inputTokens: number}>}
 */
export async function generateEmbeddings(texts, taskType = 'RETRIEVAL_DOCUMENT') {
  if (!Array.isArray(texts) || texts.length === 0) {
    throw new Error('Embedding input must contain at least one text');
  }
  if (texts.length > 100) throw new Error('Embedding batches cannot exceed 100 texts');
  if (texts.some(text => typeof text !== 'string' || !text.trim())) {
    throw new Error('Embedding input must contain non-empty text strings');
  }
  if (!['RETRIEVAL_DOCUMENT', 'RETRIEVAL_QUERY'].includes(taskType)) {
    throw new Error(`Unsupported embedding task type: ${taskType}`);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY environment variable is required');

  const requests = texts.map(text => ({
    model: `models/${EMBEDDING_MODEL}`,
    content: { parts: [{ text }] },
    taskType,
    outputDimensionality: EMBEDDING_DIMENSIONS,
  }));
  let lastError;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    let response;
    let errorBody = '';
    try {
      response = await fetch(`${API_URL}?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ requests }),
      });

      if (response.ok) {
        const data = await response.json();
        const embeddings = data.embeddings?.map(item => item.values);
        if (!embeddings || embeddings.length !== texts.length) {
          throw new Error('Gemini returned an incomplete embedding batch');
        }
        for (const embedding of embeddings) {
          if (embedding.length !== EMBEDDING_DIMENSIONS || embedding.some(value => !Number.isFinite(value))) {
            throw new Error(`Gemini returned an invalid ${EMBEDDING_DIMENSIONS}-dimension embedding`);
          }
        }
        return { embeddings, inputTokens: estimateInputTokens(texts) };
      }

      errorBody = await response.text();
      lastError = new Error(`Gemini embedding request failed (${response.status}): ${errorBody}`);
      if (!RETRYABLE_STATUSES.has(response.status)) throw lastError;
    } catch (error) {
      lastError = error;
      if (response && !RETRYABLE_STATUSES.has(response.status)) throw error;
      if (attempt === 3) break;
    }

    await new Promise(resolve => setTimeout(resolve, getRetryDelay(response, attempt, errorBody)));
  }

  throw lastError;
}
