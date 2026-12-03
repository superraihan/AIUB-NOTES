const fs = require('fs');
const path = require('path');
const Note = require('../models/Note');
const User = require('../models/User');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const Notification = require('../models/Notification');
const { Op } = require('sequelize');
const upload = require('../utils/multerConfig');
const fetch = require('node-fetch');

// Helper to get upload path
const getUploadPath = (filename) => path.join(__dirname, '../../uploads', filename);
const isCloudStorage = upload.isCloudStorage;

/** Store an uploaded file: Cloudinary when configured, local disk otherwise. */
async function storeFile(req) {
    if (isCloudStorage) {
        try {
            const { uploadBuffer } = require('../utils/cloudStorage');
            const result = await uploadBuffer(req.file.buffer, req.file.originalname);
            return {
                filename: result.public_id,
                fileUrl: result.secure_url,
                size: result.bytes || req.file.buffer.length
            };
        } catch (err) {
            // Cloud unreachable or credentials/cloud-name misconfigured —
            // keep the note by writing the in-memory buffer to local disk
            // instead of failing the whole upload.
            console.error('Cloudinary upload failed, saving to local disk instead:', err.message);
        }
    }

    // Local disk storage (normal mode, and the fallback path above)
    if (!req.file.filename) {
        // memory-storage mode: the file lives in RAM — persist it ourselves
        const uploadDir = path.join(__dirname, '../../uploads');
        if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
        const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(req.file.originalname)}`;
        fs.writeFileSync(path.join(uploadDir, filename), req.file.buffer);
        req.file.filename = filename;
    }
    return { filename: req.file.filename, fileUrl: null, size: req.file.size || req.file.buffer.length };
}

/** Remove the physical file of a note (cloud or disk). Never throws. */
async function removeFile(note) {
    try {
        if (note.fileUrl) {
            const { deleteCloudFile } = require('../utils/cloudStorage');
            await deleteCloudFile(note.filename);
        } else {
            const filePath = getUploadPath(note.filename);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        }
    } catch (err) {
        console.error('File Delete Error:', err.message);
    }
}

// Simple in-memory cache for stats (5 minute TTL)
let statsCache = null;
let statsCacheTime = null;
const STATS_CACHE_TTL = 5 * 60 * 1000; // 5 minutes
 
const clearStatsCache = () => {
    statsCache = null;
    statsCacheTime = null;
};

const getNotes = async (req, res) => {
    try {
        // Extract pagination parameters
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 50; // Default 50 notes per page
        const offset = (page - 1) * limit;

        // Extract filter parameters
        const { subject, semester, topic, search } = req.query;

        // Build WHERE clause based on filters
        const whereClause = {};
        if (subject && subject !== 'All') whereClause.subject = subject;
        if (semester && semester !== 'All') whereClause.semester = semester;
        if (topic && topic !== 'All') whereClause.topic = topic;

        // Add search functionality (searches in title and original_name)
        if (search) {
            whereClause[Op.or] = [
                { title: { [Op.like]: `%${search}%` } },
                { original_name: { [Op.like]: `%${search}%` } }
            ];
        }

        // Execute optimized query with pagination and filtering
        const { count, rows: notes } = await Note.findAndCountAll({
            where: whereClause,
            attributes: ['id', 'title', 'filename', 'original_name', 'subject', 'semester', 'topic', 'fileSize', 'mimeType', 'fileUrl', 'createdAt'], // Select only needed attributes
            include: [
                {
                    model: User,
                    as: 'uploader',
                    attributes: ['id', 'username', 'role'], // Only fetch needed user fields
                    required: false // LEFT JOIN (notes without uploader still show)
                }
            ],
            order: [['createdAt', 'DESC']], // Order by creation date (indexed)
            limit: limit,
            offset: offset
        });

        // Send response with pagination metadata
        res.json({
            notes: notes,
            pagination: {
                total: count,
                page: page,
                limit: limit,
                totalPages: Math.ceil(count / limit),
                hasMore: offset + notes.length < count
            }
        });
    } catch (err) {
        console.error('Get Notes Error:', err);
        res.status(500).json({ message: 'Error fetching notes', error: err.message });
    }
};

const uploadNote = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
    }
    const { title, subject, semester, topic, courseId } = req.body;

    // Basic validation
    if (!title) return res.status(400).json({ message: 'Title is required' });

    try {
        // Resolve the course this note belongs to — it drives the
        // targeted notifications (only registered students get notified)
        let course = null;
        if (courseId) {
            course = await Course.findByPk(courseId);
            if (!course) {
                return res.status(404).json({ message: 'Selected course not found' });
            }
        }

        const stored = await storeFile(req);

        const newNote = await Note.create({
            title,
            filename: stored.filename,
            fileUrl: stored.fileUrl,
            original_name: req.file.originalname,
            subject: course ? course.name : (subject || 'General'),
            semester: semester || 'General',
            topic: topic || 'General',
            courseId: course ? course.id : null,
            uploadedBy: req.session.userId, // Track who uploaded
            fileSize: stored.size,
            mimeType: req.file.mimetype
        });

        // Invalidate stats cache when new note added
        clearStatsCache();

        // ---- Targeted notifications ----
        // Notify ONLY the students registered for this course.
        // Students with no registration (or not registered for this
        // course) receive nothing at all.
        let notifiedCount = 0;
        if (course) {
            const enrollments = await Enrollment.findAll({
                where: { courseId: course.id },
                attributes: ['userId']
            });
            const recipientIds = enrollments.map(e => e.userId);

            if (recipientIds.length > 0) {
                // 1) Persist notifications (visible even when the student
                //    is offline and on next login)
                await Notification.bulkCreate(recipientIds.map(uid => ({
                    userId: uid,
                    noteId: newNote.id,
                    courseId: course.id,
                    title: `New note in ${course.name}`,
                    message: `"${title}" (Topic: ${topic || 'General'}) was uploaded for your registered course ${course.name}.`
                })));

                // 2) Real-time push — emit strictly to the private room
                //    of each registered student (user_<id>)
                const payload = {
                    noteId: newNote.id,
                    courseId: course.id,
                    courseName: course.name,
                    title,
                    topic: topic || 'General',
                    createdAt: new Date().toISOString()
                };
                recipientIds.forEach(uid => {
                    if (req.io) req.io.to(`user_${uid}`).emit('new-notification', payload);
                });

                notifiedCount = recipientIds.length;
            }
        }

        res.json({
            success: true,
            message: notifiedCount > 0
                ? `Note uploaded successfully — ${notifiedCount} registered student(s) notified`
                : (course
                    ? 'Note uploaded successfully — no students are registered for this course yet'
                    : 'Note uploaded successfully'),
            note: newNote,
            notified: notifiedCount
        });
    } catch (err) {
        console.error('Upload Note Error:', err);
        res.status(500).json({ message: 'Error saving note', error: err.message });
    }
};

const updateNote = async (req, res) => {
    const noteId = req.params.id;
    const { title, semester, topic, courseId } = req.body;
    const updates = { title, semester, topic };

    try {
        const note = await Note.findByPk(noteId);
        if (!note) return res.status(404).json({ message: 'Note not found' });

        // Handle course change (re-links the note; editing a note does
        // NOT send notifications — only new uploads do)
        if (courseId !== undefined && courseId !== '') {
            const course = await Course.findByPk(courseId);
            if (!course) return res.status(404).json({ message: 'Selected course not found' });
            updates.courseId = course.id;
            updates.subject = course.name;
        }

        // Handle File Update
        if (req.file) {
            await removeFile(note); // delete old copy (cloud or disk)
            const stored = await storeFile(req);
            updates.filename = stored.filename;
            updates.fileUrl = stored.fileUrl;
            updates.original_name = req.file.originalname;
            updates.fileSize = stored.size;
            updates.mimeType = req.file.mimetype;
        }

        await note.update(updates);

        // Invalidate stats cache
        clearStatsCache();

        res.json({ success: true, message: 'Note updated successfully', note: note });
    } catch (err) {
        console.error('Update Note Error:', err);
        res.status(500).json({ message: 'Error updating note', error: err.message });
    }
};

const deleteNote = async (req, res) => {
    const noteId = req.params.id;

    try {
        const note = await Note.findByPk(noteId);
        if (note) {
            await removeFile(note);
            await note.destroy();

            // Invalidate stats cache
            clearStatsCache();

            res.json({ success: true, message: 'Note deleted successfully' });
        } else {
            res.status(404).json({ message: 'Note not found' });
        }
    } catch (err) {
        console.error('Delete Note Error:', err);
        res.status(500).json({ message: 'Error deleting note', error: err.message });
    }
};

const getStats = async (req, res) => {
    try {
        // Check if cache is valid
        const now = Date.now();
        if (statsCache && statsCacheTime && (now - statsCacheTime < STATS_CACHE_TTL)) {
            // Return cached stats
            return res.json({ ...statsCache, cached: true });
        }

        // Fetch fresh stats (optimized count queries)
        const [studentCount, adminCount, noteCount] = await Promise.all([
            User.count({ where: { role: 'student', isVerified: true } }),
            User.count({ where: { role: 'admin', isVerified: true } }),
            Note.count()
        ]);

        // Update cache
        statsCache = { students: studentCount, admins: adminCount, notes: noteCount };
        statsCacheTime = now;

        res.json({ ...statsCache, cached: false });
    } catch (err) {
        console.error('Stats Error:', err);
        res.status(500).json({ students: 0, admins: 0, notes: 0, error: err.message });
    }
};

/**
 * Stream a note's file through the server — works identically for local
 * disk storage and Cloudinary. Preview: inline; add ?download=1 for
 * attachment disposition with the original filename.
 */
const streamNoteFile = async (req, res) => {
    try {
        const note = await Note.findByPk(req.params.id, {
            attributes: ['id', 'filename', 'original_name', 'fileUrl', 'mimeType']
        });
        if (!note) return res.status(404).json({ message: 'Note not found' });

        const disposition = `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${(note.original_name || 'note').replace(/"/g, '')}"`;

        // Cloud-stored file: stream from the delivery URL
        if (note.fileUrl) {
            const upstream = await fetch(note.fileUrl);
            if (!upstream.ok) {
                return res.status(502).json({ message: 'File source unavailable' });
            }
            res.setHeader('Content-Type', note.mimeType || 'application/octet-stream');
            res.setHeader('Content-Disposition', disposition);
            if (upstream.headers.get('content-length')) {
                res.setHeader('Content-Length', upstream.headers.get('content-length'));
            }
            upstream.body.pipe(res);
            return;
        }

        // Local disk file
        const filePath = getUploadPath(note.filename);
        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ message: 'File not found on the server' });
        }
        res.setHeader('Content-Type', note.mimeType || 'application/octet-stream');
        res.setHeader('Content-Disposition', disposition);
        res.sendFile(filePath);
    } catch (err) {
        console.error('Stream Note File Error:', err);
        res.status(500).json({ message: 'Error streaming file', error: err.message });
    }
};

module.exports = { getNotes, uploadNote, updateNote, deleteNote, streamNoteFile, getStats, clearStatsCache };
