const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');

module.exports = (pool) => {
    const router = express.Router();

    // GET /api/requests - Get all requests (admins see all, users see their own)
    router.get('/', authenticate, async (req, res) => {
        try {
            let query = `
                SELECT r.*, u1.name AS technician, u2.name AS action_by, m.model
                FROM component_requests r
                LEFT JOIN users u1 ON r.requested_by = u1.id
                LEFT JOIN users u2 ON r.approved_rejected_by = u2.id
                LEFT JOIN manufacturing_data m ON r.pcb_sr_no = m.pcb_sr_no AND r.client_lot_no = m.client_lot_no
            `;
            let params = [];
            if (req.user.role !== 'admin') {
                query += ` WHERE r.requested_by = $1`;
                params.push(req.user.id);
            }
            query += ` ORDER BY r.created_at DESC`;
            const result = await pool.query(query, params);
            res.json({ success: true, requests: result.rows });
        } catch (err) {
            console.error('Error fetching requests:', err);
            res.status(500).json({ error: 'Database error' });
        }
    });

    // POST /api/requests - Create a new request (technicians/users)
    router.post('/', authenticate, async (req, res) => {
        const { pcb_sr_no, client_lot_no, part_code, component_name, quantity } = req.body;
        if (!pcb_sr_no || !component_name || !quantity) {
            return res.status(400).json({ error: 'pcb_sr_no, component_name and quantity are required' });
        }
        try {
            const query = `
                INSERT INTO component_requests (pcb_sr_no, client_lot_no, part_code, component_name, quantity, requested_by, status)
                VALUES ($1, $2, $3, $4, $5, $6, 'pending')
                RETURNING *
            `;
            const params = [
                pcb_sr_no,
                client_lot_no || 'NA',
                part_code || null,
                component_name,
                parseInt(quantity, 10),
                req.user.id
            ];
            const result = await pool.query(query, params);
            res.status(201).json({ success: true, request: result.rows[0] });
        } catch (err) {
            console.error('Error creating request:', err);
            res.status(500).json({ error: 'Database error' });
        }
    });

    // POST /api/requests/:id/approve - Approve a request (admin only)
    router.post('/:id/approve', authenticate, requireRole('admin'), async (req, res) => {
        const { id } = req.params;
        try {
            const query = `
                UPDATE component_requests
                SET status = 'approved', approved_rejected_by = $1, updated_at = NOW()
                WHERE id = $2
                RETURNING *
            `;
            const result = await pool.query(query, [req.user.id, id]);
            if (result.rows.length === 0) {
                return res.status(404).json({ error: 'Request not found' });
            }
            res.json({ success: true, request: result.rows[0] });
        } catch (err) {
            console.error('Error approving request:', err);
            res.status(500).json({ error: 'Database error' });
        }
    });

    // POST /api/requests/:id/reject - Reject a request (admin only)
    router.post('/:id/reject', authenticate, requireRole('admin'), async (req, res) => {
        const { id } = req.params;
        try {
            const query = `
                UPDATE component_requests
                SET status = 'rejected', approved_rejected_by = $1, updated_at = NOW()
                WHERE id = $2
                RETURNING *
            `;
            const result = await pool.query(query, [req.user.id, id]);
            if (result.rows.length === 0) {
                return res.status(404).json({ error: 'Request not found' });
            }
            res.json({ success: true, request: result.rows[0] });
        } catch (err) {
            console.error('Error rejecting request:', err);
            res.status(500).json({ error: 'Database error' });
        }
    });

    return router;
};
