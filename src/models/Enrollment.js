const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Junction table: a student can register for MULTIPLE courses,
// and a course can have MANY registered students.
const Enrollment = sequelize.define('Enrollment', {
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
    courseId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: 'sys_courses',
            key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
    }
}, {
    tableName: 'sys_enrollments',
    timestamps: true,

    indexes: [
        {
            // A user can register for the same course only once
            name: 'idx_enrollment_user_course',
            unique: true,
            fields: ['userId', 'courseId']
        },
        {
            // Fast lookup of "all students registered for course X"
            name: 'idx_enrollment_course',
            fields: ['courseId']
        }
    ]
});

module.exports = Enrollment;
