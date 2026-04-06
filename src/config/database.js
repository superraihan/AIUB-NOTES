const { Sequelize } = require('sequelize');
require('dotenv').config();

// Use environment variables for database configuration
const sequelize = new Sequelize(
    process.env.DB_NAME || 'online_notes_system',
    process.env.DB_USER || 'root',
    process.env.DB_PASSWORD || 'admin123',
    {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT) || 3306,
        dialect: process.env.DB_DIALECT || 'mysql',
        logging: process.env.NODE_ENV === 'development' ? console.log : false,

        // Optimized connection pool for better concurrency
        pool: {
            max: parseInt(process.env.DB_POOL_MAX) || 20, // Increased from 5 to 20
            min: parseInt(process.env.DB_POOL_MIN) || 2,  // Keep 2 connections alive
            acquire: 30000, // 30 seconds - time to acquire connection
            idle: 10000,    // 10 seconds - time before releasing idle connection
            evict: 1000     // Check for idle connections every second
        },

        // Additional optimizations
        define: {
            charset: 'utf8mb4',
            collate: 'utf8mb4_unicode_ci',
            timestamps: true // Enable timestamps by default
        },

        // Connection retry logic
        retry: {
            max: 3, // Retry failed connections up to 3 times
            match: [
                /ETIMEDOUT/,
                /EHOSTUNREACH/,
                /ECONNRESET/,
                /ECONNREFUSED/,
                /ETIMEDOUT/,
                /ESOCKETTIMEDOUT/,
                /EHOSTUNREACH/,
                /EPIPE/,
                /EAI_AGAIN/,
                /SequelizeConnectionError/,
                /SequelizeConnectionRefusedError/,
                /SequelizeHostNotFoundError/,
                /SequelizeHostNotReachableError/,
                /SequelizeInvalidConnectionError/,
                /SequelizeConnectionTimedOutError/
            ]
        },

        // Query optimization
        benchmark: process.env.NODE_ENV === 'development', // Log query execution time
        dialectOptions: {
            ssl: (process.env.DB_SSL === 'true' || process.env.NODE_ENV === 'production')
                ? {
                    minVersion: 'TLSv1.2',
                    rejectUnauthorized: true
                }
                : false,
            connectTimeout: 90000, // 90 seconds connection timeout
            timezone: '+06:00' // Bangladesh timezone
        }
    }
);

module.exports = sequelize;
