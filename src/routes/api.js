const express = require('express');
const router = express.Router();
const upload = require('../utils/multerConfig');

// Controllers
const AuthController = require('../controllers/AuthController');
const NoteController = require('../controllers/NoteController');
const UserController = require('../controllers/UserController');
const CourseController = require('../controllers/CourseController');
const NotificationController = require('../controllers/NotificationController');
const { sendTestEmail, isEmailConfigured } = require('../services/emailService');

// Middleware
const requireLogin = (req, res, next) => {
    console.log('requireLogin check:', {
        hasSession: !!req.session,
        userId: req.session?.userId,
        role: req.session?.role
    });
    if (req.session.userId) next();
    else res.status(401).json({ message: 'Unauthorized' });
};

const requireAdmin = (req, res, next) => {
    if (req.session.role === 'admin') next();
    else res.status(403).json({ message: 'Forbidden: Admin access required' });
};

// --- Auth Routes ---
router.get('/me', AuthController.getMe);
router.post('/login', AuthController.login);
router.get('/logout', AuthController.logout);
router.post('/change-password', requireLogin, AuthController.changePassword);
router.post('/create-admin', requireAdmin, AuthController.createAdmin);

router.post('/register/init', AuthController.initiateRegister);
router.post('/register/verify', AuthController.verifyEmail);
router.post('/register/complete', AuthController.completeRegistration);
router.post('/forgot-password', AuthController.forgotPassword);
router.post('/reset-password', AuthController.resetPassword);

// --- Email Test Route (admin only) ---
// Quick verification that SMTP credentials in .env actually deliver mail.
// Usage: curl -X POST /api/email-test -H 'Content-Type: application/json' -d '{"to":"you@gmail.com"}'
router.post('/email-test', requireAdmin, async (req, res) => {
    const { to } = req.body;
    if (!to) {
        return res.status(400).json({ success: false, message: 'Recipient "to" is required' });
    }
    if (!isEmailConfigured()) {
        return res.status(400).json({
            success: false,
            message: 'SMTP is not configured. Add EMAIL_USER and EMAIL_PASS to .env, restart the server, then retry.'
        });
    }
    const sent = await sendTestEmail(to);
    res.json({
        success: sent,
        message: sent
            ? `Test email sent to ${to}. Check the inbox (and spam folder).`
            : 'Test email failed - check email-delivery.log for the SMTP error (wrong password / wrong host / blocked port).'
    });
});

// --- Note Routes ---
router.get('/notes', requireLogin, NoteController.getNotes);
router.post('/notes', requireAdmin, upload.single('file'), NoteController.uploadNote);
router.put('/notes/:id', requireAdmin, upload.single('file'), NoteController.updateNote);
router.delete('/notes/:id', requireAdmin, NoteController.deleteNote);
// Stream a note's file (works for both local disk and Cloudinary storage)
router.get('/notes/file/:id', requireLogin, NoteController.streamNoteFile);

// --- Course Registration Routes ---
router.get('/courses', requireLogin, CourseController.getCourses);
router.post('/courses', requireAdmin, CourseController.createCourse);
router.delete('/courses/:id', requireAdmin, CourseController.deleteCourse);
router.post('/courses/:id/register', requireLogin, CourseController.registerCourse);
router.post('/courses/:id/unregister', requireLogin, CourseController.unregisterCourse);

// --- Notification Routes ---
router.get('/notifications', requireLogin, NotificationController.getNotifications);
router.post('/notifications/read-all', requireLogin, NotificationController.markAllRead);
router.post('/notifications/:id/read', requireLogin, NotificationController.markRead);

// --- User Routes ---
router.put('/users/profile', requireLogin, UserController.updateProfile);
router.get('/users', requireAdmin, UserController.getStudents);
router.post('/users/:id/block', requireAdmin, UserController.toggleBlock);
router.delete('/users/:id', requireAdmin, UserController.deleteStudent);

// --- Admin Management Routes ---
router.get('/admins', requireAdmin, UserController.getAdmins);
router.delete('/admins/:id', requireAdmin, UserController.deleteAdmin);

// --- Stats ---
router.get('/stats', requireAdmin, NoteController.getStats);

module.exports = router;
