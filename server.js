// Load environment variables first
require('dotenv').config();

const express = require('express');
const session = require('express-session');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const compression = require('compression');
const apiRoutes = require('./src/routes/api');
const sequelize = require('./src/config/database');
const models = require('./src/models');
const { Sequelize } = require('sequelize');
const logger = require('./src/config/logger');
const { isEmailConfigured } = require('./src/services/emailService');

const app = express();
// Render (and other hosts) terminate TLS at their edge and forward the
// request over plain HTTP. Trust the proxy's X-Forwarded-Proto so
// req.secure is true — otherwise express-session refuses to set the
// Secure session cookie and LOGIN BREAKS in production.
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server);

// Enable Gzip Compression for all responses
app.use(compression());

const PORT = process.env.PORT || 3005;

// Security Middleware
app.use(helmet({
    contentSecurityPolicy: false // Disable to allow inline scripts (adjust for production)
}));

// Rate limiting for API routes
const apiLimiter = rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100, // limit each IP
    message: 'Too many requests from this IP, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
});

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Attach IO to request for Controllers
app.use((req, res, next) => {
    req.io = io;
    next();
});

// Request logging with Winston
app.use((req, res, next) => {
    // Log the public hostname once per unique host so the live preview URL
    // can be recovered from logs after the user opens the preview panel.
    const host = req.headers.host || 'unknown';
    if (host !== 'localhost:3000' && host !== 'localhost:81' && host !== '::1' && !req._hostLogged) {
        console.log(`>>> PUBLIC HOST SEEN: ${host} (${req.method} ${req.path}) <<<`);
        req._hostLogged = true;
    }
    logger.info(`${req.method} ${req.path}`, { ip: req.ip });
    next();
});

// CORS Middleware (Allow requests from Live Server/Frontend)
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*'); // Allow any origin for development
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');

    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

// Session Setup with secure configuration
// Defined once and reused by BOTH Express and Socket.io so that the
// websocket handshake can authenticate the user via the session cookie.
const sessionMiddleware = session({
    secret: process.env.SESSION_SECRET || 'fallback-secret-key-change-in-production',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production', // Use secure cookies in production
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    },
    name: 'sessionId' // Don't use default 'connect.sid'
});
app.use(sessionMiddleware);

// Socket.io authentication: run the session middleware on the handshake
// request, then join each logged-in user to their own private room
// (`user_<id>`). Server events emitted to that room reach exactly one user.
io.use((socket, next) => {
    sessionMiddleware(socket.request, socket.request.res || {}, next);
});

io.on('connection', (socket) => {
    const userId = socket.request.session ? socket.request.session.userId : null;
    if (userId) {
        socket.join(`user_${userId}`);
        console.log(`Socket connected: user_${userId} (${socket.id})`);
    } else {
        console.log(`Guest socket connected (${socket.id})`);
    }
});

// API Routes with rate limiting
app.use('/api', apiLimiter, apiRoutes);

// Static Files with caching
const cacheTime = 86400000 * 7; // 7 days
app.use(express.static(path.join(__dirname, 'public'), { maxAge: cacheTime }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { maxAge: 0 })); // Don't cache uploads

// API Routes
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });
});

// Protected Routes (Page Guards)
const sendProtectedFile = (res, filePath) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.sendFile(filePath);
};

app.get('/admin', (req, res) => {
    if (req.session.role === 'admin') {
        sendProtectedFile(res, path.join(__dirname, 'protected', 'admin.html'));
    } else {
        res.redirect('/');
    }
});

app.get('/student', (req, res) => {
    if (req.session.role === 'student' || req.session.role === 'admin') {
        sendProtectedFile(res, path.join(__dirname, 'protected', 'student.html'));
    } else {
        res.redirect('/');
    }
});

// Redirect old .html requests to root to bust cache
app.get(['/admin.html', '/student.html'], (req, res) => {
    res.redirect('/');
});

// Global Error Handler
app.use((err, req, res, next) => {
    logger.error('Unhandled Error:', { error: err.message, stack: err.stack });

    // Don't expose error details in production
    const errorMessage = process.env.NODE_ENV === 'production'
        ? 'Internal Server Error'
        : err.message;

    res.status(err.status || 500).json({
        success: false,
        message: errorMessage
    });
});

// Initialize Database and Start Server
async function startServer() {
    try {
        console.log('🚀 Starting server initialization...');
        console.log(`📡 Database Host: ${process.env.DB_HOST || 'localhost'}`);
        console.log(`🛢️  Database Name: ${process.env.DB_NAME || 'online_notes_system'}`);
        console.log(`🔌 Database Port: ${process.env.DB_PORT || '3306'}`);

        // Test database connection
        await sequelize.authenticate();
        console.log('✅ Database connection established successfully.');

        // Sync all models with database (creates tables if they don't exist)
        await sequelize.sync({ alter: false });
        console.log('✅ Database tables synchronized.');

        // ---- Lightweight idempotent migrations (safe on sqlite/mysql/postgres) ----
        const queryInterface = sequelize.getQueryInterface();
        const noteCols = await queryInterface.describeTable('sys_notes');
        if (!noteCols.fileUrl) {
            await queryInterface.addColumn('sys_notes', 'fileUrl', {
                type: Sequelize.STRING(600),
                allowNull: true
            });
            console.log('✅ Migration: added sys_notes.fileUrl (cloud storage URL)');
        }

        // ---- First-boot seed: on a fresh database (e.g. the very first
        // deploy to Render/Neon) create the default accounts and demo
        // courses so the app is usable immediately. Every later boot
        // (restarts, redeploys) skips this because users already exist.
        const userCount = await models.User.count();
        if (userCount === 0) {
            const bcrypt = require('bcryptjs');
            const { User, Course } = models;
            await User.create({
                username: 'admin',
                email: 'admin@aiub.edu',
                university: 'AIUB',
                password: await bcrypt.hash('admin123', 10),
                role: 'admin',
                isVerified: true,
                isBlocked: false,
            });
            await User.create({
                username: 'student',
                email: 'student@aiub.edu',
                university: 'AIUB',
                password: await bcrypt.hash('student123', 10),
                role: 'student',
                isVerified: true,
                isBlocked: false,
            });
            const courses = [
                { code: 'CSE1203', name: 'Data Structures' },
                { code: 'CSE2201', name: 'Object Oriented Programming' },
                { code: 'MAT1101', name: 'Differential Calculus' },
            ];
            for (const c of courses) {
                await Course.findOrCreate({ where: { code: c.code }, defaults: c });
            }
            console.log('🌱 First-boot seed: default accounts + demo courses created');
            console.log('   -> admin/admin123, student/student123 — CHANGE THE ADMIN PASSWORD after first login!');
        }

        // Start the server (Using server.listen instead of app.listen)
        server.listen(PORT, () => {
            console.log(`✅ Server running at http://localhost:${PORT}`);
            console.log(`👤 Admin: admin / admin123`);
            console.log(`🎓 Student: student / student123`);
            if (isEmailConfigured()) {
                console.log(`📧 EMAIL DELIVERY: ENABLED via ${process.env.EMAIL_USER} (codes go to real mailboxes)`);
            } else {
                console.log(`📧 EMAIL DELIVERY: DISABLED - no SMTP credentials in .env`);
                console.log(`   -> Verification codes will be SHOWN ON SCREEN instead of emailed (dev fallback).`);
                console.log(`   -> To send codes to real mailboxes: see EMAIL_SETUP.md, then restart the server.`);
            }
            console.log(`📡 Socket.io initialized for real-time updates`);
        });
    } catch (error) {
        console.error('❌ Unable to start server:', error);
        process.exit(1);
    }
}

startServer();
