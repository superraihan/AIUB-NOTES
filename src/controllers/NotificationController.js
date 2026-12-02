const Notification = require('../models/Notification');

// GET /api/notifications
// Returns the current user's notifications (latest 50) plus the
// unread count for the badge. Each user only ever sees their own rows.
const getNotifications = async (req, res) => {
    try {
        const userId = req.session.userId;

        const notifications = await Notification.findAll({
            where: { userId },
            order: [['createdAt', 'DESC']],
            limit: 50
        });

        const unread = await Notification.count({
            where: { userId, isRead: false }
        });

        res.json({ success: true, unread, notifications });
    } catch (err) {
        console.error('Get Notifications Error:', err);
        res.status(500).json({ success: false, message: 'Error fetching notifications', error: err.message });
    }
};

// POST /api/notifications/:id/read
// Marks a single notification as read (ownership enforced).
const markRead = async (req, res) => {
    try {
        const notification = await Notification.findOne({
            where: { id: req.params.id, userId: req.session.userId }
        });

        if (!notification) {
            return res.status(404).json({ success: false, message: 'Notification not found' });
        }

        if (!notification.isRead) {
            await notification.update({ isRead: true });
        }

        res.json({ success: true });
    } catch (err) {
        console.error('Mark Notification Read Error:', err);
        res.status(500).json({ success: false, message: 'Error updating notification', error: err.message });
    }
};

// POST /api/notifications/read-all
// Marks all of the current user's notifications as read.
const markAllRead = async (req, res) => {
    try {
        await Notification.update(
            { isRead: true },
            { where: { userId: req.session.userId, isRead: false } }
        );
        res.json({ success: true });
    } catch (err) {
        console.error('Mark All Notifications Read Error:', err);
        res.status(500).json({ success: false, message: 'Error updating notifications', error: err.message });
    }
};

module.exports = { getNotifications, markRead, markAllRead };
