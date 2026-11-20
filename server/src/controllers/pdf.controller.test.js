import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  deletePdfFromTemp: vi.fn(),
  savePdfToTemp: vi.fn(),
  createBookAndIngestionJob: vi.fn(),
}));

vi.mock('../utils/file-storage.js', () => ({
  deletePdfFromTemp: mocks.deletePdfFromTemp,
  savePdfToTemp: mocks.savePdfToTemp,
}));
vi.mock('../services/pdf.service.js', () => ({
  createBookAndIngestionJob: mocks.createBookAndIngestionJob,
}));

import { uploadPdfController } from './pdf.controller.js';

function responseMock() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res;
}

describe('PDF upload controller', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.savePdfToTemp.mockResolvedValue('book-id');
    mocks.createBookAndIngestionJob.mockResolvedValue('job-id');
  });

  it('stores a signed PDF and returns queued book and job IDs', async () => {
    const req = {
      file: { buffer: Buffer.from('%PDF-1.7 data'), originalname: 'book.pdf' },
    };
    const res = responseMock();
    const next = vi.fn();

    await uploadPdfController(req, res, next);

    expect(mocks.savePdfToTemp).toHaveBeenCalledWith(req.file.buffer);
    expect(mocks.createBookAndIngestionJob).toHaveBeenCalledWith('book-id', 'book.pdf');
    expect(res.status).toHaveBeenCalledWith(202);
    expect(res.json).toHaveBeenCalledWith({
      book_id: 'book-id',
      ingestion_id: 'job-id',
      status: 'started',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects a file without a PDF signature before storing it', async () => {
    const res = responseMock();
    await uploadPdfController(
      { file: { buffer: Buffer.from('not pdf'), originalname: 'book.pdf' } },
      res,
      vi.fn(),
    );

    expect(res.status).toHaveBeenCalledWith(415);
    expect(mocks.savePdfToTemp).not.toHaveBeenCalled();
  });

  it('removes the stored file if database record creation fails', async () => {
    const error = new Error('database unavailable');
    mocks.createBookAndIngestionJob.mockRejectedValue(error);
    const next = vi.fn();

    await uploadPdfController(
      { file: { buffer: Buffer.from('%PDF-1.7 data'), originalname: 'book.pdf' } },
      responseMock(),
      next,
    );

    expect(mocks.deletePdfFromTemp).toHaveBeenCalledWith('book-id');
    expect(next).toHaveBeenCalledWith(error);
  });
});
