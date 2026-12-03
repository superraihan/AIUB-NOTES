const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const User = sequelize.define('User', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    username: {
        type: DataTypes.STRING(50), // Added length constraint
        allowNull: false,
        unique: true,
        validate: {
            len: [3, 50], // Username must be 3-50 characters
            notEmpty: true
        }
    },
    password: {
        type: DataTypes.STRING(255),
        allowNull: true, // Nullable initially for registration
    },
    email: {
        type: DataTypes.STRING(100),
        allowNull: true,
        unique: true,
        validate: {
            isEmail: true
        }
    },
    university: {
        type: DataTypes.STRING(100),
        allowNull: true
    },
    verificationCode: {
        type: DataTypes.STRING(10),
        allowNull: true
    },
    isVerified: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    resetPasswordToken: {
        type: DataTypes.STRING,
        allowNull: true
    },
    resetPasswordExpires: {
        type: DataTypes.DATE,
        allowNull: true
    },
    role: {
        type: DataTypes.ENUM('admin', 'student'),
        defaultValue: 'student',
        allowNull: false
    },
    isBlocked: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        allowNull: false
    }
}, {
    tableName: 'sys_users',
    timestamps: true, // Enables createdAt and updatedAt
    paranoid: true,   // Enables soft deletes (adds deletedAt)

    // Database indexes for performance
    indexes: [

        {
            // Composite index for filtering users by role and blocked status
            name: 'idx_role_blocked',
            fields: ['role', 'isBlocked']
        },
        {
            // Index on role alone for admin/student queries
            name: 'idx_role',
            fields: ['role']
        }
    ],

    // Model hooks
    hooks: {
        beforeFind(options) {
            // Log queries in development (safe stringify — options contain circular refs)
            if (process.env.NODE_ENV === 'development') {
                try {
                    console.log('User Query:', JSON.stringify({
                        where: options.where || null,
                        attributes: options.attributes || null,
                        limit: options.limit || null
                    }));
                } catch (e) { /* never break queries on logging */ }
            }
        }
    }
});

module.exports = User;
