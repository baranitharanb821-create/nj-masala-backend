const mongoose = require('mongoose');

// Product / category photos are stored in MongoDB so they survive serverless redeploys.
const imageSchema = new mongoose.Schema(
  {
    data: { type: Buffer, required: true },
    contentType: { type: String, required: true },
    size: { type: Number, required: true },
    originalName: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Image', imageSchema);
