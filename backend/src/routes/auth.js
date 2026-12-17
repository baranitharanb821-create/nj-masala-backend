const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const Admin = require('../models/Admin');
const { requireAdmin, signAdminToken } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// POST /api/auth/login  { username, password }  ->  { token }
router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { username, password } = z
      .object({ username: z.string().min(3).max(120), password: z.string().min(1).max(200) })
      .parse(req.body);

    const admin = await Admin.findOne({ username: username.trim().toLowerCase() });
    // Same message for wrong user and wrong password, so attackers cannot tell which one is wrong.
    const fail = () => res.status(401).json({ ok: false, error: 'Wrong username or password' });

    if (!admin) return fail();
    if (admin.lockedUntil && admin.lockedUntil > new Date()) {
      return res.status(423).json({ ok: false, error: 'Account locked for a while after too many failed attempts' });
    }

    const good = await bcrypt.compare(password, admin.passwordHash);
    if (!good) {
      admin.failedLogins += 1;
      if (admin.failedLogins >= 5) {
        admin.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
        admin.failedLogins = 0;
      }
      await admin.save();
      return fail();
    }

    admin.failedLogins = 0;
    admin.lockedUntil = null;
    admin.lastLoginAt = new Date();
    await admin.save();
    res.json({ ok: true, token: signAdminToken(admin), username: admin.username, expiresInHours: Number(process.env.SESSION_HOURS || 8) });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me  (admin)
router.get('/me', requireAdmin, (req, res) => {
  res.json({ ok: true, admin: req.admin });
});

// POST /api/auth/change-password  { currentPassword, newPassword }  (admin)
router.post('/change-password', requireAdmin, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = z
      .object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(8).max(200) })
      .parse(req.body);
    const admin = await Admin.findById(req.admin.id);
    if (!admin) return res.status(404).json({ ok: false, error: 'Admin not found' });
    if (!(await bcrypt.compare(currentPassword, admin.passwordHash))) {
      return res.status(401).json({ ok: false, error: 'Current password is wrong' });
    }
    admin.passwordHash = await bcrypt.hash(newPassword, 12);
    await admin.save();
    res.json({ ok: true, message: 'Password changed. Please log in again.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
