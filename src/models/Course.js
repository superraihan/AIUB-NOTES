const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Course = sequelize.define('Course', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    code: {
        type: DataTypes.STRING(20), // e.g. CSE0203
        allowNull: true,
        unique: true
    },
    name: {
        type: DataTypes.STRING(100), // e.g. Python Programming
        allowNull: false,
        unique: true,
        validate: {
            notEmpty: true,
            len: [2, 100]
        }
    },
    description: {
        type: DataTypes.STRING(255),
        allowNull: true
    }
}, {
    tableName: 'sys_courses',
    timestamps: true,

    indexes: [
        {
            name: 'idx_course_name',
            fields: ['name']
        },
        {
            name: 'idx_course_code',
            fields: ['code']
        }
    ]
});

module.exports = Course;
