const jwt = require('jsonwebtoken');

// Protects admin-only routes. Expects header: Authorization: Bearer <token>
function requireAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ ok: false, error: 'Login required' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (payload.role !== 'super_admin') throw new Error('bad role');
    req.admin = { id: payload.sub, username: payload.username };
    return next();
  } catch (err) {
    return res.status(401).json({ ok: false, error: 'Session expired or invalid. Please log in again.' });
  }
}

function signAdminToken(admin) {
  const hours = Number(process.env.SESSION_HOURS || 8);
  return jwt.sign(
    { sub: String(admin._id), username: admin.username, role: admin.role },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: `${hours}h` }
  );
}

module.exports = { requireAdmin, signAdminToken };
