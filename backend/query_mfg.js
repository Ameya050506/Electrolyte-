require('dotenv').config();
const pool = require('./config/database');

async function test() {
    try {
        const users = await pool.query('SELECT id, email, role, name FROM users');
        console.log('--- USERS ---');
        console.log(users.rows);
    } catch (e) {
        console.error(e);
    } finally {
        await pool.end();
    }
}
test();
