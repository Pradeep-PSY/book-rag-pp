import db from '../db.js';

/**
 * Insert a book and its initial ingestion job atomically.
 * @param {string} bookId - UUID of the book.
 * @param {string} filename - Original uploaded filename.
 * @returns {Promise<string>} - ingestion job ID.
 */
export async function createBookAndIngestionJob(bookId, filename) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO books (id, title, filename, total_pages)
       VALUES ($1, $2, $2, 0)`,
      [bookId, filename]
    );

    const res = await client.query(
      `INSERT INTO ingestion_jobs (book_id, stage, progress, error)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [bookId, 'uploading', 0, null]
    );

    await client.query('COMMIT');
    return res.rows[0].id;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Insert pages into book_pages.
 * @param {string} bookId - UUID of the book.
 * @param {number} pageCount - Number of pages.
 * @param {Array<Object>} pagesData - Each element: { page_number, content, char_count }
 */
export async function createBookPages(bookId, pageCount, pagesData) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    await client.query('DELETE FROM book_pages WHERE book_id = $1', [bookId]);
    const batchSize = 1000;
    for (let offset = 0; offset < pagesData.length; offset += batchSize) {
      const batch = pagesData.slice(offset, offset + batchSize);
      const values = [];
      const placeholders = batch.map((page, index) => {
        const firstParameter = index * 4;
        values.push(bookId, page.page_number, page.content, page.char_count);
        return `($${firstParameter + 1}, $${firstParameter + 2}, $${firstParameter + 3}, $${firstParameter + 4})`;
      });
      await client.query(
        `INSERT INTO book_pages (book_id, page_number, content, char_count)
         VALUES ${placeholders.join(', ')}`,
        values,
      );
    }

    await client.query(
      `UPDATE books SET total_pages = $2, updated_at = NOW() WHERE id = $1`,
      [bookId, pageCount],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}