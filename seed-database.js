/**
 * Seed script — creates default admin & student accounts.
 * Usage: node seed-database.js
 */
require('dotenv').config();
const sequelize = require('./src/config/database');
const { User, Course } = require('./src/models');
const bcrypt = require('bcryptjs');

async function seed() {
    try {
        await sequelize.authenticate();
        console.log('Database connected.');

        await sequelize.sync();
        console.log('Tables synchronized.');

        const [admin, adminCreated] = await User.findOrCreate({
            where: { username: 'admin' },
            defaults: {
                username: 'admin',
                email: 'admin@aiub.edu',
                university: 'AIUB',
                password: await bcrypt.hash('admin123', 10),
                role: 'admin',
                isVerified: true,
                isBlocked: false,
            },
        });
        console.log(adminCreated ? 'Admin created (admin / admin123)' : 'Admin already exists.');

        const [student, studentCreated] = await User.findOrCreate({
            where: { username: 'student' },
            defaults: {
                username: 'student',
                email: 'student@aiub.edu',
                university: 'AIUB',
                password: await bcrypt.hash('student123', 10),
                role: 'student',
                isVerified: true,
                isBlocked: false,
            },
        });
        console.log(studentCreated ? 'Student created (student / student123)' : 'Student already exists.');

        const courses = [
            { code: 'CSE1203', name: 'Data Structures' },
            { code: 'CSE2201', name: 'Object Oriented Programming' },
            { code: 'MAT1101', name: 'Differential Calculus' },
        ];
        for (const c of courses) {
            await Course.findOrCreate({ where: { code: c.code }, defaults: c });
        }
        console.log('Courses ensured.');
        console.log('Seed complete.');
        process.exit(0);
    } catch (err) {
        console.error('Seed failed:', err.message);
        process.exit(1);
    }
}

seed();
