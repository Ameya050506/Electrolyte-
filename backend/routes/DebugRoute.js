const express = require("express");
const { authenticate } = require("../middleware/auth");

module.exports = (pool) => {
    const router = express.Router();

    /* -------------------- UPSERT CONSUMPTION -------------------- */
    router.post("/:serialNumber", authenticate, async (req, res) => {
        const serialNumber = req.params.serialNumber || req.body.serial_no;
        const data = req.body || {};
        const clientLotNo = data.client_lot_no;

        if (!serialNumber) {
            return res.status(400).json({ error: "Serial Number is required" });
        }

        if (!clientLotNo) {
            return res.status(400).json({ error: "Client Lot No is required" });
        }

        const componentChange = data.component_change || "";
        const locations = componentChange.split('/').map(l => l.trim().toUpperCase()).filter(Boolean);

        // PCB Rules Validation
        const fuses = locations.filter(l => /^F\d+$/i.test(l));
        if (fuses.length > 1) {
            return res.status(400).json({ error: "PCB constraint violated: Each PCB can have only 1 fuse. Multiple fuses (e.g. F1 and F2) are not allowed." });
        }

        const bd = locations.filter(l => /^BD\d+$/i.test(l));
        if (bd.length > 1) {
            return res.status(400).json({ error: "PCB constraint violated: Each PCB can have only 1 bridge diode. Multiple bridge diodes (e.g. BD1 and BD2) are not allowed." });
        }

        // Normalize values (empty strings -> null) and ensure send_date is valid for DATE column
        const toNull = (v) => (v == undefined || v == null || v == "" ? null : v);
        const repairDate = toNull(data.repair_date);

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Get the PCB's part code from manufacturing_data using serialNumber and clientLotNo
            const pcbRes = await client.query(
                'SELECT part_code FROM manufacturing_data WHERE pcb_sr_no = $1 AND client_lot_no = $2 LIMIT 1',
                [serialNumber, clientLotNo]
            );
            if (pcbRes.rowCount === 0) {
                await client.query('ROLLBACK');
                return res.status(404).json({ error: "PCB Serial Number and Lot combination not found in manufacturing logs" });
            }
            const pcbPartCode = pcbRes.rows[0].part_code;

            let userId = req.user?.id;
            if (req.user?.role === 'admin') {
                // If admin saves, try to deduct from the technician who has the allocation for this PCB
                const ownerRes = await client.query(
                    'SELECT electrician_id FROM requests WHERE pcb_sr_no = $1 AND client_lot_no = $2 AND status = \'Approved\' LIMIT 1',
                    [serialNumber, clientLotNo]
                );
                if (ownerRes.rowCount > 0) {
                    userId = ownerRes.rows[0].electrician_id;
                }
            }
            if (!userId && data.debug_engineer) {
                const userRes = await client.query('SELECT id FROM users WHERE name ILIKE $1 OR email ILIKE $1 LIMIT 1', [data.debug_engineer]);
                if (userRes.rowCount > 0) {
                    userId = userRes.rows[0].id;
                }
            }

            if (userId) {
                for (const loc of locations) {
                    let categoryPattern = '';
                    let namePattern = '';

                    if (/^F\d+$/i.test(loc)) {
                        categoryPattern = '%Fuse%';
                        namePattern = '%Fuse%';
                    } else if (/^BD\d+$/i.test(loc)) {
                        categoryPattern = '%Diode%';
                        namePattern = '%Diode%';
                    } else if (/^IC\d+$/i.test(loc)) {
                        categoryPattern = '%IC%';
                        namePattern = '%IC%';
                    } else if (/^C\d+$/i.test(loc)) {
                        categoryPattern = '%Capacitor%';
                        namePattern = '%Capacitor%';
                    } else if (/^R\d+$/i.test(loc)) {
                        categoryPattern = '%Resistor%';
                        namePattern = '%Resistor%';
                    }

                    if (categoryPattern) {
                        const allocQuery = `
                            SELECT al.id, al.allocated_quantity, COALESCE(us.used_quantity, 0) as used_quantity, ri.inventory_id, r.id as request_id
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
                        const allocRes = await client.query(allocQuery, [userId, categoryPattern, namePattern, pcbPartCode, serialNumber, clientLotNo]);
                        if (allocRes.rowCount > 0) {
                            const alloc = allocRes.rows[0];
                            const newUsedQty = parseInt(alloc.used_quantity, 10) + 1;

                            await client.query(`
                                INSERT INTO usage (allocation_id, used_quantity)
                                VALUES ($1, $2)
                                ON CONFLICT (allocation_id) 
                                DO UPDATE SET used_quantity = EXCLUDED.used_quantity, updated_at = NOW()
                            `, [alloc.id, newUsedQty]);

                            // Check if all allocated items in this request are fully completed (used qty matches allocated qty)
                            const countRes = await client.query(`
                                SELECT 
                                     SUM(COALESCE(al.allocated_quantity, 0)) as total_alloc_qty,
                                     SUM(COALESCE(us.used_quantity, 0)) as total_used_qty
                                 FROM request_items ri
                                 LEFT JOIN allocations al ON ri.id = al.request_item_id
                                 LEFT JOIN usage us ON al.id = us.allocation_id
                                 WHERE ri.request_id = $1
                            `, [alloc.request_id]);
                            
                            const counts = countRes.rows[0];
                            const totalAlloc = parseInt(counts.total_alloc_qty || 0, 10);
                            const totalUsed = parseInt(counts.total_used_qty || 0, 10);
                            if (totalAlloc > 0 && totalAlloc === totalUsed) {
                                await client.query(
                                    "UPDATE requests SET status = 'Completed' WHERE id = $1",
                                    [alloc.request_id]
                                );
                            }
                        } else {
                            // If no allocation is found for this category, block the debug entry
                            const categoryClean = categoryPattern.replace(/%/g, '');
                            await client.query('ROLLBACK');
                            return res.status(400).json({ 
                                error: `Insufficient allocated parts in your bucket for location: ${loc} (Category: ${categoryClean}). Please request parts first.` 
                            });
                        }
                    }
                }
            }

            const query = `
                UPDATE manufacturing_data
                SET
                    testing_field = $2,
                    drv_mc_type = $3,
                    failure_reason = $4,
                    analysis = $5,
                    component_change = $6,
                    status = $7,
                    ecn = $8,
                    firmware_code = $9,
                    repair_date = $10,
                    debug_eng = $11,
                    remark = $12,
                    updated_at = NOW()
                WHERE pcb_sr_no = $1 AND client_lot_no = $13
                RETURNING *;
            `;
            const params = [
                serialNumber,
                toNull(data.testing_field),
                toNull(data.drv_mc_type),
                toNull(data.failure_reason),
                toNull(data.analysis),
                toNull(data.component_change),
                toNull(data.status),
                toNull(data.ecn),
                toNull(data.firmware_code),
                repairDate,
                toNull(data.debug_engineer),
                toNull(data.remark || data.Remark),
                toNull(clientLotNo),
            ];
            
            const result = await client.query(query, params);
            
            if (result.rows.length === 0) {
                await client.query('ROLLBACK');
                return res.status(404).json({ error: "PCB Serial Number not found" });
            }

            await client.query('COMMIT');
            res.json({ success: true, data: result.rows[0] });

        } catch (err) {
            await client.query('ROLLBACK');
            console.error(err);
            res.status(500).json({ error: err.message || "Database error" });
        } finally {
            client.release();
        }
    });

    return router;
};
