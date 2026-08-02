require('dotenv').config();
const pool = require('./config/database');

async function runTest() {
    console.log('🧪 Starting prioritizing deduction verification test...');
    const userId = '4e769414-0438-4386-b055-23359c739da0'; // user@g.com
    const adminId = '756f4113-847e-49fc-a80e-bb4d112acc21'; // Super Admin
    
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 1. Find or seed inventory for Capacitor
        let invRes = await client.query("SELECT id FROM inventory WHERE part_code = 'SA0025' LIMIT 1");
        let inventoryId;
        if (invRes.rowCount === 0) {
            const insertInv = await client.query(`
                INSERT INTO inventory (part_name, part_code, category, quantity, unit, minimum_stock)
                VALUES ('Electrolytic Capacitor 10uF (450V)', 'SA0025', 'Capacitor', 500, 'pcs', 50)
                RETURNING id
            `);
            inventoryId = insertInv.rows[0].id;
        } else {
            inventoryId = invRes.rows[0].id;
        }

        // 2. Clear previous test requests/allocations/usage for this user/PCB to avoid noise
        await client.query(`
            DELETE FROM requests 
            WHERE electrician_id = $1 
              AND (pcb_sr_no = 'EL-87493028194' OR pcb_sr_no = 'SOME-OTHER-PCB')
        `, [userId]);

        // 3. Create Request A: Older, but for a DIFFERENT PCB (SOME-OTHER-PCB)
        const reqARes = await client.query(`
            INSERT INTO requests (electrician_id, status, pcb_part_code, pcb_sr_no, client_lot_no, request_date)
            VALUES ($1, 'Approved', 'SA0019', 'SOME-OTHER-PCB', 'LOT-2026-A', NOW() - INTERVAL '1 hour')
            RETURNING id
        `, [userId]);
        const reqAId = reqARes.rows[0].id;

        const reqItemARes = await client.query(`
            INSERT INTO request_items (request_id, inventory_id, requested_quantity)
            VALUES ($1, $2, 5)
            RETURNING id
        `, [reqAId, inventoryId]);
        const reqItemAId = reqItemARes.rows[0].id;

        await client.query(`
            INSERT INTO allocations (request_item_id, allocated_quantity, allocated_by)
            VALUES ($1, 5, $2)
        `, [reqItemAId, adminId]);

        // 4. Create Request B: Newer, but for the MATCHING PCB (EL-87493028194)
        const reqBRes = await client.query(`
            INSERT INTO requests (electrician_id, status, pcb_part_code, pcb_sr_no, client_lot_no, request_date)
            VALUES ($1, 'Approved', 'SA0019', 'EL-87493028194', 'LOT-2026-A', NOW())
            RETURNING id
        `, [userId]);
        const reqBId = reqBRes.rows[0].id;

        const reqItemBRes = await client.query(`
            INSERT INTO request_items (request_id, inventory_id, requested_quantity)
            VALUES ($1, $2, 5)
            RETURNING id
        `, [reqBId, inventoryId]);
        const reqItemBId = reqItemBRes.rows[0].id;

        const allocBRes = await client.query(`
            INSERT INTO allocations (request_item_id, allocated_quantity, allocated_by)
            VALUES ($1, 5, $2)
            RETURNING id
        `, [reqItemBId, adminId]);
        const allocBId = allocBRes.rows[0].id;

        console.log(` seeded allocation A (Older, Different PCB): req_id=${reqAId}`);
        console.log(` seeded allocation B (Newer, Matching PCB): req_id=${reqBId}, alloc_id=${allocBId}`);

        // 5. Run the new allocQuery (same query as in DebugRoute.js)
        const categoryPattern = '%Capacitor%';
        const namePattern = '%Capacitor%';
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

        const testRes = await client.query(allocQuery, [userId, categoryPattern, namePattern, pcbPartCode, serialNumber, clientLotNo]);
        
        console.log('\n--- QUERY RESULT ---');
        if (testRes.rowCount > 0) {
            const chosen = testRes.rows[0];
            console.log(`Chosen Allocation ID: ${chosen.id}`);
            console.log(`Tied to Request ID: ${chosen.request_id}`);
            console.log(`Tied to PCB Serial No: ${chosen.pcb_sr_no}`);
            
            if (chosen.id === allocBId) {
                console.log('\n🎉 SUCCESS: The prioritization logic correctly selected Request B (matching PCB serial) over the older Request A!');
            } else {
                console.error('\n❌ FAILURE: The older generic allocation was selected instead of the matching PCB serial allocation.');
            }
        } else {
            console.error('❌ FAILURE: No allocations found.');
        }

        await client.query('ROLLBACK'); // Roll back changes to keep database clean
    } catch (e) {
        await client.query('ROLLBACK');
        console.error(e);
    } finally {
        client.release();
        await pool.end();
    }
}

runTest();
