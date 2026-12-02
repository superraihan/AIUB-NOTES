/**
 * One-off migration: adds the course system columns/tables for
 * targeted notifications, and links existing notes to courses by
 * matching their `subject` with a course `name`.
 *
 * Works on the SQLite sandbox DB and on MySQL.
 * Usage: node scripts/migrate-courses.js
 */
require('dotenv').config();
const sequelize = require('../src/config/database');

(async () => {
    try {
        await sequelize.authenticate();
        console.log('Connected. Dialect:', sequelize.getDialect());

        // 1) Create any missing tables (sys_courses, sys_enrollments, sys_notifications)
        await sequelize.sync();
        console.log('Tables synchronized (new tables created if missing).');

        // 2) Add sys_notes.courseId column if it does not exist yet
        const dialect = sequelize.getDialect();
        let hasCourseId = false;

        if (dialect === 'sqlite') {
            const [cols] = await sequelize.query('PRAGMA table_info(sys_notes)');
            hasCourseId = cols.some(c => c.name === 'courseId');
        } else {
            const [cols] = await sequelize.query(
                "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'sys_notes' AND COLUMN_NAME = 'courseId'"
            );
            hasCourseId = cols.length > 0;
        }

        if (!hasCourseId) {
            if (dialect === 'sqlite') {
                await sequelize.query(
                    'ALTER TABLE sys_notes ADD COLUMN courseId INTEGER REFERENCES sys_courses(id)'
                );
            } else {
                await sequelize.query('ALTER TABLE sys_notes ADD COLUMN courseId INTEGER NULL');
            }
            console.log('Added column sys_notes.courseId.');
        } else {
            console.log('Column sys_notes.courseId already exists.');
        }

        // 3) Link existing notes to matching courses by subject name
        await sequelize.query(
            'UPDATE sys_notes SET courseId = (SELECT id FROM sys_courses WHERE name = sys_notes.subject) WHERE courseId IS NULL'
        );
        console.log('Existing notes linked to courses by subject.');

        process.exit(0);
    } catch (err) {
        console.error('Migration failed:', err);
        process.exit(1);
    }
})();
