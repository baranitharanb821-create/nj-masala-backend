const express = require('express');
const Category = require('../models/Category');
const { requireAdmin } = require('../middleware/auth');
const { categoryInput, slugify, mongoId } = require('../utils/validate');

const router = express.Router();

// GET /api/categories  (public, enabled only)
router.get('/', async (req, res, next) => {
  try {
    const items = await Category.find({ enabled: true }).sort({ order: 1, name: 1 }).lean();
    res.json({ ok: true, items: items.map(toPublic) });
  } catch (err) {
    next(err);
  }
});

// GET /api/categories/all  (admin, includes disabled)
router.get('/all', requireAdmin, async (req, res, next) => {
  try {
    const items = await Category.find().sort({ order: 1, name: 1 }).lean();
    res.json({ ok: true, items: items.map(toPublic) });
  } catch (err) {
    next(err);
  }
});

// POST /api/categories  (admin)
router.post('/', requireAdmin, async (req, res, next) => {
  try {
    const body = categoryInput.parse(req.body);
    const cat = await Category.create({ ...body, slug: slugify(body.name) });
    res.status(201).json({ ok: true, item: toPublic(cat) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/categories/:id  (admin)
router.put('/:id', requireAdmin, async (req, res, next) => {
  try {
    mongoId.parse(req.params.id);
    const body = categoryInput.partial().parse(req.body);
    if (body.name) body.slug = slugify(body.name);
    const cat = await Category.findByIdAndUpdate(req.params.id, body, { new: true }).lean();
    if (!cat) return res.status(404).json({ ok: false, error: 'Category not found' });
    res.json({ ok: true, item: toPublic(cat) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/categories/:id  (admin)  - only if no product uses it
router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    mongoId.parse(req.params.id);
    const cat = await Category.findById(req.params.id);
    if (!cat) return res.status(404).json({ ok: false, error: 'Category not found' });
    const Product = require('../models/Product');
    const used = await Product.countDocuments({ category: cat.slug, archived: false });
    if (used) return res.status(409).json({ ok: false, error: `${used} product(s) still use this category` });
    await cat.deleteOne();
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

function toPublic(c) {
  return {
    id: c._id,
    name: c.name,
    slug: c.slug,
    description: c.description || '',
    imageUrl: c.imageId ? `/api/images/${c.imageId}` : null,
    order: c.order || 0,
    enabled: c.enabled,
  };
}

module.exports = router;
