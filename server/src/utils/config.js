import dotenv from 'dotenv';

dotenv.config();

function positiveInteger(name, fallback) {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

export const uploadDirectory = process.env.UPLOAD_DIR || `${process.cwd()}/tmp/uploads`;
export const chunkSizeChars = positiveInteger('CHUNK_SIZE_CHARS', 1200);
export const chunkOverlapChars = positiveInteger('CHUNK_OVERLAP_CHARS', 200);
if (chunkOverlapChars >= chunkSizeChars) {
  throw new Error('CHUNK_OVERLAP_CHARS must be smaller than CHUNK_SIZE_CHARS');
}

export const embeddingBatchSize = positiveInteger('EMBEDDING_BATCH_SIZE', 64);
if (embeddingBatchSize > 100) {
  throw new Error('EMBEDDING_BATCH_SIZE cannot exceed 100');
}
export const retrievalTopK = positiveInteger('RETRIEVAL_TOP_K', 6);
if (retrievalTopK > 50) throw new Error('RETRIEVAL_TOP_K cannot exceed 50');
export const summaryPageGroupSize = positiveInteger('SUMMARY_PAGE_GROUP_SIZE', 10);
export const generationModel = process.env.GEMINI_GENERATION_MODEL || 'gemini-3.1-flash-lite';
