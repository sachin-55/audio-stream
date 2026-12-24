import { envConfig } from '@/config/env.config.js';
import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';

// 1. Ensure destination directory exists
const uploadDir = path.join(envConfig.ROOTS, envConfig.UPLOADS_KEY);

const ALLOWED_MIME_TYPES = new Set(['audio/mpeg', 'audio/mp3', 'audio/x-mpeg-3']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // 2. Prevent overwrites and path traversal attacks
    const ext = path.extname(file.originalname).toLowerCase() || '.mp3';
    const filename = file.originalname
      ? path
          .basename(file.originalname, ext)
          .replace(/[^a-zA-Z0-9]/g, '_')
          .toLowerCase()
      : req?.body?.title && req?.body?.title.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    cb(null, `${filename}_${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
    files: 1,
    fields: 5,
    fieldNestingDepth: 2,
    fieldArrayIndexLimit: 10,
    parts: 20,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    // 3. Support standard 'audio/mpeg' alongside 'audio/mp3'
    if (ALLOWED_MIME_TYPES.has(file.mimetype) && ext === '.mp3') {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only MP3 files are allowed.'));
    }
  },
});

// Export middleware directly (no need to wrap in a factory function unless passing options)
export const singleAudioUpload = upload.single('audio');
