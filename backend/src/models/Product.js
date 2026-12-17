const mongoose = require('mongoose');

// One weight option (250g, 500g, 1 kg, 2 kg ...) with its own price and stock.
const weightSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 30 },
    mrp: { type: Number, default: null, min: 0 },
    price: { type: Number, default: null, min: 0 }, // null = price not set yet
    stock: { type: Number, default: null, min: 0 }, // null = stock not tracked
    enabled: { type: Boolean, default: true },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    category: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, default: '', maxlength: 1000 },
    weights: { type: [weightSchema], default: [] },
    images: { type: [mongoose.Schema.Types.ObjectId], ref: 'Image', default: [] },
    featured: { type: Boolean, default: false },
    enabled: { type: Boolean, default: true },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

productSchema.index({ category: 1, enabled: 1, archived: 1 });
productSchema.index({ name: 'text' });

module.exports = mongoose.model('Product', productSchema);
