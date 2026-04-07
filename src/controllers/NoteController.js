const fs = require('fs');
const path = require('path');
const Note = require('../models/Note');
const User = require('../models/User');
const { Op } = require('sequelize');

// Helper to get upload path
const getUploadPath = (filename) => path.join(__dirname, '../../uploads', filename);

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
            attributes: ['id', 'title', 'filename', 'original_name', 'subject', 'semester', 'topic', 'fileSize', 'mimeType', 'createdAt'], // Select only needed attributes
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
    const { title, subject, semester, topic } = req.body;

    // Basic validation
    if (!title) return res.status(400).json({ message: 'Title is required' });

    try {
        const newNote = await Note.create({
            title,
            filename: req.file.filename,
            original_name: req.file.originalname,
            subject: subject || 'General',
            semester: semester || 'General',
            topic: topic || 'General',
            uploadedBy: req.session.userId, // Track who uploaded
            fileSize: req.file.size,
            mimeType: req.file.mimetype
        });

        // Invalidate stats cache when new note added
        clearStatsCache();

        // Emit real-time event
        if (req.io) {
            req.io.emit('new-note', {
                title: title,
                subject: subject || 'General'
            });
        }

        res.json({ success: true, message: 'Note uploaded successfully', note: newNote });
    } catch (err) {
        console.error('Upload Note Error:', err);
        res.status(500).json({ message: 'Error saving note', error: err.message });
    }
};

const updateNote = async (req, res) => {
    const noteId = req.params.id;
    const { title, subject, semester, topic } = req.body;
    const updates = { title, subject, semester, topic };

    try {
        const note = await Note.findByPk(noteId);
        if (!note) return res.status(404).json({ message: 'Note not found' });

        // Handle File Update
        if (req.file) {
            const oldPath = getUploadPath(note.filename);
            if (fs.existsSync(oldPath)) {
                try { fs.unlinkSync(oldPath); } catch (e) { console.error('File delete error:', e); }
            }
            updates.filename = req.file.filename;
            updates.original_name = req.file.originalname;
            updates.fileSize = req.file.size;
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
            const filePath = getUploadPath(note.filename);
            if (fs.existsSync(filePath)) {
                try { fs.unlinkSync(filePath); } catch (err) { console.error('File Delete Error:', err); }
            }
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

module.exports = { getNotes, uploadNote, updateNote, deleteNote, getStats, clearStatsCache };
