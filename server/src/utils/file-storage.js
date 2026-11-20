import fs from 'fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { uploadDirectory } from './config.js';

/**
 * Get the path used for one uploaded book.
 * @param {string} bookId Book UUID.
 * @returns {string}
 */
export function getPdfPath(bookId) {
  return path.join(uploadDirectory, `${bookId}.pdf`);
}

/**
 * Save PDF bytes to persistent local upload storage.
 * @param {Buffer} fileBuffer PDF contents.
 * @returns {Promise<string>} Generated book UUID.
 */
export async function savePdfToTemp(fileBuffer) {
  const bookId = uuidv4();
  await fs.mkdir(uploadDirectory, { recursive: true });
  await fs.writeFile(getPdfPath(bookId), fileBuffer, { flag: 'wx' });
  return bookId;
}

/**
 * Remove an uploaded PDF if persisting its database records failed.
 * @param {string} bookId Book UUID.
 */
export async function deletePdfFromTemp(bookId) {
  await fs.rm(getPdfPath(bookId), { force: true });
}
