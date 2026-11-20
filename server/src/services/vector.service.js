import pgvector from 'pgvector/pg';
import db from '../db.js';

/**
 * Persist chunk text and embeddings, scoped to a book.
 * @param {string} bookId Book UUID.
 * @param {Array<{chunk_index:number, content:string, page_start:number, page_end:number, embedding:number[]}>} chunks Chunks.
 */
export async function insertChunks(bookId, chunks) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const values = [];
    const rows = chunks.map((chunk, index) => {
      if (chunk.embedding.length !== 768) {
        throw new Error('Chunk embedding must contain exactly 768 dimensions');
      }
      const firstParameter = index * 6;
      values.push(
        bookId,
        chunk.chunk_index,
        chunk.content,
        chunk.page_start,
        chunk.page_end,
        pgvector.toSql(chunk.embedding),
      );
      return `($${firstParameter + 1}, $${firstParameter + 2}, $${firstParameter + 3}, $${firstParameter + 4}, $${firstParameter + 5}, $${firstParameter + 6})`;
    });
    if (rows.length > 0) {
      await client.query(
        `INSERT INTO book_chunks
           (book_id, chunk_index, content, page_start, page_end, embedding)
         VALUES ${rows.join(', ')}
         ON CONFLICT (book_id, chunk_index) DO UPDATE
         SET content = EXCLUDED.content,
             page_start = EXCLUDED.page_start,
             page_end = EXCLUDED.page_end,
             embedding = EXCLUDED.embedding`,
        values,
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Search for the most similar chunks within one book only.
 * @param {number[]} queryEmbedding Query vector.
 * @param {string} bookId Book UUID.
 * @param {number} k Number of results.
 * @returns {Promise<Array<{id:string, content:string, page_start:number, page_end:number, similarity_score:number}>>}
 */
export async function searchSimilar(queryEmbedding, bookId, k = 6) {
  if (queryEmbedding.length !== 768) throw new Error('Query embedding must contain 768 dimensions');
  if (!Number.isInteger(k) || k < 1 || k > 50) throw new Error('k must be an integer between 1 and 50');

  const { rows } = await db.query(
    `SELECT id, content, page_start, page_end,
            1 - (embedding <=> $1) AS similarity_score
     FROM book_chunks
     WHERE book_id = $2
     ORDER BY embedding <=> $1
     LIMIT $3`,
    [pgvector.toSql(queryEmbedding), bookId, k],
  );
  return rows.map(row => ({ ...row, similarity_score: Number(row.similarity_score) }));
}
