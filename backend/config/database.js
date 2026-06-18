const { Pool } = require('pg');

/**
 * Database Pool Configuration
 * Manages PostgreSQL connection pooling
 */
const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'Atomberg_Electrolyte',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'YourPasswordHere',
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
});

// Event listeners for pool
pool.on('connect', (client) => {
    console.log('✅ PostgreSQL Database Connected Successfully');
});

pool.on('error', (err) => {
    console.error('❌ Unexpected error on idle client', err);
});

module.exports = pool;
