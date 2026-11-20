import db from '../db.js';

/**
 * Estimate input tokens when an API response does not return token usage.
 * @param {string[]} texts Text sent to a Gemini endpoint.
 * @returns {number}
 */
export function estimateInputTokens(texts) {
  return texts.reduce((total, text) => total + Math.ceil(text.length / 4), 0);
}

/**
 * Calculate cost only when the corresponding per-million-token rate is configured.
 * @param {string} operation Gemini operation label.
 * @param {{inputTokens:number, outputTokens:number}} usage Token counts.
 * @returns {number}
 */
export function calculateUsageCost(operation, usage) {
  const embeddingOperation = operation === 'document_embedding' || operation === 'query_embedding';
  const inputRate = Number(process.env[
    embeddingOperation
      ? 'GEMINI_EMBEDDING_COST_PER_MILLION_TOKENS'
      : 'GEMINI_GENERATION_INPUT_COST_PER_MILLION_TOKENS'
  ] || 0);
  const outputRate = embeddingOperation
    ? 0
    : Number(process.env.GEMINI_GENERATION_OUTPUT_COST_PER_MILLION_TOKENS || 0);

  if (![inputRate, outputRate].every(rate => Number.isFinite(rate) && rate >= 0)) {
    throw new Error('Gemini cost rates must be non-negative numbers');
  }
  return (usage.inputTokens * inputRate + usage.outputTokens * outputRate) / 1_000_000;
}

/**
 * Save Gemini token usage and configured cost estimate.
 * @param {string} bookId Book UUID.
 * @param {string} model Gemini model name.
 * @param {string} operation Operation label.
 * @param {{inputTokens: number, outputTokens: number}} usage Token counts.
 */
export async function recordUsage(bookId, model, operation, usage) {
  await db.query(
    `INSERT INTO usage_events (book_id, model, operation, input_tokens, output_tokens, cost)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      bookId,
      model,
      operation,
      usage.inputTokens,
      usage.outputTokens,
      calculateUsageCost(operation, usage),
    ],
  );
}
