const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { isCloudConfigured } = require('./cloudStorage');

const CLOUD = isCloudConfigured();
const MAX_FILE_MB = parseInt(process.env.MAX_UPLOAD_MB) || 25;

let upload;
if (CLOUD) {
    // Cloud mode: keep files in memory briefly, then upload to Cloudinary
    // (no disk writes — required on hosts with ephemeral storage).
    upload = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: MAX_FILE_MB * 1024 * 1024 }
    });
} else {
    const storage = multer.diskStorage({
        destination: (req, file, cb) => {
            const uploadDir = path.join(__dirname, '../../uploads');
            if (!fs.existsSync(uploadDir)) {
                fs.mkdirSync(uploadDir, { recursive: true });
            }
            cb(null, uploadDir);
        },
        filename: (req, file, cb) => {
            const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
            cb(null, uniqueSuffix + path.extname(file.originalname));
        }
    });
    upload = multer({
        storage,
        limits: { fileSize: MAX_FILE_MB * 1024 * 1024 }
    });
}

// Expose the active mode so controllers can branch on it
upload.isCloudStorage = CLOUD;
upload.maxFileMB = MAX_FILE_MB;

module.exports = upload;
