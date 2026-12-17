const express = require('express');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Category = require('../models/Category');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/admin/dashboard  (admin)
router.get('/dashboard', requireAdmin, async (req, res, next) => {
  try {
    const threshold = Number(process.env.LOW_STOCK_THRESHOLD || 5);
    const live = { status: { $ne: 'Cancelled' } };

    const [products, categories, orderCounts, revenueAgg, bestSellers, salesByDay, lowStockProducts] = await Promise.all([
      Product.countDocuments({ archived: false }),
      Category.countDocuments({ enabled: true }),
      Order.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
      Order.aggregate([{ $match: live }, { $group: { _id: null, total: { $sum: '$total' }, orders: { $sum: 1 } } }]),
      Order.aggregate([
        { $match: live },
        { $unwind: '$items' },
        { $group: { _id: '$items.name', qty: { $sum: '$items.qty' }, revenue: { $sum: '$items.lineTotal' } } },
        { $sort: { qty: -1 } },
        { $limit: 5 },
      ]),
      Order.aggregate([
        { $match: { ...live, createdAt: { $gte: new Date(Date.now() - 30 * 24 * 3600 * 1000) } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } }, orders: { $sum: 1 }, sales: { $sum: '$total' } } },
        { $sort: { _id: 1 } },
      ]),
      Product.find({ archived: false, 'weights.stock': { $ne: null, $lte: threshold } }).select('name weights').lean(),
    ]);

    const byStatus = Object.fromEntries(Order.STATUSES.map((s) => [s, 0]));
    orderCounts.forEach((r) => (byStatus[r._id] = r.n));

    res.json({
      ok: true,
      totals: {
        products,
        categories,
        orders: Object.values(byStatus).reduce((a, b) => a + b, 0),
        revenue: revenueAgg[0]?.total || 0,
        liveOrders: revenueAgg[0]?.orders || 0,
      },
      ordersByStatus: byStatus,
      pendingOrders: byStatus.New + byStatus.Confirmed + byStatus.Packed,
      lowStock: lowStockProducts.flatMap((p) =>
        p.weights.filter((w) => w.stock != null && w.stock <= threshold).map((w) => ({ product: p.name, weight: w.label, stock: w.stock }))
      ),
      bestSellers,
      salesByDay: salesByDay.map((d) => ({ date: d._id, orders: d.orders, sales: d.sales })),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
