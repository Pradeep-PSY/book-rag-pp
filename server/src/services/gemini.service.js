import { generationModel } from '../utils/config.js';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

function retryDelay(response, attempt) {
  const header = response?.headers?.get('retry-after');
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds)) return Math.min(seconds * 1000, 10_000);
    const dateDelay = Date.parse(header) - Date.now();
    if (Number.isFinite(dateDelay) && dateDelay > 0) return Math.min(dateDelay, 10_000);
  }
  return Math.min(250 * (2 ** attempt), 4000);
}

async function postGemini(model, method, body) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY environment variable is required');

  const url = `${API_BASE}/${model}:${method}?key=${encodeURIComponent(apiKey)}`;
  let lastError;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (response.ok) return await response.json();

      const message = await response.text();
      lastError = new Error(`Gemini ${method} failed (${response.status}): ${message}`);
      if (!RETRYABLE_STATUSES.has(response.status)) throw lastError;
    } catch (error) {
      lastError = error;
      if (response && !RETRYABLE_STATUSES.has(response.status)) throw error;
      if (attempt === 3) break;
    }

    await new Promise(resolve => setTimeout(resolve, retryDelay(response, attempt)));
  }
  throw lastError;
}

/**
 * Generate grounded answer/summary text with Gemini.
 * @param {string} systemInstruction Instruction supplied separately from user content.
 * @param {string} prompt User content.
 * @returns {Promise<{text: string, inputTokens: number, outputTokens: number}>}
 */
export async function generateGeminiText(systemInstruction, prompt) {
  const response = await postGemini(generationModel, 'generateContent', {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.2 },
  });
  const text = response.candidates?.[0]?.content?.parts
    ?.map(part => part.text || '')
    .join('')
    .trim();
  if (!text) throw new Error('Gemini returned no generated text');

  return {
    text,
    inputTokens: response.usageMetadata?.promptTokenCount
      || Math.ceil((prompt.length + systemInstruction.length) / 4),
    outputTokens: response.usageMetadata?.candidatesTokenCount || Math.ceil(text.length / 4),
  };
}

export { generationModel };
