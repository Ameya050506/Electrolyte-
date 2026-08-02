// Load environment variables
require('dotenv').config();

// ==================== IMPORTS ====================
const express = require('express');
const app = express();
const PORT = process.env.PORT || 5000;

// Database
const pool = require('./config/database');

// Middleware
const { applyMiddleware, notFoundHandler, globalErrorHandler } = require('./middleware');

// Routes
const consumptionRoutes = require('./routes/ConsumptionRoutes');
const dummyEntryRouter = require('./Dummy_entry');
const testRouter = require('./test.controller');
const debugRouter = require('./routes/DebugRoute');
const scrapRouter = require('./routes/ScrapRoute');
const finalRouter = require('./routes/FinalRoute');
const qcFailRouter = require('./routes/QcFailRoute');
const dataRoutes = require('./routes/DataRoutes');
const authRoutes = require('./routes/AuthRoutes');
const inventoryRoutes = require('./routes/InventoryRoute');
const requestRoutes = require('./routes/RequestRoute');
const dashboardRoutes = require('./routes/DashboardRoute');
const bomRoutes = require('./routes/BomRoutes');

// Database Initialization
const { initializeDatabaseOnce } = require('./utils/dbInitializer');

// ==================== MIDDLEWARE SETUP ====================
applyMiddleware(app);

// ==================== ROUTE REGISTRATION ====================
const consumptionRouter = consumptionRoutes(pool);
app.use('/api/consumption', consumptionRouter);

const dummyRouter = dummyEntryRouter(pool);
app.use('/api/dummy', dummyRouter);

const testRouterInstance = testRouter(pool);
app.use('/api/test', testRouterInstance);

const debugRouterInstance = debugRouter(pool);
app.use('/api/debug', debugRouterInstance);

const scrapRouterInstance = scrapRouter(pool);
app.use('/api/scrap', scrapRouterInstance);

const finalRouterInstance = finalRouter(pool);
app.use('/api/final', finalRouterInstance);

const qcFailRouterInstance = qcFailRouter(pool);
app.use('/api/qc-fail', qcFailRouterInstance);

// Data routes (isolated handlers for /api/data and /api/upload)
const dataRouterInstance = dataRoutes(pool);
app.use('/api/data', dataRouterInstance);

const authRouterInstance = authRoutes(pool);
app.use('/api/auth', authRouterInstance);

const inventoryRouterInstance = inventoryRoutes(pool);
app.use('/api/inventory', inventoryRouterInstance);

const requestRouterInstance = requestRoutes(pool);
app.use('/api/requests', requestRouterInstance);

const dashboardRouterInstance = dashboardRoutes(pool);
app.use('/api/dashboard', dashboardRouterInstance);

const bomRouterInstance = bomRoutes(pool);
app.use('/api/master-bom', bomRouterInstance);

// ==================== ERROR HANDLING ====================
app.use(notFoundHandler);
app.use(globalErrorHandler);

// ==================== SERVER INITIALIZATION ====================
let server;

async function startServer() {
    try {
        // Initialize database
        await initializeDatabaseOnce(pool);
        
        // Start server
        server = app.listen(PORT, () => {
            console.log(`📍 Server: http://localhost:${PORT}`);
            console.log(`🎯 Frontend: http://localhost:5173`);
        });
    } catch (err) {
        console.log(process.env);
        console.error('❌ Server initialization failed:', err);
        process.exit(1);
    }
}

startServer();

// ==================== GRACEFUL SHUTDOWN ====================
process.on('SIGTERM', () => {
    console.log('\n⚠️  SIGTERM signal received');
    server.close(() => {
        pool.end(() => {
            console.log('💾 Database pool closed');
            process.exit(0);
        });
    });
});

process.on('SIGINT', () => {
    console.log('\n⚠️  SIGINT signal received');
    server.close(() => {
        pool.end(() => {
            console.log('💾 Database pool closed');
            process.exit(0);
        });
    });
});

// ==================== UNHANDLED EXCEPTIONS ====================
process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err) => {
    console.error('❌ Uncaught Exception thrown:', err);
    setTimeout(() => process.exit(1), 100);
});

module.exports = app;

