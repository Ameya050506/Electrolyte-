require('dotenv').config();
const pool = require('./config/database');

async function test() {
    try {
        const userId = '4e7edadb-2422-46d2-b5fb-155ba450cb35'; // auser
        const categoryPattern = '%IC%';
        const namePattern = '%IC%';
        const pcbPartCode = 'SA0019';
        const serialNumber = 'EL-87493028194';
        const clientLotNo = 'LOT-2026-A';

        const allocQuery = `
            SELECT al.id, al.allocated_quantity, COALESCE(us.used_quantity, 0) as used_quantity, ri.inventory_id, r.id as request_id, r.pcb_sr_no
            FROM allocations al
            JOIN request_items ri ON al.request_item_id = ri.id
            JOIN requests r ON ri.request_id = r.id
            JOIN inventory inv ON ri.inventory_id = inv.id
            LEFT JOIN usage us ON al.id = us.allocation_id
            WHERE r.electrician_id = $1
              AND r.status = 'Approved'
              AND (inv.category ILIKE $2 OR inv.part_name ILIKE $3)
              AND al.allocated_quantity > COALESCE(us.used_quantity, 0)
              AND (r.pcb_part_code = $4 OR r.pcb_part_code IS NULL)
              AND (r.pcb_sr_no = $5 OR r.pcb_sr_no IS NULL)
              AND (r.client_lot_no = $6 OR r.client_lot_no IS NULL)
            ORDER BY 
              (CASE 
                   WHEN r.pcb_sr_no = $5 AND r.client_lot_no = $6 THEN 3
                   WHEN r.pcb_sr_no = $5 THEN 2
                   WHEN r.pcb_part_code = $4 THEN 1
                   ELSE 0 
               END) DESC, 
              r.request_date ASC
            LIMIT 1
        `;

        const res = await pool.query(allocQuery, [userId, categoryPattern, namePattern, pcbPartCode, serialNumber, clientLotNo]);
        console.log('Query result:', res.rows);
    } catch (e) {
        console.error(e);
    } finally {
        await pool.end();
    }
}
test();
