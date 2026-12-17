const mongoose = require('mongoose');

const STATUSES = ['New', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    idempotencyKey: { type: String, unique: true, sparse: true },
    customer: {
      name: { type: String, required: true },
      mobile: { type: String, required: true, index: true },
      email: { type: String, default: '' },
      address: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      pin: { type: String, required: true },
    },
    items: [
      {
        productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        name: { type: String, required: true },
        weight: { type: String, required: true },
        mrp: { type: Number, default: null },
        unitPrice: { type: Number, required: true },
        qty: { type: Number, required: true, min: 1 },
        lineTotal: { type: Number, required: true },
      },
    ],
    subtotal: { type: Number, required: true },
    deliveryCharge: { type: Number, default: 0 },
    total: { type: Number, required: true },
    status: { type: String, enum: STATUSES, default: 'New', index: true },
    paymentMethod: { type: String, enum: ['whatsapp', 'razorpay'], default: 'whatsapp' },
    paymentStatus: { type: String, enum: ['unpaid', 'paid', 'failed'], default: 'unpaid' },
    paymentRef: { type: String, default: '' },
    notes: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);

orderSchema.statics.STATUSES = STATUSES;
module.exports = mongoose.model('Order', orderSchema);
