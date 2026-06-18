const cors = require('cors');
const express = require('express');

/**
 * CORS Configuration
 */
const corsConfig = {
    corsOptions: {
        origin: [
            'http://localhost:5173',
            'http://localhost:5000',
            'http://127.0.0.1:5173',
            'http://127.0.0.1:5000',
            'http://192.168.1.11:5173',
            'http://192.168.1.11:5000',
	    'http://192.168.1.11',
	    'http://atomberg.app.local',
	    'http://bajaj.app.local'
        ],
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization']
    }
};

/**
 * Apply all middleware
 */
function applyMiddleware(app) {
    // CORS
    app.use(cors(corsConfig.corsOptions));
    
    // Body parsers
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    
    // Request logging middleware
    app.use(requestLogger);
}

/**
 * Request logging middleware
 */
function requestLogger(req, res, next) {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ${req.method} ${req.path}`);
    next();
}

/**
 * 404 Not Found handler
 */
function notFoundHandler(req, res) {
    res.status(404).json({
        success: false,
        error: 'Endpoint not found',
        message: `Cannot ${req.method} ${req.url}`
    });
}

/**
 * Global error handler
 */
function globalErrorHandler(err, req, res, next) {
    console.error('❌ Global Error Handler:', err);
    res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: err.message
    });
}

module.exports = {
    corsConfig,
    applyMiddleware,
    requestLogger,
    notFoundHandler,
    globalErrorHandler
};
