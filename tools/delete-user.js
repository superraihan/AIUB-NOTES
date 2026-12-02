require('dotenv').config();
const User = require('../src/models/User');
const sequelize = require('../src/config/database');

const emailToDelete = process.argv[2];

if (!emailToDelete) {
    console.error('Please provide an email to delete.');
    process.exit(1);
}

async function deleteUser() {
    try {
        await sequelize.authenticate();
        console.log('🔌 Connected to DB.');

        const user = await User.findOne({
            where: { email: emailToDelete },
            paranoid: false // Find even if soft deleted
        });

        if (!user) {
            console.log(`❌ User with email ${emailToDelete} not found.`);
        } else {
            // Hard delete to free up the unique index
            await user.destroy({ force: true });
            console.log(`✅ User ${emailToDelete} (ID: ${user.id}) has been PERMANENTLY deleted.`);
        }

    } catch (err) {
        console.error('Error:', err);
    } finally {
        await sequelize.close();
    }
}

deleteUser();
