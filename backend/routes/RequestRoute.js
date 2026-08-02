const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');

module.exports = (pool) => {
    const router = express.Router();

    // 1. Get all requests
    router.get('/', authenticate, async (req, res) => {
        try {
            let query = `
                SELECT r.id, r.request_date, r.status, r.electrician_id, u.name as electrician_name, u.email as electrician_email,
                       r.pcb_part_code, r.pcb_sr_no, r.client_lot_no,
                       json_agg(
                           json_build_object(
                               'request_item_id', ri.id,
                               'inventory_id', ri.uid,
                               'uid', ri.uid,
                               'part_name', c.description,
                               'part_code', ri.uid,
                               'location', ri.location,
                               'category', CASE 
                                   WHEN c.description ILIKE '%capacitor%' THEN 'Capacitor'
                                   WHEN c.description ILIKE '%resistor%' OR c.description ILIKE '%Ω%' THEN 'Resistor'
                                   WHEN c.description ILIKE '%ic%' OR c.description ILIKE '%driver%' OR c.description ILIKE '%microcontroller%' THEN 'IC'
                                   WHEN c.description ILIKE '%led%' THEN 'LED'
                                   ELSE 'Other'
                               END,
                               'requested_quantity', ri.requested_quantity,
                               'allocated_quantity', COALESCE(al.allocated_quantity, 0),
                               'used_quantity', COALESCE(us.used_quantity, 0),
                               'allocation_id', al.id
                           )
                       ) as items
                FROM requests r
                JOIN users u ON r.electrician_id = u.id
                JOIN request_items ri ON r.id = ri.request_id
                JOIN master_components c ON ri.uid = c.uid
                LEFT JOIN allocations al ON ri.id = al.request_item_id
                LEFT JOIN usage us ON al.id = us.allocation_id
            `;
            const params = [];

            // If user is electrician/user, they only see their own requests
            if (req.user.role !== 'admin') {
                query += ' WHERE r.electrician_id = $1';
                params.push(req.user.id);
            }

            query += ' GROUP BY r.id, u.name, u.email, r.pcb_part_code, r.pcb_sr_no, r.client_lot_no ORDER BY r.request_date DESC';

            const result = await pool.query(query, params);
            return res.json({ success: true, requests: result.rows });
        } catch (err) {
            console.error('Fetch requests error:', err);
            return res.status(500).json({ success: false, error: 'Database server error' });
        }
    });

    // 2. Submit a new parts request (Electrician/User only)
    router.post('/', authenticate, async (req, res) => {
        const { items, pcb_part_code, pcb_sr_no, client_lot_no } = req.body; 

        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ success: false, error: 'Request items array is required.' });
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Insert Request parent record
            const reqResult = await client.query(
                'INSERT INTO requests (electrician_id, status, pcb_part_code, pcb_sr_no, client_lot_no) VALUES ($1, $2, $3, $4, $5) RETURNING *',
                [req.user.id, 'Pending', pcb_part_code || null, pcb_sr_no || null, client_lot_no || null]
            );
            const requestId = reqResult.rows[0].id;

            // Insert Request Items
            for (const item of items) {
                const targetUid = item.uid || item.inventory_id;
                const location = item.location || 'Unknown';

                if (!targetUid || !item.requested_quantity || item.requested_quantity <= 0) {
                    throw new Error('Invalid request item details');
                }
                await client.query(
                    'INSERT INTO request_items (request_id, uid, location, requested_quantity) VALUES ($1, $2, $3, $4)',
                    [requestId, targetUid, location, parseInt(item.requested_quantity, 10)]
                );
            }

            await client.query('COMMIT');
            return res.status(201).json({ success: true, message: 'Requisition request submitted.', requestId });
        } catch (err) {
            await client.query('ROLLBACK');
            console.error('Create request error:', err.message);
            return res.status(500).json({ success: false, error: err.message || 'Database error' });
        } finally {
            client.release();
        }
    });

    // 3. Admin approve request & allocate inventory (Admin only)
    router.post('/:id/approve', authenticate, requireRole('admin'), async (req, res) => {
        const { id } = req.params;
        const { allocations } = req.body; 

        if (!allocations || !Array.isArray(allocations)) {
            return res.status(400).json({ success: false, error: 'Allocations array is required.' });
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Verify request status is 'Pending'
            const reqCheck = await client.query('SELECT status FROM requests WHERE id = $1 FOR UPDATE', [id]);
            if (reqCheck.rowCount === 0) {
                return res.status(404).json({ success: false, error: 'Request not found.' });
            }
            if (reqCheck.rows[0].status !== 'Pending') {
                return res.status(400).json({ success: false, error: 'Request has already been processed.' });
            }

            // Insert allocations and decrement inventory stock
            for (const alloc of allocations) {
                if (alloc.allocated_quantity === undefined || alloc.allocated_quantity < 0) {
                    throw new Error('Invalid allocation quantity.');
                }

                // Get request item info
                const itemRes = await client.query(
                    `SELECT uid FROM request_items WHERE id = $1`,
                    [alloc.request_item_id]
                );
                if (itemRes.rowCount === 0) {
                    throw new Error('Request item not found.');
                }
                const uid = itemRes.rows[0].uid;

                // Check stock and lock
                const stockRes = await client.query(
                    `SELECT available_quantity as quantity FROM inventory WHERE uid = $1 FOR UPDATE`,
                    [uid]
                );
                if (stockRes.rowCount === 0) {
                    throw new Error(`Inventory item for UID ${uid} not found.`);
                }
                const currentStock = stockRes.rows[0].quantity;
                if (currentStock < alloc.allocated_quantity) {
                    const descRes = await client.query('SELECT description FROM master_components WHERE uid = $1', [uid]);
                    const partDesc = descRes.rows[0]?.description || uid;
                    throw new Error(`Insufficient stock for component ${partDesc}. Current stock: ${currentStock}, attempting to allocate ${alloc.allocated_quantity}.`);
                }

                await client.query(
                    `INSERT INTO allocations (request_item_id, allocated_quantity, allocated_by)
                     VALUES ($1, $2, $3)`,
                    [alloc.request_item_id, parseInt(alloc.allocated_quantity, 10), req.user.id]
                );

                // Decrement inventory stock on allocation
                await client.query(
                    `UPDATE inventory SET available_quantity = available_quantity - $1, last_updated = NOW() WHERE uid = $2`,
                    [parseInt(alloc.allocated_quantity, 10), uid]
                );
            }

            // Update request status to 'Approved'
            await client.query('UPDATE requests SET status = $1 WHERE id = $2', ['Approved', id]);

            await client.query('COMMIT');
            return res.json({ success: true, message: 'Request approved and parts allocated successfully.' });
        } catch (err) {
            await client.query('ROLLBACK');
            console.error('Approve request error:', err.message);
            return res.status(500).json({ success: false, error: err.message || 'Database error' });
        } finally {
            client.release();
        }
    });

    // 4. Admin reject request (Admin only)
    router.post('/:id/reject', authenticate, requireRole('admin'), async (req, res) => {
        const { id } = req.params;

        try {
            const result = await pool.query(
                "UPDATE requests SET status = 'Rejected' WHERE id = $1 AND status = 'Pending' RETURNING *",
                [id]
            );
            if (result.rowCount === 0) {
                return res.status(404).json({ success: false, error: 'Pending request not found or already processed.' });
            }
            return res.json({ success: true, message: 'Request rejected successfully.', request: result.rows[0] });
        } catch (err) {
            console.error('Reject request error:', err);
            return res.status(500).json({ success: false, error: 'Database server error' });
        }
    });

    // 5. Submit actual parts usage (Electrician/User or Admin)
    router.post('/usage', authenticate, async (req, res) => {
        const { allocation_id, used_quantity } = req.body;

        if (allocation_id === undefined || used_quantity === undefined || used_quantity < 0) {
            return res.status(400).json({ success: false, error: 'allocation_id and non-negative used_quantity are required.' });
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // 1. Fetch and Lock Allocation to check quantity and identify component
            const allocRes = await client.query(
                `SELECT al.*, ri.uid, ri.location, ri.request_id, r.electrician_id, r.pcb_part_code,
                        inv.available_quantity as current_stock
                 FROM allocations al
                 JOIN request_items ri ON al.request_item_id = ri.id
                 JOIN requests r ON ri.request_id = r.id
                 JOIN inventory inv ON ri.uid = inv.uid
                 WHERE al.id = $1 FOR UPDATE`,
                [allocation_id]
            );

            if (allocRes.rowCount === 0) {
                return res.status(404).json({ success: false, error: 'Allocation not found.' });
            }

            const allocation = allocRes.rows[0];

            // Fetch existing usage if any (without FOR UPDATE)
            const usageCheck = await client.query(
                `SELECT used_quantity FROM usage WHERE allocation_id = $1`,
                [allocation_id]
            );
            const prev_used_quantity = usageCheck.rowCount > 0 ? usageCheck.rows[0].used_quantity : null;
            allocation.prev_used_quantity = prev_used_quantity;

            // Verify if electrician owns this request or if they are admin
            if (req.user.role !== 'admin' && allocation.electrician_id !== req.user.id) {
                return res.status(403).json({ success: false, error: 'You are not authorized to report usage for this allocation.' });
            }

            // Rule: used_quantity <= allocated_quantity
            if (used_quantity > allocation.allocated_quantity) {
                return res.status(400).json({ success: false, error: `Used quantity (${used_quantity}) cannot exceed allocated quantity (${allocation.allocated_quantity}).` });
            }

            // 2. Insert or update usage
            await client.query(
                `INSERT INTO usage (allocation_id, used_quantity)
                 VALUES ($1, $2)
                 ON CONFLICT (allocation_id) 
                 DO UPDATE SET used_quantity = EXCLUDED.used_quantity, updated_at = NOW()`,
                [allocation_id, parseInt(used_quantity, 10)]
            );

            // 3. Adjust Inventory stock based on unused/returned items
            let stockAdjustment = 0;
            if (allocation.prev_used_quantity === null || allocation.prev_used_quantity === undefined) {
                // First time reporting usage: return the unused portion (allocated - used) back to inventory
                stockAdjustment = allocation.allocated_quantity - parseInt(used_quantity, 10);
            } else {
                // Updating existing usage: adjustment is the difference in used quantities
                stockAdjustment = parseInt(allocation.prev_used_quantity, 10) - parseInt(used_quantity, 10);
            }

            if (stockAdjustment !== 0) {
                await client.query(
                    'UPDATE inventory SET available_quantity = available_quantity + $1, last_updated = NOW() WHERE uid = $2',
                    [stockAdjustment, allocation.uid]
                );
            }

            // 4. Update Consumption History log (Phase 0 & 7)
            const remarksKey = `Allocation #${allocation_id} for request #${allocation.request_id}`;
            await client.query(
                `DELETE FROM consumption_history WHERE remarks = $1`,
                [remarksKey]
            );

            if (parseInt(used_quantity, 10) > 0) {
                await client.query(`
                    INSERT INTO consumption_history (uid, part_code, location, quantity, user_id, remarks)
                    VALUES ($1, $2, $3, $4, $5, $6)
                `, [
                    allocation.uid, 
                    allocation.pcb_part_code || 'Unknown PCB', 
                    allocation.location || 'Unknown Location', 
                    parseInt(used_quantity, 10), 
                    allocation.electrician_id, 
                    remarksKey
                ]);
            }

            // 5. Update request status to 'Completed' if all its allocations have usage recorded
            const countRes = await client.query(
                `SELECT 
                     COUNT(ri.id) as total_items,
                     COUNT(al.id) as allocated_items,
                     COUNT(us.id) as usage_submitted
                 FROM request_items ri
                 LEFT JOIN allocations al ON ri.id = al.request_item_id
                 LEFT JOIN usage us ON al.id = us.allocation_id
                 WHERE ri.request_id = $1`,
                [allocation.request_id]
            );

            const counts = countRes.rows[0];
            if (counts.total_items > 0 && counts.total_items == counts.usage_submitted) {
                await client.query(
                    "UPDATE requests SET status = 'Completed' WHERE id = $1",
                    [allocation.request_id]
                );
            }

            await client.query('COMMIT');
            return res.json({ success: true, message: 'Usage reported and inventory updated successfully.' });
        } catch (err) {
            await client.query('ROLLBACK');
            console.error('Submit usage error:', err.message);
            return res.status(500).json({ success: false, error: err.message || 'Database error' });
        } finally {
            client.release();
        }
    });

    return router;
};
