// Checks that MONGODB_URI works. Run from the backend folder:  npm run test-db
require('dotenv').config();
const mongoose = require('mongoose');

(async () => {
  if (!process.env.MONGODB_URI || process.env.MONGODB_URI.includes('<password>')) {
    console.error('MONGODB_URI is missing or still has <password>. Put the real connection string in .env first.');
    process.exit(1);
  }
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
    const cols = await mongoose.connection.db.listCollections().toArray();
    console.log('Connected to MongoDB Atlas.');
    console.log('Database:', mongoose.connection.name, '| collections so far:', cols.length);
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('Connection failed:', err.message);
    console.error('Check: password correct (special characters URL-encoded), Network Access allows your IP, and the cluster is ready.');
    process.exit(1);
  }
})();
