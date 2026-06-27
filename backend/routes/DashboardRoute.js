const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');

module.exports = (pool) => {
    const router = express.Router();

    // 1. Get Dashboard Stats (Admin only)
    router.get('/stats', authenticate, requireRole('admin'), async (req, res) => {
        try {
            // Count total inventory items
            const totalItemsRes = await pool.query('SELECT COUNT(*) as count FROM inventory');
            
            // Count pending requests
            const pendingReqRes = await pool.query("SELECT COUNT(*) as count FROM requests WHERE status = 'Pending'");
            
            // Count approved requests
            const approvedReqRes = await pool.query("SELECT COUNT(*) as count FROM requests WHERE status = 'Approved'");

            // Count low stock items
            const lowStockRes = await pool.query('SELECT COUNT(*) as count FROM inventory WHERE quantity < minimum_stock');

            const stats = {
                total_inventory_items: parseInt(totalItemsRes.rows[0].count, 10),
                pending_requests: parseInt(pendingReqRes.rows[0].count, 10),
                approved_requests: parseInt(approvedReqRes.rows[0].count, 10),
                low_stock_items: parseInt(lowStockRes.rows[0].count, 10),
            };

            return res.json({ success: true, stats });
        } catch (err) {
            console.error('Fetch dashboard stats error:', err);
            return res.status(500).json({ success: false, error: 'Database server error' });
        }
    });

    // 2. Get Reports (Admin only)
    router.get('/reports', authenticate, requireRole('admin'), async (req, res) => {
        try {
            // Current inventory list
            const inventoryRes = await pool.query('SELECT * FROM inventory ORDER BY part_name ASC');

            // Allocation & usage history
            const usageRes = await pool.query(`
                SELECT al.id as allocation_id, al.allocated_quantity, al.allocation_date, 
                       u_alloc.name as allocated_by_name,
                       ri.requested_quantity, inv.part_name, inv.part_code, inv.category,
                       r.id as request_id, r.request_date, u_req.name as electrician_name,
                       COALESCE(us.used_quantity, 0) as used_quantity, us.updated_at as usage_date,
                       (al.allocated_quantity - COALESCE(us.used_quantity, 0)) as unused_quantity
                FROM allocations al
                JOIN request_items ri ON al.request_item_id = ri.id
                JOIN requests r ON ri.request_id = r.id
                JOIN users u_req ON r.electrician_id = u_req.id
                JOIN users u_alloc ON al.allocated_by = u_alloc.id
                JOIN inventory inv ON ri.inventory_id = inv.id
                LEFT JOIN usage us ON al.id = us.allocation_id
                ORDER BY al.allocation_date DESC
            `);

            return res.json({
                success: true,
                reports: {
                    inventory: inventoryRes.rows,
                    allocations_usage: usageRes.rows
                }
            });
        } catch (err) {
            console.error('Fetch reports error:', err);
            return res.status(500).json({ success: false, error: 'Database server error' });
        }
    });

    return router;
};
