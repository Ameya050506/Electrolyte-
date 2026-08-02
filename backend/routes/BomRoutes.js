const express = require('express');
const multer = require('multer');
const xlsx = require('xlsx');
const fs = require('fs');
const path = require('path');
const { authenticate, requireRole } = require('../middleware/auth');

// Configure multer for temporary file uploads
const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}
const upload = multer({
    dest: uploadDir,
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        if (ext !== '.xlsx') {
            return cb(new Error('Only .xlsx Excel files are supported!'), false);
        }
        cb(null, true);
    }
});

module.exports = (pool) => {
    const router = express.Router();

    /**
     * POST /api/master-bom/upload
     * Accepts Excel files, runs validations, and imports BOM to PostgreSQL
     */
    router.post('/upload', authenticate, requireRole('admin'), upload.single('file'), async (req, res) => {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded or invalid format. Please upload an .xlsx file.' });
        }

        const filePath = req.file.path;
        const dryRun = req.query.dryRun === 'true';

        try {
            // Read Excel workbook
            const workbook = xlsx.readFile(filePath);
            const sheetName = workbook.SheetNames.find(name => name.trim().toLowerCase() === 'master list');

            if (!sheetName) {
                fs.unlinkSync(filePath);
                return res.status(400).json({ success: false, error: 'Sheet named "Master List" not found in the uploaded file.' });
            }

            const sheet = workbook.Sheets[sheetName];
            const rawRows = xlsx.utils.sheet_to_json(sheet, { defval: null });

            // 1. Column presence validation (Phase 4)
            if (rawRows.length === 0) {
                fs.unlinkSync(filePath);
                return res.status(400).json({ success: false, error: 'The Master List sheet is empty.' });
            }

            const sampleRow = rawRows[0];
            const keys = Object.keys(sampleRow).map(k => k.trim());
            const requiredCols = ['UID', 'PART CODE', 'LOCATION', 'DISCRIPTION'];
            
            // Check if all required columns exist (supporting both DISCRIPTION and DESCRIPTION)
            const getColName = (standard) => {
                if (standard === 'DISCRIPTION') {
                    return keys.find(k => k.toLowerCase() === 'discription' || k.toLowerCase() === 'description') || 'DISCRIPTION';
                }
                return keys.find(k => k.toLowerCase() === standard.toLowerCase()) || standard;
            };

            const missingCols = [];
            requiredCols.forEach(col => {
                const exists = keys.some(k => k.toLowerCase() === col.toLowerCase() || (col === 'DISCRIPTION' && k.toLowerCase() === 'description'));
                if (!exists) missingCols.push(col);
            });

            if (missingCols.length > 0) {
                fs.unlinkSync(filePath);
                return res.status(400).json({ 
                    success: false, 
                    error: `Missing required columns: ${missingCols.join(', ')}` 
                });
            }

            const uidKey = getColName('UID');
            const newPartCodeKey = getColName('NEW PART CODE') || 'NEW PART CODE';
            const partCodeKey = getColName('PART CODE');
            const locationKey = getColName('LOCATION');
            const descKey = getColName('DISCRIPTION');
            const makeKey = getColName('MAKE') || 'MAKE';
            const mfgKey = getColName('MANUFACTURE') || 'MANUFACTURE';
            const boardKey = getColName('BOARD') || 'BOARD';

            // 2. Row level validations (Phase 4)
            const validationErrors = [];
            const newPartCodesSeen = new Set();
            const validRows = [];
            let skippedCount = 0;

            rawRows.forEach((row, index) => {
                const rowNum = index + 2; // Excel row number (1-based, and row 0 is header)
                
                const uid = row[uidKey] ? row[uidKey].toString().trim() : null;
                const newPartCode = row[newPartCodeKey] ? row[newPartCodeKey].toString().trim() : null;
                const partCode = row[partCodeKey] ? row[partCodeKey].toString().trim() : null;
                const location = row[locationKey] ? row[locationKey].toString().trim() : null;
                const description = row[descKey] ? row[descKey].toString().trim() : null;

                // Validate values
                if (!uid) {
                    validationErrors.push({ rowNum, error: `Missing UID` });
                    skippedCount++;
                    return;
                }
                if (!partCode) {
                    validationErrors.push({ rowNum, error: `Missing PART CODE` });
                    skippedCount++;
                    return;
                }
                if (!location) {
                    validationErrors.push({ rowNum, error: `Missing LOCATION` });
                    skippedCount++;
                    return;
                }
                if (!description) {
                    validationErrors.push({ rowNum, error: `Missing DESCRIPTION` });
                    skippedCount++;
                    return;
                }

                // Check for duplicate NEW PART CODE in sheet
                if (newPartCode) {
                    if (newPartCodesSeen.has(newPartCode)) {
                        validationErrors.push({ rowNum, error: `Duplicate NEW PART CODE: ${newPartCode}` });
                        skippedCount++;
                        return;
                    }
                    newPartCodesSeen.add(newPartCode);
                }

                validRows.push({
                    uid,
                    newPartCode: newPartCode || `MAPPED-${partCode}-${location}`,
                    partCode,
                    location,
                    description,
                    make: row[makeKey] ? row[makeKey].toString().trim() : null,
                    manufacturer: row[mfgKey] ? row[mfgKey].toString().trim() : null,
                    board: row[boardKey] ? row[boardKey].toString().trim() : 'Unknown Board'
                });
            });

            // If dry-run, we just return the counts and errors without db writing
            if (dryRun) {
                fs.unlinkSync(filePath);
                return res.json({
                    success: true,
                    dryRun: true,
                    summary: {
                        totalRows: rawRows.length,
                        validRows: validRows.length,
                        errorsCount: validationErrors.length,
                        skippedCount
                    },
                    errors: validationErrors
                });
            }

            // 3. Database Import Transaction (Phase 3 & 5)
            const client = await pool.connect();
            let importedCount = 0;
            let updatedCount = 0;

            try {
                await client.query('BEGIN');

                const uidsInImport = [];

                for (const row of validRows) {
                    uidsInImport.push(row.uid);

                    // A. Upsert Board
                    await client.query(`
                        INSERT INTO pcb_boards (part_code, board)
                        VALUES ($1, $2)
                        ON CONFLICT (part_code) DO UPDATE SET board = EXCLUDED.board
                    `, [row.partCode, row.board]);

                    // B. Upsert Component
                    const compRes = await client.query(`
                        INSERT INTO master_components (uid, description, make, manufacturer, active)
                        VALUES ($1, $2, $3, $4, TRUE)
                        ON CONFLICT (uid) 
                        DO UPDATE SET 
                            description = EXCLUDED.description,
                            make = COALESCE(EXCLUDED.make, master_components.make),
                            manufacturer = COALESCE(EXCLUDED.manufacturer, master_components.manufacturer),
                            active = TRUE
                        RETURNING (xmin = 0) as is_insert
                    `, [row.uid, row.description, row.make, row.manufacturer]);

                    // C. Upsert Mapping
                    const mapRes = await client.query(`
                        INSERT INTO pcb_component_mapping (new_part_code, part_code, location, uid)
                        VALUES ($1, $2, $3, $4)
                        ON CONFLICT (new_part_code)
                        DO UPDATE SET
                            part_code = EXCLUDED.part_code,
                            location = EXCLUDED.location,
                            uid = EXCLUDED.uid
                        RETURNING (xmin = 0) as is_insert
                    `, [row.newPartCode, row.partCode, row.location, row.uid]);

                    // D. Ensure inventory record exists (do not overwrite quantities!)
                    await client.query(`
                        INSERT INTO inventory (uid, available_quantity, minimum_quantity)
                        VALUES ($1, 0, 10)
                        ON CONFLICT (uid) DO NOTHING
                    `, [row.uid]);

                    // Track stats
                    if (compRes.rows[0]?.is_insert || mapRes.rows[0]?.is_insert) {
                        importedCount++;
                    } else {
                        updatedCount++;
                    }
                }

                // Phase 9: Sync and Mark missing UIDs as inactive
                if (uidsInImport.length > 0) {
                    await client.query(`
                        UPDATE master_components 
                        SET active = FALSE 
                        WHERE uid NOT IN (SELECT unnest($1::VARCHAR[]))
                    `, [uidsInImport]);
                }

                // Record import history
                await client.query(`
                    INSERT INTO bom_imports (filename, total_rows, imported, updated, skipped, errors, status)
                    VALUES ($1, $2, $3, $4, $5, $6, $7)
                `, [
                    req.file.originalname, 
                    rawRows.length, 
                    importedCount, 
                    updatedCount, 
                    skippedCount, 
                    validationErrors.length > 0 ? JSON.stringify(validationErrors.slice(0, 100)) : null,
                    'Success'
                ]);

                await client.query('COMMIT');

                fs.unlinkSync(filePath);

                res.json({
                    success: true,
                    dryRun: false,
                    summary: {
                        totalRows: rawRows.length,
                        imported: importedCount,
                        updated: updatedCount,
                        skipped: skippedCount,
                        errorsCount: validationErrors.length
                    },
                    errors: validationErrors
                });

            } catch (err) {
                await client.query('ROLLBACK');
                throw err;
            } finally {
                client.release();
            }

        } catch (error) {
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
            console.error('Master BOM Import Failed:', error);
            res.status(500).json({ success: false, error: 'Server database error during import.', details: error.message });
        }
    });

    /**
     * GET /api/master-bom/imports
     * Lists history of all imports
     */
    router.get('/imports', authenticate, requireRole('admin'), async (req, res) => {
        try {
            const result = await pool.query('SELECT * FROM bom_imports ORDER BY import_date DESC LIMIT 50');
            res.json({ success: true, imports: result.rows });
        } catch (error) {
            console.error(error);
            res.status(500).json({ success: false, error: 'Database query error.' });
        }
    });

    /**
     * GET /api/master-bom/last-import
     * Fetches details of the latest import log
     */
    router.get('/last-import', authenticate, requireRole('admin'), async (req, res) => {
        try {
            const result = await pool.query('SELECT * FROM bom_imports ORDER BY import_date DESC LIMIT 1');
            res.json({ success: true, lastImport: result.rows[0] || null });
        } catch (error) {
            console.error(error);
            res.status(500).json({ success: false, error: 'Database query error.' });
        }
    });

    /**
     * GET /api/master-bom/lookup
     * Look up component details based on PCB Part Code and Location
     * (Phase 7: Consumption Flow component lookup)
     */
    router.get('/lookup', authenticate, async (req, res) => {
        const { partCode, location } = req.query;

        if (!partCode || !location) {
            return res.status(400).json({ success: false, error: 'partCode and location are required parameters.' });
        }

        try {
            const query = `
                SELECT 
                    m.new_part_code, m.part_code, m.location, m.uid,
                    c.description, c.make, c.manufacturer, c.active,
                    COALESCE(i.available_quantity, 0) as available_quantity,
                    COALESCE(i.minimum_quantity, 10) as minimum_quantity
                FROM pcb_component_mapping m
                JOIN master_components c ON m.uid = c.uid
                LEFT JOIN inventory i ON c.uid = i.uid
                WHERE m.part_code = $1 AND UPPER(m.location) = UPPER($2)
                LIMIT 1
            `;

            const result = await pool.query(query, [partCode.trim(), location.trim()]);

            if (result.rows.length === 0) {
                return res.status(404).json({ 
                    success: false, 
                    error: `No component mapping found for PCB: ${partCode} at Location: ${location}` 
                });
            }

            res.json({ success: true, component: result.rows[0] });
        } catch (error) {
            console.error('BOM lookup query error:', error);
            res.status(500).json({ success: false, error: 'Database query error.' });
        }
    });

    /**
     * GET /api/master-bom/boards
     * Lists all registered PCB boards (for dropdown selection)
     */
    router.get('/boards', authenticate, async (req, res) => {
        try {
            const result = await pool.query('SELECT part_code, board FROM pcb_boards ORDER BY board ASC');
            res.json({ success: true, boards: result.rows });
        } catch (error) {
            console.error('Fetch pcb boards error:', error);
            res.status(500).json({ success: false, error: 'Database query error.' });
        }
    });

    return router;
};
