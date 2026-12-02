const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Persisted notification: survives reloads/reconnects, so students
// also see notifications for notes uploaded while they were offline.
const Notification = sequelize.define('Notification', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: 'sys_users',
            key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
    },
    noteId: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    courseId: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    title: {
        type: DataTypes.STRING(200),
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    message: {
        type: DataTypes.STRING(500),
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    isRead: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        allowNull: false
    }
}, {
    tableName: 'sys_notifications',
    timestamps: true,

    indexes: [
        {
            // Common query: unread notifications of a user
            name: 'idx_notification_user_read',
            fields: ['userId', 'isRead']
        },
        {
            name: 'idx_notification_user',
            fields: ['userId']
        }
    ]
});

module.exports = Notification;
