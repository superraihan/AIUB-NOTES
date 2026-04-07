const User = require('../models/User');
const { clearStatsCache } = require('./NoteController');

const getStudents = async (req, res) => {
    try {
        const students = await User.findAll({
            where: { role: 'student', isVerified: true },
            attributes: ['id', 'username', 'isBlocked']
        });
        res.json(students);
    } catch (err) {
        res.status(500).json({ message: 'Error fetching students' });
    }
};

const toggleBlock = async (req, res) => {
    const { id } = req.params;
    try {
        const user = await User.findByPk(id);
        if (user) {
            user.isBlocked = !user.isBlocked;
            await user.save();
 
            // Clear stats cache
            clearStatsCache();
 
            res.json({ success: true, isBlocked: user.isBlocked });
        } else {
            res.status(404).json({ message: 'User not found' });
        }
    } catch (err) {
        res.status(500).json({ message: 'Error updating user' });
    }
};

const updateProfile = async (req, res) => {
    const { id } = req.session.userId ? { id: req.session.userId } : { id: null }; // Get ID from session, not params (security)
    const { username } = req.body;

    if (!id) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (!username || username.trim().length < 3) {
        return res.status(400).json({ success: false, message: 'Username must be at least 3 characters' });
    }

    try {
        const user = await User.findByPk(id);
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });

        // Check if username taken by others
        const existing = await User.findOne({ where: { username: username.trim() } });
        if (existing && existing.id !== user.id) {
            return res.status(400).json({ success: false, message: 'Username already taken' });
        }

        user.username = username.trim();
        await user.save();

        // Update session
        req.session.username = user.username;

        res.json({ success: true, message: 'Profile updated successfully', username: user.username });
    } catch (err) {
        console.error('Update Profile Error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

const getAdmins = async (req, res) => {
    try {
        const admins = await User.findAll({
            where: { role: 'admin' },
            attributes: ['id', 'username', 'email', 'createdAt']
        });
        res.json(admins);
    } catch (err) {
        console.error('Get Admins Error:', err);
        res.status(500).json({ message: 'Error fetching admins' });
    }
};

const deleteAdmin = async (req, res) => {
    const { id } = req.params;
    const currentUserId = req.session.userId;

    try {
        // Prevent self-deletion
        if (parseInt(id) === currentUserId) {
            return res.status(400).json({ success: false, message: 'Cannot delete your own account' });
        }

        const admin = await User.findByPk(id);

        if (!admin) {
            return res.status(404).json({ success: false, message: 'Admin not found' });
        }

        if (admin.role !== 'admin') {
            return res.status(400).json({ success: false, message: 'User is not an admin' });
        }

        // Force delete (Hard delete from DB)
        await admin.destroy({ force: true });

        res.json({ success: true, message: 'Admin permanently deleted' });
    } catch (err) {
        console.error('Delete Admin Error:', err);
        res.status(500).json({ success: false, message: 'Error deleting admin' });
    }
};

const deleteStudent = async (req, res) => {
    const { id } = req.params;
    try {
        const student = await User.findByPk(id);
        if (!student) {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }
        if (student.role !== 'student') {
            return res.status(400).json({ success: false, message: 'Cannot delete admin using this endpoint' });
        }
        // Force delete (Hard delete from DB)
        await student.destroy({ force: true });
 
        // Clear stats cache
        clearStatsCache();
 
        res.json({ success: true, message: 'Student and related data permanently deleted' });
    } catch (err) {
        console.error('Delete Student Error:', err);
        res.status(500).json({ success: false, message: 'Error deleting student' });
    }
};

module.exports = { getStudents, toggleBlock, updateProfile, getAdmins, deleteAdmin, deleteStudent };
