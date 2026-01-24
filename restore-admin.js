#!/usr/bin/env node
/**
 * Restore Default Admin Account
 * Run this script to recreate the default admin user after database reset
 */

require('dotenv').config();
const bcrypt = require('bcrypt');
const { sequelize } = require('./src/models');
const User = require('./src/models/User');

async function restoreAdmin() {
    try {
        console.log('\n🔄 Restoring default admin account...\n');

        // Create default admin
        const hashedPassword = await bcrypt.hash('admin123', 10);

        const admin = await User.create({
            username: 'admin',
            password: hashedPassword,
            email: 'admin@aiub.edu',
            role: 'admin',
            isVerified: true,
            isBlocked: false,
            university: 'AIUB'
        });

        console.log('✅ Admin account created successfully!');
        console.log('   Username: admin');
        console.log('   Password: admin123');
        console.log('   Email: admin@aiub.edu\n');

        // Create your personal admin account
        const yourHashedPassword = await bcrypt.hash('admin123', 10);

        const yourAdmin = await User.create({
            username: 'Raihan Nibr',
            password: yourHashedPassword,
            email: '22-49956-3@student.aiub.edu',
            role: 'admin',
            isVerified: true,
            isBlocked: false,
            university: 'AIUB'
        });

        console.log('✅ Your admin account created successfully!');
        console.log('   Username: Raihan Nibr');
        console.log('   Password: admin123');
        console.log('   Email: 22-49956-3@student.aiub.edu\n');

        console.log('🎉 Admin accounts restored!\n');
        console.log('📝 Next steps:');
        console.log('   1. Log in with username: admin (or "Raihan Nibr")');
        console.log('   2. Go to "Browse Notes" and re-upload your files');
        console.log('   3. Your uploaded files are still in the uploads folder\n');

        process.exit(0);
    } catch (error) {
        console.error('❌ Error restoring admin:', error.message);
        process.exit(1);
    }
}

restoreAdmin();
