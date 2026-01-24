const express = require('express');
const router = express.Router();
const upload = require('../utils/multerConfig');

// Controllers
const AuthController = require('../controllers/AuthController');
const NoteController = require('../controllers/NoteController');
const UserController = require('../controllers/UserController');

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

// --- Note Routes ---
router.get('/notes', requireLogin, NoteController.getNotes);
router.post('/notes', requireAdmin, upload.single('file'), NoteController.uploadNote);
router.put('/notes/:id', requireAdmin, upload.single('file'), NoteController.updateNote);
router.delete('/notes/:id', requireAdmin, NoteController.deleteNote);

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
