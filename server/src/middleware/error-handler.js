export default function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const multerError = err.name === 'MulterError';
  const status = multerError && err.code === 'LIMIT_FILE_SIZE'
    ? 413
    : multerError
      ? 400
    : Number(err.status || err.statusCode);
  const statusCode = Number.isInteger(status) && status >= 400 && status <= 599
    ? status
    : 500;
  const isServerError = statusCode >= 500;

  console.error(`${req.method} ${req.path} failed:`, err);

  return res.status(statusCode).json({
    error: {
      code: isServerError
        ? 'INTERNAL_SERVER_ERROR'
        : multerError
          ? err.code === 'LIMIT_FILE_SIZE' ? 'SIZE_TOO_LARGE' : 'INVALID_UPLOAD'
          : err.code || 'REQUEST_ERROR',
      message: isServerError
        ? 'Internal server error'
        : multerError
          ? err.code === 'LIMIT_FILE_SIZE'
            ? 'PDF exceeds the 50 MB upload limit'
            : err.message
          : err.message,
    },
  });
}
