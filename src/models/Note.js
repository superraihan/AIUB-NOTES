const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Note = sequelize.define('Note', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    title: {
        type: DataTypes.STRING(200), // Added length constraint
        allowNull: false,
        validate: {
            notEmpty: true,
            len: [1, 200]
        }
    },
    filename: {
        type: DataTypes.STRING(255), // Added length constraint
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    original_name: {
        type: DataTypes.STRING(255), // Added length constraint
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    subject: {
        type: DataTypes.STRING(100), // Added length constraint
        defaultValue: 'General',
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    semester: {
        type: DataTypes.STRING(50), // Added length constraint
        defaultValue: 'General',
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    topic: {
        type: DataTypes.STRING(100), // Added length constraint
        defaultValue: 'General',
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    // Course this note belongs to (drives targeted notifications:
    // only students registered for this course are notified)
    courseId: {
        type: DataTypes.INTEGER,
        allowNull: true, // nullable for backward compatibility with old notes
        references: {
            model: 'sys_courses',
            key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
    },
    uploadedBy: {
        type: DataTypes.INTEGER,
        allowNull: true, // Optional - for backward compatibility
        references: {
            model: 'sys_users',
            key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL' // Keep note even if user deleted
    },
    fileSize: {
        type: DataTypes.INTEGER, // File size in bytes
        allowNull: true,
        validate: {
            min: 0
        }
    },
    mimeType: {
        type: DataTypes.STRING(100), // MIME type of file
        allowNull: true
    },
    fileUrl: {
        type: DataTypes.STRING(600), // Cloud delivery URL (Cloudinary) — null when stored on local disk
        allowNull: true
    }
}, {
    tableName: 'sys_notes',
    timestamps: true, // Enable createdAt and updatedAt

    // Database indexes for performance
    indexes: [
        {
            // Index on subject for filtering
            name: 'idx_subject',
            fields: ['subject']
        },
        {
            // Index on semester for filtering
            name: 'idx_semester',
            fields: ['semester']
        },
        {
            // Index on topic for filtering
            name: 'idx_topic',
            fields: ['topic']
        },
        {
            // Composite index for common subject+semester filters
            name: 'idx_subject_semester',
            fields: ['subject', 'semester']
        },
        {
            // Composite index for subject+semester+topic filters
            name: 'idx_subject_semester_topic',
            fields: ['subject', 'semester', 'topic']
        },
        {
            // Index on createdAt for sorting by upload date
            name: 'idx_created_at',
            fields: ['createdAt']
        },
        {
            // Index on uploadedBy for user's notes
            name: 'idx_uploaded_by',
            fields: ['uploadedBy']
        },
        {
            // Index on course for targeted notification fan-out
            name: 'idx_note_course',
            fields: ['courseId']
        }
    ],

    // Model hooks
    hooks: {
        beforeFind(options) {
            // Log queries in development
            if (process.env.NODE_ENV === 'development') {
                console.log('Note Query:', JSON.stringify(options, null, 2));
            }
        }
    }
});

module.exports = Note;
