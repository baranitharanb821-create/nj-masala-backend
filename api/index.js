// Vercel serverless entry point. Vercel calls this for every request.
require('dotenv').config();
const app = require('../src/app');
const { connectDB } = require('../src/config/db');

module.exports = async (req, res) => {
  try {
    await connectDB();
  } catch (err) {
    console.error('MongoDB connection failed:', err.message);
    return res.status(503).json({ ok: false, error: 'Database unavailable' });
  }
  return app(req, res);
};
