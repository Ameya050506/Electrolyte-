const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');

module.exports = (pool) => {
    const router = express.Router();

    // 1. Get all inventory items (accessible by both Admin and Electrician/User)
    router.get('/', authenticate, async (req, res) => {
        try {
            const { search, category } = req.query;
            let query = 'SELECT * FROM inventory';
            const params = [];
            const conditions = [];

            if (search) {
                params.push(`%${search}%`);
                conditions.push(`(part_name ILIKE $${params.length} OR part_code ILIKE $${params.length})`);
            }

            if (category) {
                params.push(category);
                conditions.push(`category = $${params.length}`);
            }

            if (conditions.length > 0) {
                query += ' WHERE ' + conditions.join(' AND ');
            }

            query += ' ORDER BY part_name ASC';

            const result = await pool.query(query, params);
            return res.json({ success: true, inventory: result.rows });
        } catch (err) {
            console.error('Fetch inventory error:', err);
            return res.status(500).json({ success: false, error: 'Database server error' });
        }
    });

    // 2. Add a new inventory item (Admin only)
    router.post('/', authenticate, requireRole('admin'), async (req, res) => {
        const { part_name, part_code, category, quantity, unit = 'pcs', minimum_stock = 10 } = req.body;

        if (!part_name || !part_code || !category || quantity === undefined) {
            return res.status(400).json({ success: false, error: 'part_name, part_code, category and quantity are required.' });
        }

        try {
            const exists = await pool.query('SELECT id FROM inventory WHERE part_code = $1 LIMIT 1', [part_code]);
            if (exists.rowCount > 0) {
                return res.status(409).json({ success: false, error: `Part code ${part_code} already exists.` });
            }

            const result = await pool.query(
                `INSERT INTO inventory (part_name, part_code, category, quantity, unit, minimum_stock)
                 VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
                [part_name, part_code, category, parseInt(quantity, 10), unit, parseInt(minimum_stock, 10)]
            );

            return res.status(201).json({ success: true, item: result.rows[0] });
        } catch (err) {
            console.error('Create inventory item error:', err);
            return res.status(500).json({ success: false, error: 'Database server error' });
        }
    });

    // 3. Edit inventory item (Admin only)
    router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
        const { id } = req.params;
        const { part_name, part_code, category, quantity, unit, minimum_stock } = req.body;

        try {
            const exists = await pool.query('SELECT * FROM inventory WHERE id = $1 LIMIT 1', [id]);
            if (exists.rowCount === 0) {
                return res.status(404).json({ success: false, error: 'Inventory item not found.' });
            }

            if (part_code) {
                const codeConflict = await pool.query('SELECT id FROM inventory WHERE part_code = $1 AND id <> $2 LIMIT 1', [part_code, id]);
                if (codeConflict.rowCount > 0) {
                    return res.status(409).json({ success: false, error: `Part code ${part_code} is already in use by another item.` });
                }
            }

            const current = exists.rows[0];
            const updatedName = part_name !== undefined ? part_name : current.part_name;
            const updatedCode = part_code !== undefined ? part_code : current.part_code;
            const updatedCategory = category !== undefined ? category : current.category;
            const updatedQty = quantity !== undefined ? parseInt(quantity, 10) : current.quantity;
            const updatedUnit = unit !== undefined ? unit : current.unit;
            const updatedMinStock = minimum_stock !== undefined ? parseInt(minimum_stock, 10) : current.minimum_stock;

            const result = await pool.query(
                `UPDATE inventory 
                 SET part_name = $1, part_code = $2, category = $3, quantity = $4, unit = $5, minimum_stock = $6, updated_at = NOW()
                 WHERE id = $7 RETURNING *`,
                [updatedName, updatedCode, updatedCategory, updatedQty, updatedUnit, updatedMinStock, id]
            );

            return res.json({ success: true, item: result.rows[0] });
        } catch (err) {
            console.error('Update inventory item error:', err);
            return res.status(500).json({ success: false, error: 'Database server error' });
        }
    });

    // 4. Delete inventory item (Admin only)
    router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
        const { id } = req.params;

        try {
            const result = await pool.query('DELETE FROM inventory WHERE id = $1 RETURNING *', [id]);
            if (result.rowCount === 0) {
                return res.status(404).json({ success: false, error: 'Inventory item not found.' });
            }
            return res.json({ success: true, message: 'Item deleted from inventory successfully.', item: result.rows[0] });
        } catch (err) {
            console.error('Delete inventory item error:', err);
            return res.status(500).json({ success: false, error: 'Database server error' });
        }
    });

    return router;
};
