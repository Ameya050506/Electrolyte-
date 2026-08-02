require('dotenv').config();
const pool = require('./config/database');

async function test() {
    try {
        // Reset component_change and testing_field for the test board
        await pool.query(`
            UPDATE manufacturing_data 
            SET component_change = NULL, testing_field = NULL, drv_mc_type = NULL, status = NULL, debug_eng = NULL, remark = NULL
            WHERE pcb_sr_no = 'EL-87493028194' AND client_lot_no = 'LOT-2026-A'
        `);

        // Delete any usage log entries for this allocation
        await pool.query('DELETE FROM usage WHERE allocation_id = 15');
        
        console.log('✅ Successfully reset PCB EL-87493028194 and allocation 15 to clean state.');
    } catch (e) {
        console.error(e);
    } finally {
        await pool.end();
    }
}
test();
