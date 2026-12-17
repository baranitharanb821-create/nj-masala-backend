const mongoose = require('mongoose');

// One record per customer, identified by mobile number. Created automatically on first order.
const customerSchema = new mongoose.Schema(
  {
    mobile: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, default: '', trim: true, lowercase: true, maxlength: 120 },
    address: { type: String, default: '', maxlength: 300 },
    city: { type: String, default: '', maxlength: 60 },
    state: { type: String, default: '', maxlength: 60 },
    pin: { type: String, default: '', maxlength: 6 },
    notes: { type: String, default: '', maxlength: 500 }, // admin-only notes
    blocked: { type: Boolean, default: false },
    lastOrderAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Customer', customerSchema);
