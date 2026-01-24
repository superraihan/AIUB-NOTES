#!/usr/bin/env node
/**
 * Restore Notes from Uploads Folder
 * This script recreates database records for existing uploaded files
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { sequelize } = require('./src/models');
const Note = require('./src/models/Note');
const User = require('./src/models/User');

async function restoreNotes() {
    try {
        console.log('\n🔄 Restoring notes from uploads folder...\n');

        // Get admin user
        const admin = await User.findOne({ where: { role: 'admin' } });
        if (!admin) {
            console.error('❌ No admin user found. Please create an admin first.');
            process.exit(1);
        }

        console.log(`✅ Found admin: ${admin.username}\n`);

        // Get all files from uploads folder
        const uploadsDir = path.join(__dirname, 'uploads');
        const files = fs.readdirSync(uploadsDir);

        console.log(`📁 Found ${files.length} files in uploads folder\n`);

        let restored = 0;
        for (const file of files) {
            const filePath = path.join(uploadsDir, file);
            const stats = fs.statSync(filePath);

            // Get file extension
            const ext = path.extname(file).toLowerCase();
            let mimeType = 'application/octet-stream';

            if (ext === '.pdf') {
                mimeType = 'application/pdf';
            } else if (ext === '.docx') {
                mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
            } else if (ext === '.doc') {
                mimeType = 'application/msword';
            }

            // Create a generic title from filename
            const originalName = `Document_${restored + 1}${ext}`;
            const title = `Restored Note ${restored + 1}`;

            try {
                await Note.create({
                    title: title,
                    filename: file,
                    original_name: originalName,
                    subject: 'General',
                    semester: 'General',
                    topic: 'General',
                    uploadedBy: admin.id,
                    fileSize: stats.size,
                    mimeType: mimeType
                });

                console.log(`✅ Restored: ${title} (${file})`);
                restored++;
            } catch (error) {
                console.error(`❌ Failed to restore ${file}:`, error.message);
            }
        }

        console.log(`\n🎉 Successfully restored ${restored} notes!\n`);
        console.log('📝 Next steps:');
        console.log('   1. Refresh your dashboard');
        console.log('   2. Edit each note to add proper titles, subjects, semesters, and topics');
        console.log('   3. All files are accessible and downloadable\n');

        process.exit(0);
    } catch (error) {
        console.error('❌ Error restoring notes:', error.message);
        process.exit(1);
    }
}

restoreNotes();
