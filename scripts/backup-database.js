const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const util = require('util');
require('dotenv').config();

const execPromise = util.promisify(exec);

// Configuration
const BACKUP_DIR = path.join(__dirname, '../backups');
const MAX_BACKUPS = 7; // Keep last 7 days

// Database credentials from environment
const DB_NAME = process.env.DB_NAME || 'online_notes_system';
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || 'admin123';
const DB_HOST = process.env.DB_HOST || 'localhost';

// Create timestamp for backup filename
const getTimestamp = () => {
    const now = new Date();
    return now.toISOString().replace(/[:.]/g, '-').split('T')[0] + '_' +
        now.toTimeString().split(' ')[0].replace(/:/g, '-');
};

// Ensure backup directory exists
const ensureBackupDir = () => {
    if (!fs.existsSync(BACKUP_DIR)) {
        fs.mkdirSync(BACKUP_DIR, { recursive: true });
        console.log('✅ Created backup directory:', BACKUP_DIR);
    }
};

// Delete old backups (keep only last MAX_BACKUPS)
const cleanOldBackups = () => {
    try {
        const files = fs.readdirSync(BACKUP_DIR)
            .filter(f => f.endsWith('.sql'))
            .map(f => ({
                name: f,
                time: fs.statSync(path.join(BACKUP_DIR, f)).mtime.getTime()
            }))
            .sort((a, b) => b.time - a.time);

        // Delete backups beyond MAX_BACKUPS
        if (files.length > MAX_BACKUPS) {
            files.slice(MAX_BACKUPS).forEach(file => {
                const filePath = path.join(BACKUP_DIR, file.name);
                fs.unlinkSync(filePath);
                console.log(`🗑️  Deleted old backup: ${file.name}`);
            });
        }
    } catch (err) {
        console.error('⚠️  Error cleaning old backups:', err.message);
    }
};

// Perform database backup using mysqldump
const backupDatabase = async () => {
    try {
        ensureBackupDir();

        const timestamp = getTimestamp();
        const backupFile = path.join(BACKUP_DIR, `${DB_NAME}_${timestamp}.sql`);

        console.log('🔄 Starting database backup...');
        console.log(`📦 Database: ${DB_NAME}`);
        console.log(`💾 Backup file: ${backupFile}`);

        // Construct mysqldump command
        // Note: Using password in command is not secure for production
        // For production, use mysql config file or prompt for password
        const command = `mysqldump -h ${DB_HOST} -u ${DB_USER} -p${DB_PASSWORD} ${DB_NAME} > "${backupFile}"`;

        await execPromise(command);

        // Verify backup file was created
        if (fs.existsSync(backupFile)) {
            const stats = fs.statSync(backupFile);
            const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
            console.log(`✅ Backup completed successfully!`);
            console.log(`📊 Backup size: ${fileSizeMB} MB`);
            console.log(`📁 Location: ${backupFile}`);

            // Clean old backups
            cleanOldBackups();

            return backupFile;
        } else {
            throw new Error('Backup file was not created');
        }
    } catch (err) {
        console.error('❌ Backup failed:', err.message);
        throw err;
    }
};

// Main execution
if (require.main === module) {
    backupDatabase()
        .then(() => {
            console.log('\n✅ Backup process completed successfully!');
            process.exit(0);
        })
        .catch(err => {
            console.error('\n❌ Backup process failed:', err.message);
            process.exit(1);
        });
}

module.exports = { backupDatabase };
