// Central error handler. Never leaks stack traces or database details to clients.
function notFound(req, res) {
  res.status(404).json({ ok: false, error: 'Not found' });
}

function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ ok: false, error: 'Invalid JSON body' });
  }
  if (err.name === 'ZodError') {
    return res.status(400).json({ ok: false, error: 'Validation failed', details: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
  }
  if (err.code === 11000) {
    return res.status(409).json({ ok: false, error: 'Already exists (duplicate value)' });
  }
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ ok: false, error: 'File is too large' });
  }
  if (err.status && err.status < 500) {
    return res.status(err.status).json({ ok: false, error: err.message });
  }
  console.error('Unhandled error:', err);
  return res.status(500).json({ ok: false, error: 'Something went wrong' });
}

module.exports = { notFound, errorHandler };
