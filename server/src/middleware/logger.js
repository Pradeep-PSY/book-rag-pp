export default function logger(req, res, next) {
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    console.log(
      `${req.method} ${req.path} ${res.statusCode} ${durationMs.toFixed(1)}ms`,
    );
  });

  next();
}
