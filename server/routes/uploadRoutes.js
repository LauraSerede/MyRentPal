// server/routes/uploadRoutes.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const cloudinary = require('cloudinary').v2;
const { protect } = require('../middleware/authMiddleware');

// ── Where images go ─────────────────────────────────────────────────
// Production: set CLOUDINARY_URL and images are stored on Cloudinary. Hosts like Render
// wipe the server's disk on every deploy and restart, so files saved there would vanish.
// Development: leave CLOUDINARY_URL unset and images are saved to server/uploads/.
// (The Cloudinary SDK reads CLOUDINARY_URL from the environment by itself.)
const useCloudinary = Boolean(process.env.CLOUDINARY_URL);

const storage = useCloudinary
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination(req, file, cb) {
        cb(null, path.join(__dirname, '..', 'uploads'));
      },
      filename(req, file, cb) {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${uuidv4()}${ext}`);
      },
    });

const fileFilter = (req, file, cb) => {
  const allowed = /jpeg|jpg|png|webp|avif/;
  const ext = path.extname(file.originalname).toLowerCase().slice(1);
  if (allowed.test(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed (jpg, png, webp)'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
});

const uploadToCloudinary = (buffer) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'myrentpal',
        resource_type: 'image',
        // Shrink large phone photos, and serve WebP/AVIF at a sensible quality.
        transformation: [{ width: 1600, height: 1600, crop: 'limit' }, { fetch_format: 'auto', quality: 'auto' }],
      },
      (error, result) => (error ? reject(error) : resolve(result))
    );
    stream.end(buffer);
  });

// ── POST /api/upload ─────────────────────────────────────────────────
// @access  Private (must be logged in)
// Returns { url }: a full https:// address on Cloudinary, or /uploads/<file> in development.
router.post('/', protect, upload.single('image'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'No file uploaded' });
  }

  if (!useCloudinary) {
    return res.json({ url: `/uploads/${req.file.filename}` });
  }

  try {
    const result = await uploadToCloudinary(req.file.buffer);
    res.json({ url: result.secure_url });
  } catch (error) {
    console.error('[Upload] Cloudinary upload failed:', error.message);
    res.status(502).json({ message: 'Image upload failed, please try again' });
  }
});

module.exports = router;
