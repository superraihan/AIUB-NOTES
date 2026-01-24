const sequelize = require('../config/database');
const { User, Note } = require('../models');

/**
 * Database Health Check Controller
 * Provides endpoints to monitor database status and performance
 */

const getHealthStatus = async (req, res) => {
    try {
        const startTime = Date.now();

        // Test database connection
        await sequelize.authenticate();
        const connectionTime = Date.now() - startTime;

        // Get connection pool stats safely
        const pool = sequelize.connectionManager.pool;
        const poolStats = pool ? {
            max: pool.max || pool.options?.max || 0,
            min: pool.min || pool.options?.min || 0,
            size: pool.size || 0,
            available: pool.available || 0,
            using: pool.using || 0,
            waiting: pool.waiting || 0
        } : { status: 'unavailable' };

        // Get database size (safely)
        let dbSize = 0;
        try {
            const [results] = await sequelize.query(`
                SELECT 
                    table_schema AS 'database',
                    ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS 'size_mb'
                FROM information_schema.tables 
                WHERE table_schema = '${process.env.DB_NAME || 'online_notes_system'}'
                GROUP BY table_schema
            `);
            dbSize = results && results[0] ? results[0].size_mb : 0;
        } catch (e) {
            console.error('Health Check - DB Size Error:', e.message);
        }

        // Get table counts (safely)
        let userCount = 0, noteCount = 0;
        try {
            userCount = await User.count();
            noteCount = await Note.count();
        } catch (e) {
            console.error('Health Check - Count Error:', e.message);
        }

        // Get table sizes (safely)
        let tableSizes = [];
        try {
            const [sizes] = await sequelize.query(`
                SELECT 
                    table_name AS 'table',
                    ROUND(((data_length + index_length) / 1024 / 1024), 2) AS 'size_mb',
                    table_rows AS 'rows'
                FROM information_schema.tables
                WHERE table_schema = '${process.env.DB_NAME || 'online_notes_system'}'
                ORDER BY (data_length + index_length) DESC
            `);
            tableSizes = sizes || [];
        } catch (e) { console.error('Health Check - Table Size Error:', e.message); }

        // Check indexes (safely)
        let indexes = [];
        try {
            const [idx] = await sequelize.query(`
                SELECT 
                    TABLE_NAME,
                    INDEX_NAME,
                    COLUMN_NAME
                FROM information_schema.STATISTICS
                WHERE TABLE_SCHEMA = '${process.env.DB_NAME || 'online_notes_system'}'
                AND INDEX_NAME != 'PRIMARY'
                ORDER BY TABLE_NAME, INDEX_NAME
            `);
            indexes = idx || [];
        } catch (e) { console.error('Health Check - Index Error:', e.message); }

        // Response
        res.json({
            status: 'healthy',
            timestamp: new Date().toISOString(),
            database: {
                name: process.env.DB_NAME || 'online_notes_system',
                host: process.env.DB_HOST || 'localhost',
                dialect: process.env.DB_DIALECT || 'mysql',
                size: dbSize,
                connectionTime: `${connectionTime}ms`
            },
            connectionPool: poolStats,
            tables: {
                users: userCount,
                notes: noteCount
            },
            tableSizes: tableSizes,
            indexes: {
                count: indexes.length,
                details: indexes
            },
            performance: {
                connectionLatency: connectionTime < 100 ? 'good' : connectionTime < 500 ? 'fair' : 'poor',
                poolUtilization: poolStats.max > 0 ? `${Math.round((poolStats.using / poolStats.max) * 100)}%` : '0%'
            }
        });
    } catch (err) {
        console.error('Health Check Error:', err);
        res.status(500).json({
            status: 'unhealthy',
            error: err.message,
            timestamp: new Date().toISOString()
        });
    }
};

// Simple ping endpoint
const ping = async (req, res) => {
    try {
        await sequelize.authenticate();
        res.json({
            status: 'ok',
            database: 'connected',
            timestamp: new Date().toISOString()
        });
    } catch (err) {
        res.status(500).json({
            status: 'error',
            database: 'disconnected',
            error: err.message,
            timestamp: new Date().toISOString()
        });
    }
};

module.exports = {
    getHealthStatus,
    ping
};
