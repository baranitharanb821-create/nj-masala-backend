const express = require('express');
const mongoose = require('mongoose');
const Image = require('../models/Image');
const upload = require('../middleware/upload');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

// POST /api/images  multipart form, field "file"  (admin)  ->  { id, url }
router.post('/', requireAdmin, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ ok: false, error: 'Choose an image file' });
    const img = await Image.create({
      data: req.file.buffer,
      contentType: req.file.mimetype,
      size: req.file.size,
      originalName: (req.file.originalname || '').slice(0, 120),
    });
    res.status(201).json({ ok: true, id: img._id, url: `/api/images/${img._id}` });
  } catch (err) {
    next(err);
  }
});

// GET /api/images/:id  (public, cached by browsers and CDN)
router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).end();
    const img = await Image.findById(req.params.id).select('data contentType').lean();
    if (!img) return res.status(404).end();
    res.set({
      'Content-Type': img.contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    res.send(Buffer.from(img.data));
  } catch (err) {
    next(err);
  }
});

// DELETE /api/images/:id  (admin)
router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ ok: false, error: 'Not found' });
    await Image.deleteOne({ _id: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
