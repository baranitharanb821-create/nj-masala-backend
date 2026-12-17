const express = require('express');
const Product = require('../models/Product');
const { requireAdmin } = require('../middleware/auth');
const { productInput, slugify, mongoId, z } = require('../utils/validate');

const router = express.Router();
const LOW = () => Number(process.env.LOW_STOCK_THRESHOLD || 5);

// GET /api/products?q=&category=&sort=featured|newest|price_asc|price_desc&page=1&limit=24  (public)
router.get('/', async (req, res, next) => {
  try {
    const q = z
      .object({
        q: z.string().max(80).optional(),
        category: z.string().max(60).optional(),
        sort: z.enum(['featured', 'newest', 'price_asc', 'price_desc']).default('featured'),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(50).default(24),
      })
      .parse(req.query);

    const filter = { enabled: true, archived: false };
    if (q.category) filter.category = q.category.toLowerCase();
    if (q.q) filter.name = { $regex: escapeRegex(q.q), $options: 'i' };

    const sortMap = {
      featured: { featured: -1, name: 1 },
      newest: { createdAt: -1 },
      price_asc: { name: 1 },
      price_desc: { name: -1 },
    };

    const [docs, total] = await Promise.all([
      Product.find(filter).sort(sortMap[q.sort]).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
      Product.countDocuments(filter),
    ]);

    let items = docs.map(toPublic);
    if (q.sort === 'price_asc' || q.sort === 'price_desc') {
      items.sort((a, b) => (a.minPrice ?? Infinity) - (b.minPrice ?? Infinity));
      if (q.sort === 'price_desc') items.reverse();
    }
    res.json({ ok: true, items, total, page: q.page, limit: q.limit });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/admin/all  (admin, includes disabled and archived)
router.get('/admin/all', requireAdmin, async (req, res, next) => {
  try {
    const docs = await Product.find().sort({ createdAt: -1 }).lean();
    res.json({ ok: true, items: docs.map((d) => toPublic(d, true)), lowStockThreshold: LOW() });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/:idOrSlug  (public)
router.get('/:key', async (req, res, next) => {
  try {
    const key = req.params.key;
    const filter = /^[a-f\d]{24}$/i.test(key) ? { _id: key } : { slug: key.toLowerCase() };
    const doc = await Product.findOne({ ...filter, enabled: true, archived: false }).lean();
    if (!doc) return res.status(404).json({ ok: false, error: 'Product not found' });
    res.json({ ok: true, item: toPublic(doc) });
  } catch (err) {
    next(err);
  }
});

// POST /api/products  (admin)
router.post('/', requireAdmin, async (req, res, next) => {
  try {
    const body = productInput.parse(req.body);
    const slug = await uniqueSlug(slugify(body.name));
    const doc = await Product.create({ ...body, slug, category: body.category.toLowerCase(), weights: body.weights || [] });
    res.status(201).json({ ok: true, item: toPublic(doc.toObject(), true) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/products/:id  (admin)  - partial update
router.put('/:id', requireAdmin, async (req, res, next) => {
  try {
    mongoId.parse(req.params.id);
    const body = productInput.partial().parse(req.body);
    const update = { ...body };
    if (body.name) update.slug = await uniqueSlug(slugify(body.name), req.params.id);
    if (body.category) update.category = body.category.toLowerCase();
    const doc = await Product.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true }).lean();
    if (!doc) return res.status(404).json({ ok: false, error: 'Product not found' });
    res.json({ ok: true, item: toPublic(doc, true) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/products/:id  (admin)  - archives (keeps order history intact)
router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    mongoId.parse(req.params.id);
    const doc = await Product.findByIdAndUpdate(req.params.id, { archived: true, enabled: false }, { new: true });
    if (!doc) return res.status(404).json({ ok: false, error: 'Product not found' });
    res.json({ ok: true, message: 'Product archived' });
  } catch (err) {
    next(err);
  }
});

async function uniqueSlug(base, ignoreId) {
  let slug = base || 'product';
  let n = 1;
  while (await Product.exists({ slug, ...(ignoreId ? { _id: { $ne: ignoreId } } : {}) })) {
    n += 1;
    slug = `${base}-${n}`;
  }
  return slug;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Public shape: enabled weights only with a price. Admin shape: everything.
function toPublic(p, admin = false) {
  const weights = (p.weights || []).filter((w) => admin || w.enabled !== false);
  const priced = weights.filter((w) => w.price != null);
  const out = {
    id: p._id,
    name: p.name,
    slug: p.slug,
    category: p.category,
    description: p.description || '',
    images: (p.images || []).map((id) => `/api/images/${id}`),
    featured: !!p.featured,
    enabled: p.enabled,
    weights: weights.map((w) => ({
      label: w.label,
      mrp: w.mrp ?? null,
      price: w.price ?? null,
      enabled: w.enabled !== false,
      ...(admin ? { stock: w.stock ?? null } : { inStock: w.stock == null ? true : w.stock > 0 }),
    })),
    minPrice: priced.length ? Math.min(...priced.map((w) => w.price)) : null,
  };
  if (admin) {
    out.archived = !!p.archived;
    out.createdAt = p.createdAt;
    out.lowStock = weights.some((w) => w.stock != null && w.stock <= Number(process.env.LOW_STOCK_THRESHOLD || 5));
  }
  return out;
}

module.exports = router;
