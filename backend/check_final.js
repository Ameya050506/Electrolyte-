require('dotenv').config();
const pool = require('./config/database');

async function checkFinal() {
  try {
    const res = await pool.query(`
      SELECT al.id as allocation_id, al.allocated_quantity, COALESCE(us.used_quantity, 0) as used_quantity, ri.requested_quantity, inv.part_name, inv.part_code, r.pcb_part_code
      FROM allocations al
      JOIN request_items ri ON al.request_item_id = ri.id
      JOIN requests r ON ri.request_id = r.id
      JOIN inventory inv ON ri.inventory_id = inv.id
      LEFT JOIN usage us ON al.id = us.allocation_id
      WHERE al.id = 9
    `);
    console.log('=== TARGET ALLOCATION 9 STATUS ===');
    console.table(res.rows);
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await pool.end();
  }
}

checkFinal();
