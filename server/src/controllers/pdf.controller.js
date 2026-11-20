import { deletePdfFromTemp, savePdfToTemp } from '../utils/file-storage.js';
import { createBookAndIngestionJob } from '../services/pdf.service.js';

/**
 * Validate, store, and queue an uploaded PDF.
 * @param {import('express').Request} req Express request.
 * @param {import('express').Response} res Express response.
 * @param {import('express').NextFunction} next Express next function.
 */
export async function uploadPdfController(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: { code: 'MISSING_FILE', message: 'No file supplied' },
      });
    }

    if (req.file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return res.status(415).json({
        error: {
          code: 'INVALID_TYPE',
          message: 'Uploaded file does not contain a valid PDF header',
        },
      });
    }

    let bookId;
    try {
      bookId = await savePdfToTemp(req.file.buffer);
      const ingestionId = await createBookAndIngestionJob(bookId, req.file.originalname);
      return res.status(202).json({
        book_id: bookId,
        ingestion_id: ingestionId,
        status: 'started',
      });
    } catch (error) {
      if (bookId) await deletePdfFromTemp(bookId);
      throw error;
    }
  } catch (error) {
    return next(error);
  }
}
