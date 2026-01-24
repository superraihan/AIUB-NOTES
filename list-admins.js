require('dotenv').config();
const { Sequelize, DataTypes } = require('sequelize');

const sequelize = new Sequelize(process.env.DB_NAME, process.env.DB_USER, process.env.DB_PASSWORD, {
    host: process.env.DB_HOST,
    dialect: process.env.DB_DIALECT,
    logging: false
});

const User = sequelize.define('User', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    username: { type: DataTypes.STRING, allowNull: false, unique: true },
    password: { type: DataTypes.STRING, allowNull: false },
    role: { type: DataTypes.ENUM('admin', 'student'), allowNull: false },
}, { tableName: 'sys_users' });

async function listAdmins() {
    try {
        await sequelize.authenticate();
        const admins = await User.findAll({ where: { role: 'admin' } });
        console.log('--- Admin Users ---');
        admins.forEach(u => console.log(`- Username: ${u.username}`));
        console.log('-------------------');
    } catch (err) {
        console.error('Error:', err);
    } finally {
        await sequelize.close();
    }
}

listAdmins();
