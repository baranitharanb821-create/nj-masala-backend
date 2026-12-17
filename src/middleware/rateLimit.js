const rateLimit = require('express-rate-limit');

// Stops password guessing: max 10 login attempts per IP every 15 minutes.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many login attempts. Try again in 15 minutes.' },
});

module.exports = { loginLimiter };
