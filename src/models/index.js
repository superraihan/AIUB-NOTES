// Import all models to ensure they are registered with Sequelize
const User = require('./User');
const Note = require('./Note');
const Course = require('./Course');
const Enrollment = require('./Enrollment');
const Notification = require('./Notification');

// Define model relationships

// A User can upload many Notes
User.hasMany(Note, {
    foreignKey: 'uploadedBy',
    as: 'notes',
    onDelete: 'SET NULL', // Keep notes even if user is deleted
    onUpdate: 'CASCADE'
});

// A Note belongs to a User (the uploader)
Note.belongsTo(User, {
    foreignKey: 'uploadedBy',
    as: 'uploader',
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE'
});

// --- Courses & Registration (Enrollments) ---

// A Note belongs to a Course (course drives targeted notifications)
Course.hasMany(Note, {
    foreignKey: 'courseId',
    as: 'notes',
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE'
});
Note.belongsTo(Course, {
    foreignKey: 'courseId',
    as: 'course',
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE'
});

// A student can register for MULTIPLE courses
User.hasMany(Enrollment, {
    foreignKey: 'userId',
    as: 'enrollments',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
});
Enrollment.belongsTo(User, {
    foreignKey: 'userId',
    as: 'student',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
});

// A course can have MANY registered students
Course.hasMany(Enrollment, {
    foreignKey: 'courseId',
    as: 'enrollments',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
});
Enrollment.belongsTo(Course, {
    foreignKey: 'courseId',
    as: 'course',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
});

// --- Notifications (one row per registered student per new note) ---

User.hasMany(Notification, {
    foreignKey: 'userId',
    as: 'notifications',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
});
Notification.belongsTo(User, {
    foreignKey: 'userId',
    as: 'recipient',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
});

// Export all models
module.exports = {
    User,
    Note,
    Course,
    Enrollment,
    Notification
};
