const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');

module.exports = (pool) => {
    const router = express.Router();

    // 1. Get all requests
    router.get('/', authenticate, async (req, res) => {
        try {
            let query = `
                SELECT r.id, r.request_date, r.status, r.electrician_id, u.name as electrician_name, u.email as electrician_email,
                       r.pcb_part_code, r.pcb_sr_no,
                       json_agg(
                           json_build_object(
                               'request_item_id', ri.id,
                               'inventory_id', ri.inventory_id,
                               'part_name', inv.part_name,
                               'part_code', inv.part_code,
                               'category', inv.category,
                               'requested_quantity', ri.requested_quantity,
                               'allocated_quantity', COALESCE(al.allocated_quantity, 0),
                               'used_quantity', COALESCE(us.used_quantity, 0),
                               'allocation_id', al.id
                           )
                       ) as items
                FROM requests r
                JOIN users u ON r.electrician_id = u.id
                JOIN request_items ri ON r.id = ri.request_id
                JOIN inventory inv ON ri.inventory_id = inv.id
                LEFT JOIN allocations al ON ri.id = al.request_item_id
                LEFT JOIN usage us ON al.id = us.allocation_id
            `;
            const params = [];

            // If user is electrician/user, they only see their own requests
            if (req.user.role !== 'admin') {
                query += ' WHERE r.electrician_id = $1';
                params.push(req.user.id);
            }

            query += ' GROUP BY r.id, u.name, u.email, r.pcb_part_code, r.pcb_sr_no ORDER BY r.request_date DESC';

            const result = await pool.query(query, params);
            return res.json({ success: true, requests: result.rows });
        } catch (err) {
            console.error('Fetch requests error:', err);
            return res.status(500).json({ success: false, error: 'Database server error' });
        }
    });

    // 2. Submit a new parts request (Electrician/User only)
    router.post('/', authenticate, async (req, res) => {
        const { items, pcb_part_code, pcb_sr_no } = req.body; // Expected format: [ { inventory_id: 1, requested_quantity: 5 } ]

        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ success: false, error: 'Request items array is required.' });
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Insert Request parent record
            const reqResult = await client.query(
                'INSERT INTO requests (electrician_id, status, pcb_part_code, pcb_sr_no) VALUES ($1, $2, $3, $4) RETURNING *',
                [req.user.id, 'Pending', pcb_part_code || null, pcb_sr_no || null]
            );
            const requestId = reqResult.rows[0].id;

            // Insert Request Items
            for (const item of items) {
                if (!item.inventory_id || !item.requested_quantity || item.requested_quantity <= 0) {
                    throw new Error('Invalid request item details');
                }
                await client.query(
                    'INSERT INTO request_items (request_id, inventory_id, requested_quantity) VALUES ($1, $2, $3)',
                    [requestId, item.inventory_id, parseInt(item.requested_quantity, 10)]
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
        const { allocations } = req.body; // Expected format: [ { request_item_id: 10, allocated_quantity: 5 } ]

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

                // Get inventory item info
                const itemRes = await client.query(
                    `SELECT inventory_id FROM request_items WHERE id = $1`,
                    [alloc.request_item_id]
                );
                if (itemRes.rowCount === 0) {
                    throw new Error('Request item not found.');
                }
                const inventoryId = itemRes.rows[0].inventory_id;

                // Check stock and lock
                const stockRes = await client.query(
                    `SELECT quantity, part_name FROM inventory WHERE id = $1 FOR UPDATE`,
                    [inventoryId]
                );
                if (stockRes.rowCount === 0) {
                    throw new Error('Inventory item not found.');
                }
                const currentStock = stockRes.rows[0].quantity;
                if (currentStock < alloc.allocated_quantity) {
                    throw new Error(`Insufficient stock for ${stockRes.rows[0].part_name}. Current stock: ${currentStock}, attempting to allocate ${alloc.allocated_quantity}.`);
                }

                await client.query(
                    `INSERT INTO allocations (request_item_id, allocated_quantity, allocated_by)
                     VALUES ($1, $2, $3)`,
                    [alloc.request_item_id, parseInt(alloc.allocated_quantity, 10), req.user.id]
                );

                // Decrement inventory stock on allocation
                await client.query(
                    `UPDATE inventory SET quantity = quantity - $1, updated_at = NOW() WHERE id = $2`,
                    [parseInt(alloc.allocated_quantity, 10), inventoryId]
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

            // 1. Fetch and Lock Allocation to check quantity and identify component, along with existing usage if any
            const allocRes = await client.query(
                `SELECT al.*, ri.inventory_id, ri.request_id, r.electrician_id, 
                        inv.quantity as current_stock, inv.part_name,
                        us.used_quantity as prev_used_quantity
                 FROM allocations al
                 JOIN request_items ri ON al.request_item_id = ri.id
                 JOIN requests r ON ri.request_id = r.id
                 JOIN inventory inv ON ri.inventory_id = inv.id
                 LEFT JOIN usage us ON al.id = us.allocation_id
                 WHERE al.id = $1 FOR UPDATE`,
                [allocation_id]
            );

            if (allocRes.rowCount === 0) {
                return res.status(404).json({ success: false, error: 'Allocation not found.' });
            }

            const allocation = allocRes.rows[0];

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
                    'UPDATE inventory SET quantity = quantity + $1, updated_at = NOW() WHERE id = $2',
                    [stockAdjustment, allocation.inventory_id]
                );
            }

            // 4. Update request status to 'Completed' if all its allocations have usage recorded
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
