require('dotenv').config();
const pool = require('./config/database');

async function test() {
    try {
        const users = await pool.query('SELECT id, email, role FROM users');
        console.log('--- USERS ---');
        console.log(users.rows);

        const reqs = await pool.query('SELECT * FROM requests');
        console.log('--- REQUESTS ---');
        console.log(reqs.rows);

        const items = await pool.query('SELECT * FROM request_items');
        console.log('--- REQUEST ITEMS ---');
        console.log(items.rows);

        const allocs = await pool.query('SELECT * FROM allocations');
        console.log('--- ALLOCATIONS ---');
        console.log(allocs.rows);

        const usage = await pool.query('SELECT * FROM usage');
        console.log('--- USAGE ---');
        console.log(usage.rows);

        const inv = await pool.query('SELECT id, part_name, quantity FROM inventory');
        console.log('--- INVENTORY ---');
        console.log(inv.rows);

    } catch (e) {
        console.error(e);
    } finally {
        await pool.end();
    }
}
test();
