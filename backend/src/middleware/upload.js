const multer = require('multer');

// Images are kept in memory, then saved to MongoDB (no local disk needed on Vercel).
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1 }, // 4 MB per image
  fileFilter: (req, file, cb) => {
    if (!ALLOWED.includes(file.mimetype)) {
      return cb(Object.assign(new Error('Only JPG, PNG or WEBP images are allowed'), { status: 400 }));
    }
    cb(null, true);
  },
});

module.exports = upload;
