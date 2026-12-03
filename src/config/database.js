const { Sequelize } = require('sequelize');
const path = require('path');
require('dotenv').config();

// Derive dialect: explicit DB_DIALECT wins, else infer from DATABASE_URL protocol
// SECURITY: only accept real DB connection URLs — some hosts export unrelated
// DATABASE_URL vars (e.g. "file:...") that must not hijack the app config.
const APP_URL_PATTERN = /^(postgres(ql)?|mysql2?|sqlite):\/\//;
const DB_URL = APP_URL_PATTERN.test(process.env.DATABASE_URL || '')
    ? process.env.DATABASE_URL
    : '';

function dialectFromUrl(url) {
    if (!url) return null;
    if (url.startsWith('postgres')) return 'postgres';
    if (url.startsWith('mysql')) return 'mysql';
    if (url.startsWith('sqlite')) return 'sqlite';
    return null;
}

const DIALECT = process.env.DB_DIALECT
    || dialectFromUrl(DB_URL)
    || 'mysql';
const IS_SQLITE = DIALECT === 'sqlite';
const IS_URL_MODE = Boolean(DB_URL);

// Shared Sequelize options
const baseOptions = {
    dialect: DIALECT,
    logging: process.env.NODE_ENV === 'development' ? console.log : false,

    // Optimized connection pool for better concurrency
    pool: {
        max: parseInt(process.env.DB_POOL_MAX) || (IS_URL_MODE ? 5 : 20),
        // Keep one warm connection: every new TLS+auth handshake to a
        // remote Postgres (Neon/Render/Supabase) costs 0.3-3 s, so
        // churning connections per query makes the whole app crawl.
        min: parseInt(process.env.DB_POOL_MIN) || (IS_URL_MODE ? 1 : 2),
        acquire: 30000,
        idle: 30000,
        evict: parseInt(process.env.DB_POOL_EVICT) || 30000
    },

    define: {
        charset: 'utf8mb4',
        collate: 'utf8mb4_unicode_ci',
        timestamps: true
    },

    retry: {
        max: 3,
        match: [
            /ETIMEDOUT/,
            /EHOSTUNREACH/,
            /ECONNRESET/,
            /ECONNREFUSED/,
            /ESOCKETTIMEDOUT/,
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

    benchmark: process.env.NODE_ENV === 'development'
};

// Single-URL mode: Neon, Supabase, Render Postgres, Heroku, Railway, etc.
const sequelize = IS_URL_MODE
    ? new Sequelize(DB_URL, {
        ...baseOptions,
        dialectOptions: (DIALECT !== 'sqlite' && process.env.DB_SSL !== 'false')
            ? {
                ssl: {
                    require: true,
                    rejectUnauthorized: process.env.DB_SSL_STRICT === 'true'
                }
            }
            : {}
    })
    : new Sequelize(
        process.env.DB_NAME || 'online_notes_system',
        process.env.DB_USER || 'root',
        process.env.DB_PASSWORD || 'admin123',
        {
            ...baseOptions,
            host: process.env.DB_HOST || 'localhost',
            port: parseInt(process.env.DB_PORT) || 3306,
            // SQLite: file location for persistence (falls back to temp file)
            storage: IS_SQLITE
                ? (process.env.DB_STORAGE || path.join(__dirname, '../../data/aiub-notes.db'))
                : undefined,
            dialectOptions: IS_SQLITE ? {} : {
                ssl: (process.env.DB_SSL === 'true' || process.env.NODE_ENV === 'production')
                    ? {
                        minVersion: 'TLSv1.2',
                        rejectUnauthorized: true
                    }
                    : false,
                connectTimeout: 90000,
                timezone: '+06:00' // Bangladesh timezone
            }
        }
    );

module.exports = sequelize;
