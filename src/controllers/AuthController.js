const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { sendVerificationEmail, sendPasswordResetEmail } = require('../services/emailService');
const { clearStatsCache } = require('./NoteController');
const User = require('../models/User');

const login = async (req, res) => {
    const { username, password } = req.body;
    console.log(`Login Attempt: ${username}`);

    if (!username || !password) {
        return res.status(400).json({ success: false, message: 'Username and password are required' });
    }

    try {
        const user = await User.findOne({ where: { username: username.trim() } });

        if (user && user.password && await bcrypt.compare(password, user.password)) {
            if (user.isBlocked) {
                return res.status(403).json({ success: false, message: 'Access Denied: Account Blocked.' });
            }
            if (!user.isVerified) {
                return res.status(403).json({ success: false, message: 'Please verify your email first. Check your inbox for the code.' });
            }
            // Set Session
            req.session.userId = user.id;
            req.session.role = user.role;
            req.session.username = user.username; // Store for retrieval

            return res.json({ success: true, role: user.role, username: user.username });
        }

        return res.status(401).json({ success: false, message: 'Invalid credentials' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: 'Server Internal Error' });
    }
};

const logout = (req, res) => {
    req.session.destroy(err => {
        if (err) console.error('Logout Error:', err);
        res.redirect('/');
    });
};

const changePassword = async (req, res) => {
    const userId = req.session.userId;
    const { currentPassword, newPassword } = req.body;

    try {
        const user = await User.findByPk(userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        const isMatch = await bcrypt.compare(currentPassword, user.password);
        if (!isMatch) {
            return res.status(400).json({ success: false, message: 'Current password is incorrect' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        user.password = hashedPassword;
        await user.save();

        res.json({ success: true, message: 'Password updated successfully' });
    } catch (err) {
        console.error('Change Password Error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

const createAdmin = async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ success: false, message: 'Username and password are required' });
    }

    try {
        const existingUser = await User.findOne({ where: { username } });
        if (existingUser) {
            return res.status(400).json({ success: false, message: 'Username already exists' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        await User.create({
            username,
            password: hashedPassword,
            role: 'admin',
            isVerified: true
        });

        // Clear stats cache
        clearStatsCache();
 
        res.json({ success: true, message: 'New admin created successfully' });
    } catch (err) {
        console.error('Create Admin Error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

const getMe = (req, res) => {
    if (req.session.userId) {
        res.json({ success: true, username: req.session.username, role: req.session.role });
    } else {
        res.status(401).json({ success: false, message: 'Not authenticated' });
    }
};

const initiateRegister = async (req, res) => {
    const { username, email } = req.body;
    console.log(`Registration Init: ${email}`);

    // Strict Validation
    if (!email || !username) {
        return res.status(400).json({ success: false, message: 'All fields are required' });
    }

    if (username.length < 3) {
        return res.status(400).json({ success: false, message: 'Username must be at least 3 characters' });
    }

    // AIUB Pattern: XX-XXXXX-X@student.aiub.edu (e.g. 22-49956-3@student.aiub.edu)
    const emailRegex = /^\d{2}-\d{5}-\d@student\.aiub\.edu$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({ success: false, message: 'Invalid AIUB Student Email Format (e.g. 22-12345-1@student.aiub.edu)' });
    }

    try {
        // Check availability separately so we can give a precise error
        // and never overwrite a username that belongs to another account.
        const existingByUsername = await User.findOne({ where: { username } });
        const existingByEmail = await User.findOne({ where: { email } });

        if (existingByUsername && existingByUsername.isVerified) {
            return res.status(400).json({ success: false, message: 'This username is already taken' });
        }
        if (existingByEmail && existingByEmail.isVerified) {
            return res.status(400).json({ success: false, message: 'This email is already registered' });
        }
        // Same username AND email but on two different (unverified) records -> conflict
        if (existingByUsername && existingByEmail && existingByUsername.id !== existingByEmail.id) {
            return res.status(400).json({ success: false, message: 'Username or email is pending verification under another record. Try a different username.' });
        }

        // The record we will create or refresh with the new code
        const existing = existingByEmail || existingByUsername;

        // Generate 6 digit code
        const code = Math.floor(100000 + Math.random() * 900000).toString();

        // Send Email
        const sent = await sendVerificationEmail(email, code);

        // ALWAYS Log code in development for easier testing
        console.log(`\n>>> 📧 SENT TO ${email}: ${code} <<<\n`);

        // DEV FALLBACK: when SMTP is not configured (or fails), surface the code
        // in the response so registration stays usable. Never in production.
        const devCode = (!sent && process.env.NODE_ENV !== 'production') ? code : undefined;

        if (existing) {
            // Update existing unverified user
            existing.verificationCode = code;
            existing.username = username;
            existing.email = email;
            await existing.save();
        } else {
            // Create new
            await User.create({
                username,
                email,
                verificationCode: code,
                role: 'student',
                isVerified: false,
                isBlocked: false,
                university: 'AIUB'
            });
        }

        // Return success
        const message = sent
            ? 'Verification code sent to your email'
            : 'Email service is not configured yet. Use the code shown below to verify (dev mode).';
        res.json({ success: true, message, ...(devCode && { devCode }) });

    } catch (err) {
        console.error('Init Register Error:', err);
        let msg = 'Server error: ' + err.message;
        if (err.errors && Array.isArray(err.errors)) {
            msg = err.errors.map(e => e.message).join(', ');
        }
        res.status(500).json({ success: false, message: msg });
    }
};

const verifyEmail = async (req, res) => {
    const { email, code } = req.body;
    try {
        const user = await User.findOne({ where: { email } });
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });

        if (user.verificationCode !== code) {
            return res.status(400).json({ success: false, message: 'Invalid verification code' });
        }

        user.isVerified = true;
        user.verificationCode = null; // Clear code
        await user.save();

        // Clear stats cache
        clearStatsCache();
 
        res.json({ success: true, message: 'Email verified! Please set your password.', username: user.username });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

const completeRegistration = async (req, res) => {
    const { username, password } = req.body;

    if (!password || password.length < 6) {
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    try {
        const user = await User.findOne({ where: { username } });
        if (!user || !user.isVerified) {
            return res.status(400).json({ success: false, message: 'User not verified' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        user.password = hashedPassword;
        await user.save();

        // Auto login
        req.session.userId = user.id;
        req.session.role = user.role;
        req.session.username = user.username;

        // Clear stats cache
        clearStatsCache();
 
        res.json({ success: true, message: 'Registration complete!', role: user.role });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

const forgotPassword = async (req, res) => {
    const { email } = req.body;
    try {
        const user = await User.findOne({ where: { email } });
        if (!user) {
            return res.status(404).json({ success: false, message: 'No account found with this email' });
        }

        const code = Math.floor(100000 + Math.random() * 900000).toString();
        user.resetPasswordToken = code;
        user.resetPasswordExpires = Date.now() + 15 * 60 * 1000; // 15 mins
        await user.save();

        const sent = await sendPasswordResetEmail(email, code);

        // ALWAYS Log code in development
        console.log(`\n>>> 🔐 RESET CODE FOR ${email}: ${code} <<<\n`);

        // DEV FALLBACK: surface the reset code when SMTP is not configured
        const devCode = (!sent && process.env.NODE_ENV !== 'production') ? code : undefined;

        // Return success
        const message = sent
            ? 'Password reset code sent to your email'
            : 'Email service is not configured yet. Use the code shown below to reset (dev mode).';
        res.json({ success: true, message, ...(devCode && { devCode }) });
    } catch (err) {
        console.error('Forgot Password Error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

const resetPassword = async (req, res) => {
    const { email, code, newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    try {
        const user = await User.findOne({
            where: {
                email,
                resetPasswordToken: code,
                resetPasswordExpires: { [Op.gt]: Date.now() } // Expires > Now
            }
        });

        if (!user) {
            return res.status(400).json({ success: false, message: 'Invalid or expired reset code' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        user.password = hashedPassword;
        user.resetPasswordToken = null;
        user.resetPasswordExpires = null;
        await user.save();

        res.json({ success: true, message: 'Password has been reset successfully' });

    } catch (err) {
        console.error('Reset Password Error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

module.exports = { login, logout, changePassword, createAdmin, getMe, initiateRegister, verifyEmail, completeRegistration, forgotPassword, resetPassword };
