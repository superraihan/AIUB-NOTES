// Import all models to ensure they are registered with Sequelize
const User = require('./User');
const Note = require('./Note');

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

// Export all models
module.exports = {
    User,
    Note
};
