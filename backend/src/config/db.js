const mongoose = require('mongoose');

// Re-use one connection across requests (important on Vercel / serverless).
let cached = global.__njMongo;
if (!cached) cached = global.__njMongo = { conn: null, promise: null };

async function connectDB() {
  if (cached.conn) return cached.conn;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');
  if (!cached.promise) {
    mongoose.set('strictQuery', true);
    cached.promise = mongoose.connect(uri, { autoIndex: true, serverSelectionTimeoutMS: 8000 });
  }
  cached.conn = await cached.promise;
  return cached.conn;
}

module.exports = { connectDB };
