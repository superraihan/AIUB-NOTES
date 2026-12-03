/**
 * Cloud storage helper — Cloudinary-backed note files.
 *
 * Modes:
 *  - CLOUDINARY_URL (or CLOUDINARY_CLOUD_NAME + API_KEY + API_SECRET) set
 *    → uploads go to Cloudinary and survive container restarts (Render free).
 *  - Not set → classic local ./uploads disk storage (development).
 */
const { v2: cloudinary } = require('cloudinary');
const crypto = require('crypto');

const isCloudConfigured = () =>
    Boolean(
        process.env.CLOUDINARY_URL ||
        (process.env.CLOUDINARY_CLOUD_NAME &&
            process.env.CLOUDINARY_API_KEY &&
            process.env.CLOUDINARY_API_SECRET)
    );

let configured = false;
function ensureConfig() {
    if (configured) return;
    if (process.env.CLOUDINARY_URL) {
        cloudinary.config(process.env.CLOUDINARY_URL);
    } else {
        cloudinary.config({
            cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
            api_key: process.env.CLOUDINARY_API_KEY,
            api_secret: process.env.CLOUDINARY_API_SECRET,
            secure: true
        });
    }
    configured = true;
}

/** Upload a memory buffer as a raw file. Returns { public_id, secure_url, bytes } */
function uploadBuffer(buffer, originalName) {
    ensureConfig();
    const ext = (originalName.match(/\.[A-Za-z0-9]+$/) || [''])[0];
    const uniqueName = `aiub-notes/${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            {
                resource_type: 'raw',
                public_id: uniqueName,
                use_filename: false,
                overwrite: false,
                // Keep original extension so browsers can infer the file type
                filename_override: originalName,
                discard_original_filename: true
            },
            (err, result) => {
                if (err) reject(err);
                else resolve({ public_id: result.public_id, secure_url: result.secure_url, bytes: result.bytes });
            }
        );
        // NOTE: stream.end(buffer) only — the 2nd arg of stream.end() is an
        // encoding string, so an options object there throws
        // "Unknown encoding". Cloudinary infers everything else from the
        // upload options above.
        stream.write(buffer);
        stream.end();
    });
}

/** Delete a previously uploaded raw file by public_id. Never throws. */
async function deleteCloudFile(publicId) {
    try {
        ensureConfig();
        await cloudinary.uploader.destroy(publicId, { resource_type: 'raw', invalidate: true });
        return true;
    } catch (err) {
        console.error('Cloudinary Delete Error:', err.message);
        return false;
    }
}

module.exports = { isCloudConfigured, uploadBuffer, deleteCloudFile };
