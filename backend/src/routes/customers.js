const express = require('express');
const Customer = require('../models/Customer');
const Order = require('../models/Order');
const { requireAdmin } = require('../middleware/auth');
const { mongoId, z } = require('../utils/validate');

const router = express.Router();

// GET /api/customers?q=&page=1&limit=20  (admin)
router.get('/', requireAdmin, async (req, res, next) => {
  try {
    const q = z
      .object({
        q: z.string().max(80).optional(),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
      })
      .parse(req.query);
    const filter = {};
    if (q.q) {
      const rx = { $regex: escapeRegex(q.q), $options: 'i' };
      filter.$or = [{ name: rx }, { mobile: rx }, { email: rx }];
    }
    const [items, total] = await Promise.all([
      Customer.find(filter).sort({ lastOrderAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
      Customer.countDocuments(filter),
    ]);
    res.json({ ok: true, items, total, page: q.page, limit: q.limit });
  } catch (err) {
    next(err);
  }
});

// GET /api/customers/:id  (admin) - profile plus order count and total spent
router.get('/:id', requireAdmin, async (req, res, next) => {
  try {
    mongoId.parse(req.params.id);
    const c = await Customer.findById(req.params.id).lean();
    if (!c) return res.status(404).json({ ok: false, error: 'Customer not found' });
    const stats = await Order.aggregate([
      { $match: { 'customer.mobile': c.mobile, status: { $ne: 'Cancelled' } } },
      { $group: { _id: null, orders: { $sum: 1 }, totalSpent: { $sum: '$total' } } },
    ]);
    res.json({ ok: true, item: { ...c, orders: stats[0]?.orders || 0, totalSpent: stats[0]?.totalSpent || 0 } });
  } catch (err) {
    next(err);
  }
});

// PUT /api/customers/:id  (admin) - edit details, notes, block/unblock
router.put('/:id', requireAdmin, async (req, res, next) => {
  try {
    mongoId.parse(req.params.id);
    const body = z
      .object({
        name: z.string().min(2).max(80).optional(),
        email: z.string().email().or(z.literal('')).optional(),
        address: z.string().max(300).optional(),
        city: z.string().max(60).optional(),
        state: z.string().max(60).optional(),
        pin: z.string().regex(/^\d{6}$/).or(z.literal('')).optional(),
        notes: z.string().max(500).optional(),
        blocked: z.boolean().optional(),
      })
      .parse(req.body);
    const c = await Customer.findByIdAndUpdate(req.params.id, body, { new: true, runValidators: true }).lean();
    if (!c) return res.status(404).json({ ok: false, error: 'Customer not found' });
    res.json({ ok: true, item: c });
  } catch (err) {
    next(err);
  }
});

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = router;
