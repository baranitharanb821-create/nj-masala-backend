// Creates the ONE super admin from environment variables. Run once after setting up .env:
//   npm run create-admin
require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Admin = require('../src/models/Admin');

(async () => {
  const username = (process.env.ADMIN_USERNAME || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!username || password.length < 8) {
    console.error('Set ADMIN_USERNAME and ADMIN_PASSWORD (password at least 8 characters) in .env first.');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });

  const count = await Admin.countDocuments();
  if (count > 0) {
    const existing = await Admin.findOne();
    if (existing.username !== username) {
      console.error(`An admin already exists (${existing.username}). Only one super admin is allowed.`);
      process.exit(1);
    }
    existing.passwordHash = await bcrypt.hash(password, 12);
    await existing.save();
    console.log('Admin password updated.');
  } else {
    await Admin.create({ username, passwordHash: await bcrypt.hash(password, 12) });
    console.log('Super admin created:', username);
  }
  await mongoose.disconnect();
})().catch((err) => {
  console.error('Failed:', err.message);
  process.exit(1);
});
