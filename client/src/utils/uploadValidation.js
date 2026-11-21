export const MAX_PDF_SIZE = 50 * 1024 * 1024;

export function validatePdfSelection(files) {
  if (!files || files.length === 0) return null;
  if (files.length > 1) return 'Please select one PDF file at a time.';

  const file = files[0];
  if (!file || file.size === 0) return 'The selected PDF is empty.';
  if (!file.name?.toLowerCase().endsWith('.pdf')) {
    return 'Choose a file with a .pdf extension.';
  }
  if (file.type !== 'application/pdf') {
    return 'The selected file must have PDF MIME type (application/pdf).';
  }
  if (file.size > MAX_PDF_SIZE) {
    return 'The selected PDF exceeds the 50 MiB upload limit.';
  }
  return null;
}

export function getUploadErrorMessage(error) {
  if (error.status === 413 || error.code === 'SIZE_TOO_LARGE') {
    return 'The PDF exceeds the 50 MiB upload limit.';
  }
  if (error.status === 415 || error.code === 'INVALID_TYPE') {
    return 'The server could not verify this as a valid PDF. Choose a valid PDF and try again.';
  }
  if (error.status === 400) {
    return error.message || 'The upload request was invalid. Check the selected file and try again.';
  }
  if (!error.status && error.message?.toLowerCase().includes('connect')) {
    return 'Unable to reach the Book-RAG API. Check the connection and try again.';
  }
  if (!error.status && error.message) return error.message;
  return error.message || 'The upload failed. Please try again.';
}
