const express = require('express');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Customer = require('../models/Customer');
const { requireAdmin } = require('../middleware/auth');
const { orderInput, mongoId, z } = require('../utils/validate');

const router = express.Router();
const DELIVERY_CHARGE = Number(process.env.DELIVERY_CHARGE || 0); // set when client confirms it

function newOrderNumber() {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `NJ${stamp}${rand}`;
}

// POST /api/orders  (public, guest checkout)
// Prices and stock are checked on the server. The browser's prices are never trusted.
router.post('/', async (req, res, next) => {
  try {
    const body = orderInput.parse(req.body);

    if (body.idempotencyKey) {
      const existing = await Order.findOne({ idempotencyKey: body.idempotencyKey }).lean();
      if (existing) return res.json({ ok: true, duplicate: true, orderNumber: existing.orderNumber, total: existing.total, status: existing.status });
    }

    const session = await mongoose.startSession();
    let created;
    try {
      await session.withTransaction(async () => {
        const ids = [...new Set(body.items.map((i) => i.productId))];
        const products = await Product.find({ _id: { $in: ids }, enabled: true, archived: false }).session(session).lean();
        const byId = new Map(products.map((p) => [String(p._id), p]));

        const lines = [];
        for (const item of body.items) {
          const p = byId.get(item.productId);
          if (!p) throw httpError(404, 'A product in your cart is no longer available');
          const w = (p.weights || []).find((x) => x.label === item.weight && x.enabled !== false);
          if (!w) throw httpError(404, `${p.name}: weight ${item.weight} is not available`);
          if (w.price == null) throw httpError(422, `${p.name} (${w.label}) price is not set yet. Please contact us on WhatsApp.`);
          if (w.stock != null && w.stock < item.qty) throw httpError(409, `${p.name} (${w.label}) has only ${w.stock} left`);

          // Reduce stock inside the transaction. Fails safely if stock ran out meanwhile.
          if (w.stock != null) {
            const r = await Product.updateOne(
              { _id: p._id, weights: { $elemMatch: { label: w.label, stock: { $gte: item.qty } } } },
              { $inc: { 'weights.$[w].stock': -item.qty } },
              { arrayFilters: [{ 'w.label': w.label }], session }
            );
            if (r.modifiedCount !== 1) throw httpError(409, `${p.name} (${w.label}) just went out of stock`);
          }

          lines.push({
            productId: p._id,
            name: p.name,
            weight: w.label,
            mrp: w.mrp ?? null,
            unitPrice: w.price,
            qty: item.qty,
            lineTotal: w.price * item.qty,
          });
        }

        const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
        const [order] = await Order.create(
          [
            {
              orderNumber: newOrderNumber(),
              idempotencyKey: body.idempotencyKey,
              customer: body.customer,
              items: lines,
              subtotal,
              deliveryCharge: DELIVERY_CHARGE,
              total: subtotal + DELIVERY_CHARGE,
              paymentMethod: body.paymentMethod,
              notes: body.notes || '',
            },
          ],
          { session }
        );
        created = order;
        // keep the customer record in step with their latest order details
        await Customer.updateOne(
          { mobile: body.customer.mobile },
          { $set: { name: body.customer.name, email: body.customer.email || '', address: body.customer.address, city: body.customer.city, state: body.customer.state, pin: body.customer.pin, lastOrderAt: new Date() } },
          { upsert: true, session }
        );
      });
    } finally {
      await session.endSession();
    }

    res.status(201).json({ ok: true, orderNumber: created.orderNumber, total: created.total, status: created.status });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/track?orderNumber=NJ...&mobile=9876543210  (public, customer order tracking)
router.get('/track', async (req, res, next) => {
  try {
    const { orderNumber, mobile } = z
      .object({ orderNumber: z.string().min(5).max(40), mobile: z.string().regex(/^[6-9]\d{9}$/) })
      .parse(req.query);
    const o = await Order.findOne({ orderNumber: orderNumber.toUpperCase(), 'customer.mobile': mobile }).lean();
    if (!o) return res.status(404).json({ ok: false, error: 'No order found for these details' });
    res.json({ ok: true, orderNumber: o.orderNumber, status: o.status, total: o.total, createdAt: o.createdAt });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders  (admin)  ?status=&q=&from=YYYY-MM-DD&to=YYYY-MM-DD&page=1&limit=20
router.get('/', requireAdmin, async (req, res, next) => {
  try {
    const q = z
      .object({
        status: z.enum(Order.STATUSES).optional(),
        q: z.string().max(80).optional(),
        from: z.string().optional(),
        to: z.string().optional(),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
      })
      .parse(req.query);

    const filter = {};
    if (q.status) filter.status = q.status;
    if (q.q) {
      const rx = { $regex: escapeRegex(q.q), $options: 'i' };
      filter.$or = [{ orderNumber: rx }, { 'customer.mobile': rx }, { 'customer.name': rx }];
    }
    if (q.from || q.to) {
      filter.createdAt = {};
      if (q.from) filter.createdAt.$gte = new Date(q.from);
      if (q.to) filter.createdAt.$lte = new Date(`${q.to}T23:59:59.999Z`);
    }

    const [items, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
      Order.countDocuments(filter),
    ]);
    res.json({ ok: true, items, total, page: q.page, limit: q.limit });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/:id  (admin)
router.get('/:id', requireAdmin, async (req, res, next) => {
  try {
    mongoId.parse(req.params.id);
    const o = await Order.findById(req.params.id).lean();
    if (!o) return res.status(404).json({ ok: false, error: 'Order not found' });
    res.json({ ok: true, item: o });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/orders/:id/status  (admin)  { status, paymentStatus?, paymentRef? }
// Cancelling gives the stock back, but only once.
router.patch('/:id/status', requireAdmin, async (req, res, next) => {
  try {
    mongoId.parse(req.params.id);
    const body = z
      .object({
        status: z.enum(Order.STATUSES),
        paymentStatus: z.enum(['unpaid', 'paid', 'failed']).optional(),
        paymentRef: z.string().max(100).optional(),
      })
      .parse(req.body);

    const session = await mongoose.startSession();
    let updated;
    try {
      await session.withTransaction(async () => {
        const order = await Order.findById(req.params.id).session(session);
        if (!order) throw httpError(404, 'Order not found');
        const wasCancelled = order.status === 'Cancelled';

        if (body.status === 'Cancelled' && !wasCancelled) {
          for (const line of order.items) {
            await Product.updateOne(
              { _id: line.productId },
              { $inc: { 'weights.$[w].stock': line.qty } },
              { arrayFilters: [{ 'w.label': line.weight, 'w.stock': { $ne: null } }], session }
            );
          }
        }
        if (wasCancelled && body.status !== 'Cancelled') {
          throw httpError(409, 'A cancelled order cannot be reopened. Create a new order instead.');
        }

        order.status = body.status;
        if (body.paymentStatus) order.paymentStatus = body.paymentStatus;
        if (body.paymentRef !== undefined) order.paymentRef = body.paymentRef;
        await order.save({ session });
        updated = order.toObject();
      });
    } finally {
      await session.endSession();
    }
    res.json({ ok: true, item: updated });
  } catch (err) {
    next(err);
  }
});

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = router;
