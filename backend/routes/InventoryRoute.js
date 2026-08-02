const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');

module.exports = (pool) => {
    const router = express.Router();

    // 1. Get all inventory items (accessible by both Admin and Electrician/User)
    router.get('/', authenticate, async (req, res) => {
        try {
            const { search } = req.query;
            let query = `
                SELECT 
                    i.uid, 
                    c.description as part_name, 
                    i.uid as part_code, 
                    CASE 
                        WHEN c.description ILIKE '%capacitor%' THEN 'Capacitor'
                        WHEN c.description ILIKE '%resistor%' OR c.description ILIKE '%Ω%' THEN 'Resistor'
                        WHEN c.description ILIKE '%ic%' OR c.description ILIKE '%driver%' OR c.description ILIKE '%microcontroller%' THEN 'IC'
                        WHEN c.description ILIKE '%led%' THEN 'LED'
                        ELSE 'Other'
                    END as category,
                    i.available_quantity as quantity, 
                    'pcs' as unit, 
                    i.minimum_quantity as minimum_stock,
                    c.make,
                    c.manufacturer,
                    c.active
                FROM inventory i
                JOIN master_components c ON i.uid = c.uid
            `;
            const params = [];
            const conditions = [];

            if (search) {
                params.push(`%${search}%`);
                conditions.push(`(c.description ILIKE $${params.length} OR i.uid ILIKE $${params.length})`);
            }

            if (conditions.length > 0) {
                query += ' WHERE ' + conditions.join(' AND ');
            }

            query += ' ORDER BY c.description ASC';

            const result = await pool.query(query, params);
            
            // Map return values to include 'id' so react lists don't complain
            const inventory = result.rows.map(row => ({
                id: row.uid,
                ...row
            }));

            return res.json({ success: true, inventory });
        } catch (err) {
            console.error('Fetch inventory error:', err);
            return res.status(500).json({ success: false, error: 'Database server error' });
        }
    });

    // 2. Add a new inventory item (Admin only)
    router.post('/', authenticate, requireRole('admin'), async (req, res) => {
        const { uid, part_name, description, make, manufacturer, quantity, minimum_stock = 10 } = req.body;
        const finalDesc = description || part_name;
        const finalUid = uid || req.body.part_code;

        if (!finalUid || !finalDesc || quantity === undefined) {
            return res.status(400).json({ success: false, error: 'part_code/uid, part_name/description and quantity are required.' });
        }

        try {
            const client = await pool.connect();
            try {
                await client.query('BEGIN');

                // Upsert component
                await client.query(`
                    INSERT INTO master_components (uid, description, make, manufacturer, active)
                    VALUES ($1, $2, $3, $4, TRUE)
                    ON CONFLICT (uid) 
                    DO UPDATE SET description = EXCLUDED.description, make = EXCLUDED.make, manufacturer = EXCLUDED.manufacturer, active = TRUE
                `, [finalUid, finalDesc, make || null, manufacturer || null]);

                // Upsert inventory
                const result = await client.query(`
                    INSERT INTO inventory (uid, available_quantity, minimum_quantity)
                    VALUES ($1, $2, $3)
                    ON CONFLICT (uid) 
                    DO UPDATE SET 
                        available_quantity = EXCLUDED.available_quantity,
                        minimum_quantity = EXCLUDED.minimum_quantity
                    RETURNING *
                `, [finalUid, parseInt(quantity, 10), parseInt(minimum_stock, 10)]);

                await client.query('COMMIT');

                return res.status(201).json({ 
                    success: true, 
                    item: {
                        id: result.rows[0].uid,
                        part_name: finalDesc,
                        part_code: result.rows[0].uid,
                        category: 'Other',
                        quantity: result.rows[0].available_quantity,
                        unit: 'pcs',
                        minimum_stock: result.rows[0].minimum_quantity,
                        make: make || null,
                        manufacturer: manufacturer || null
                    } 
                });
            } catch (err) {
                await client.query('ROLLBACK');
                throw err;
            } finally {
                client.release();
            }
        } catch (err) {
            console.error('Create inventory item error:', err);
            return res.status(500).json({ success: false, error: 'Database server error' });
        }
    });

    // 3. Edit inventory item (Admin only)
    router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
        const { id } = req.params; // represents the uid
        const { part_name, description, make, manufacturer, quantity, minimum_stock } = req.body;
        const finalDesc = description || part_name;

        try {
            const client = await pool.connect();
            try {
                await client.query('BEGIN');

                const exists = await client.query('SELECT uid FROM inventory WHERE uid = $1', [id]);
                if (exists.rowCount === 0) {
                    await client.query('ROLLBACK');
                    return res.status(404).json({ success: false, error: 'Inventory item not found.' });
                }

                if (finalDesc !== undefined || make !== undefined || manufacturer !== undefined) {
                    const currentComp = await client.query('SELECT * FROM master_components WHERE uid = $1', [id]);
                    const descVal = finalDesc !== undefined ? finalDesc : currentComp.rows[0].description;
                    const makeVal = make !== undefined ? make : currentComp.rows[0].make;
                    const mfgVal = manufacturer !== undefined ? manufacturer : currentComp.rows[0].manufacturer;

                    await client.query(`
                        UPDATE master_components
                        SET description = $1, make = $2, manufacturer = $3
                        WHERE uid = $4
                    `, [descVal, makeVal, mfgVal, id]);
                }

                const currentInv = await client.query('SELECT * FROM inventory WHERE uid = $1', [id]);
                const qtyVal = quantity !== undefined ? parseInt(quantity, 10) : currentInv.rows[0].available_quantity;
                const minVal = minimum_stock !== undefined ? parseInt(minimum_stock, 10) : currentInv.rows[0].minimum_quantity;

                const result = await client.query(`
                    UPDATE inventory
                    SET available_quantity = $1, minimum_quantity = $2, last_updated = NOW()
                    WHERE uid = $3
                    RETURNING *
                `, [qtyVal, minVal, id]);

                await client.query('COMMIT');

                return res.json({
                    success: true,
                    item: {
                        id: result.rows[0].uid,
                        part_name: finalDesc || id,
                        part_code: result.rows[0].uid,
                        category: 'Other',
                        quantity: result.rows[0].available_quantity,
                        unit: 'pcs',
                        minimum_stock: result.rows[0].minimum_quantity
                    }
                });
            } catch (err) {
                await client.query('ROLLBACK');
                throw err;
            } finally {
                client.release();
            }
        } catch (err) {
            console.error('Update inventory item error:', err);
            return res.status(500).json({ success: false, error: 'Database server error' });
        }
    });

    // 4. Delete inventory item (Admin only)
    router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
        const { id } = req.params; // represents the uid

        try {
            const result = await pool.query('DELETE FROM inventory WHERE uid = $1 RETURNING *', [id]);
            if (result.rowCount === 0) {
                return res.status(404).json({ success: false, error: 'Inventory item not found.' });
            }
            return res.json({ success: true, message: 'Item deleted from inventory successfully.', item: { id: result.rows[0].uid } });
        } catch (err) {
            console.error('Delete inventory item error:', err);
            return res.status(500).json({ success: false, error: 'Database server error' });
        }
    });

    return router;
};
