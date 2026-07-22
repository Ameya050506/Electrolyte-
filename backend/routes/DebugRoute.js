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

            let userId = req.user?.id;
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
                            ORDER BY r.request_date ASC
                            LIMIT 1
                        `;
                        const allocRes = await client.query(allocQuery, [userId, categoryPattern, namePattern]);
                        if (allocRes.rowCount > 0) {
                            const alloc = allocRes.rows[0];
                            const newUsedQty = parseInt(alloc.used_quantity, 10) + 1;

                            await client.query(`
                                INSERT INTO usage (allocation_id, used_quantity)
                                VALUES ($1, $2)
                                ON CONFLICT (allocation_id) 
                                DO UPDATE SET used_quantity = EXCLUDED.used_quantity, updated_at = NOW()
                            `, [alloc.id, newUsedQty]);

                            const hasPrevUsage = await client.query('SELECT 1 FROM usage WHERE allocation_id = $1', [alloc.id]);
                            let stockAdjustment = 0;
                            if (hasPrevUsage.rowCount === 0) {
                                stockAdjustment = alloc.allocated_quantity - newUsedQty;
                            } else {
                                stockAdjustment = parseInt(alloc.used_quantity, 10) - newUsedQty;
                            }

                            if (stockAdjustment !== 0) {
                                await client.query(
                                    'UPDATE inventory SET quantity = quantity + $1, updated_at = NOW() WHERE id = $2',
                                    [stockAdjustment, alloc.inventory_id]
                                );
                            }

                            const countRes = await client.query(`
                                SELECT 
                                     COUNT(ri.id) as total_items,
                                     COUNT(al.id) as allocated_items,
                                     COUNT(us.id) as usage_submitted
                                 FROM request_items ri
                                 LEFT JOIN allocations al ON ri.id = al.request_item_id
                                 LEFT JOIN usage us ON al.id = us.allocation_id
                                 WHERE ri.request_id = $1
                            `, [alloc.request_id]);
                            
                            const counts = countRes.rows[0];
                            if (counts.total_items > 0 && counts.total_items == counts.usage_submitted) {
                                await client.query(
                                    "UPDATE requests SET status = 'Completed' WHERE id = $1",
                                    [alloc.request_id]
                                );
                            }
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
