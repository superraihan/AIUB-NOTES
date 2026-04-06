// Load environment variables first
require('dotenv').config();

const express = require('express');
const session = require('express-session');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { Server } = require('socket.io');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const compression = require('compression');
const apiRoutes = require('./src/routes/api');
const sequelize = require('./src/config/database');
const models = require('./src/models');
const logger = require('./src/config/logger');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Enable Gzip Compression for all responses
app.use(compression());

const PORT = process.env.PORT || 3005;

// Security Middleware Optimized for Document Previews
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" }, // Allow iframe to load our files
    frameguard: false // Allow iframes for PDF preview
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
app.use(session({
    secret: process.env.SESSION_SECRET || 'fallback-secret-key-change-in-production',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production', // Use secure cookies in production
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    },
    name: 'sessionId' // Don't use default 'connect.sid'
}));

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

// JSON 404 for missing uploads
app.use('/uploads', (req, res) => {
    res.status(404).json({
        success: false,
        message: 'File not found or has expired from the server.'
    });
});

// Initialize Database and Start Server
async function startServer() {
    try {
        // Ensure uploads directory exists
        const uploadsDir = path.join(__dirname, 'uploads');
        if (!fs.existsSync(uploadsDir)) {
            fs.mkdirSync(uploadsDir, { recursive: true });
            console.log('📁 Created uploads directory.');
        }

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

        // Start the server (Using server.listen instead of app.listen)
        server.listen(PORT, () => {
            console.log(`✅ Server running at http://localhost:${PORT}`);
            console.log(`👤 Admin: admin / admin123`);
            console.log(`🎓 Student: student / student123`);
            console.log(`📡 Socket.io initialized for real-time updates`);
        });
    } catch (error) {
        console.error('❌ Unable to start server:', error);
        process.exit(1);
    }
}

startServer();
