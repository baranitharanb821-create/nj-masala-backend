const { z } = require('zod');

const slugify = (s) =>
  String(s)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);

const mongoId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

const weightInput = z.object({
  label: z.string().min(1).max(30),
  mrp: z.number().min(0).nullable().optional(),
  price: z.number().min(0).nullable().optional(),
  stock: z.number().int().min(0).nullable().optional(),
  enabled: z.boolean().optional(),
});

const productInput = z.object({
  name: z.string().min(2).max(120),
  category: z.string().min(1).max(60),
  description: z.string().max(1000).optional(),
  weights: z.array(weightInput).max(20).optional(),
  images: z.array(mongoId).max(10).optional(),
  featured: z.boolean().optional(),
  enabled: z.boolean().optional(),
});

const categoryInput = z.object({
  name: z.string().min(2).max(80),
  description: z.string().max(500).optional(),
  order: z.number().int().optional(),
  enabled: z.boolean().optional(),
});

const orderInput = z.object({
  idempotencyKey: z.string().min(8).max(100).optional(),
  customer: z.object({
    name: z.string().min(2).max(80),
    mobile: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
    email: z.string().email().or(z.literal('')).optional(),
    address: z.string().min(5).max(300),
    city: z.string().min(2).max(60),
    state: z.string().min(2).max(60),
    pin: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code'),
  }),
  items: z
    .array(
      z.object({
        productId: mongoId,
        weight: z.string().min(1).max(30),
        qty: z.number().int().min(1).max(50),
      })
    )
    .min(1)
    .max(30),
  paymentMethod: z.enum(['whatsapp', 'razorpay']).default('whatsapp'),
  notes: z.string().max(500).optional(),
});

module.exports = { z, slugify, mongoId, productInput, categoryInput, orderInput };
