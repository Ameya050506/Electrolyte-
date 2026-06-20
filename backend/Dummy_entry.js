const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const xlsx = require('xlsx');
const { authenticate, requireRole } = require('./middleware/auth');

module.exports = (pool) => {
    const router = express.Router();
    const uploadDir = path.join(__dirname, 'uploads');

    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
    }

    const upload = multer({
        storage: multer.diskStorage({
            destination: function (req, file, cb) {
                cb(null, uploadDir);
            },
            filename: function (req, file, cb) {
                cb(null, `${Date.now()}-${file.originalname}`);
            }
        })
    });

    const normalizeHeader = (header) => {
        if (!header) return '';
        return header
            .toString()
            .trim()
            .toLowerCase()
            .replace(/[._-]/g, ' ')
            .replace(/\s+/g, ' ');
    };

    const cleanValue = (value) => {
        if (value === undefined || value === null) return '';
        return String(value).trim();
    };

    const resolveHeaderMap = (headers) => {
        const headerIndexByNormalized = new Map();
        headers.forEach((header) => {
            headerIndexByNormalized.set(normalizeHeader(header), header);
        });

        const requiredColumns = {
            clientLotNo: ['lot no', 'lot no.'],
            partCode: ['part code'],
            dummyNo: ['dummy no', 'dummy no.'],
            pcbSrNo: ['pcb sr no', 'pcb sr no.', 'pcb sr no', 'pcb sr no.']
        };

        const mappedHeaders = {};
        const missing = [];

        for (const [field, possibleHeaders] of Object.entries(requiredColumns)) {
            let matchedHeader = null;

            for (const candidate of possibleHeaders) {
                const normalizedCandidate = normalizeHeader(candidate);
                if (headerIndexByNormalized.has(normalizedCandidate)) {
                    matchedHeader = headerIndexByNormalized.get(normalizedCandidate);
                    break;
                }
            }

            if (!matchedHeader) {
                missing.push(possibleHeaders[0]);
            } else {
                mappedHeaders[field] = matchedHeader;
            }
        }

        return { mappedHeaders, missing };
    };

    const updateSingleDummyMapping = async (client, { partCode, dummyNo, pcbSrNo, clientLotNo }) => {
        if (!partCode || !dummyNo || !pcbSrNo || !clientLotNo) {
            return {
                success: false,
                statusCode: 400,
                message: 'Missing required fields: partCode, dummyNo, pcbSrNo, clientLotNo'
            };
        }

        const trimmedPartCode = partCode.trim();
        const trimmedDummyNo = dummyNo.trim();
        const trimmedPcbSrNo = pcbSrNo.trim();
        const trimmedClientLotNo = clientLotNo.trim();

        const findQuery = `
            SELECT *
            FROM manufacturing_data 
            WHERE dummy_no = $1 
                AND part_code = $2 
                AND client_lot_no = $3
                AND pcb_sr_no IS NOT NULL
            LIMIT 1
        `;
        const findResult = await client.query(findQuery, [trimmedDummyNo, trimmedPartCode, trimmedClientLotNo]);

        if (findResult.rows.length === 0) {
            return {
                success: false,
                statusCode: 404,
                message: `No unassigned dummy record found with Dummy No '${trimmedDummyNo}', Part Code '${trimmedPartCode}' and Lot No '${trimmedClientLotNo}'`
            };
        }

        const checkExistingQuery = `
            SELECT pcb_sr_no 
            FROM manufacturing_data 
            WHERE pcb_sr_no = $1 AND client_lot_no = $2
        `;
        const existingResult = await client.query(checkExistingQuery, [trimmedPcbSrNo, trimmedClientLotNo]);

        if (existingResult.rows.length > 0) {
            return {
                success: false,
                statusCode: 400,
                message: `PCB Serial Number '${trimmedPcbSrNo}' already exists for Lot No '${trimmedClientLotNo}'`
            };
        }

        const updateQuery = `
            UPDATE manufacturing_data 
            SET pcb_sr_no = $1, updated_at = CURRENT_TIMESTAMP
            WHERE dummy_no = $2 AND part_code = $3 AND client_lot_no = $4
            RETURNING *
        `;
        const updateResult = await client.query(updateQuery, [trimmedPcbSrNo, trimmedDummyNo, trimmedPartCode, trimmedClientLotNo]);

        return {
            success: true,
            statusCode: 200,
            message: 'PCB Serial Number updated successfully',
            data: {
                partCode: updateResult.rows[0].part_code,
                dummyNo: updateResult.rows[0].dummy_no,
                pcbSrNo: updateResult.rows[0].pcb_sr_no,
                clientLotNo: updateResult.rows[0].client_lot_no,
                updatedAt: updateResult.rows[0].updated_at
            }
        };
    };

    /**
     * ===== GET /api/dummy/remaining =====
     * Fetch count of dummy serial numbers with length <= 12 characters
     */
    router.get('/remaining', async (req, res) => {
        try {
            const query = `
                SELECT 
                    part_code,
                    COUNT(*) as remaining
                FROM manufacturing_data
                WHERE dummy_no IS NOT NULL 
                    AND LENGTH(dummy_no) <= 12
                    AND pcb_sr_no LIKE 'DUMMY-%'
                GROUP BY part_code
                ORDER BY part_code ASC
            `;

            const result = await pool.query(query);

            res.status(200).json({
                success: true,
                message: 'Dummy remaining counts fetched successfully',
                data: result.rows.map(row => ({
                    part_code: row.part_code,
                    remaining: parseInt(row.remaining, 10)
                }))
            });
        } catch (error) {
            console.error('❌ Error fetching remaining dummy counts:', error.message);
            res.status(500).json({
                success: false,
                message: 'Error fetching dummy counts',
                error: error.message
            });
        }
    });

    /**
     * ===== POST /api/dummy/update-pcb =====
     * Update pcb_sr_no for a given dummy_no
     */
    router.post('/update-pcb', async (req, res) => {
        const client = await pool.connect();
        try {
            const { partCode, dummyNo, pcbSrNo, clientLotNo } = req.body;
            const result = await updateSingleDummyMapping(client, {
                partCode,
                dummyNo,
                pcbSrNo,
                clientLotNo
            });

            if (!result.success) {
                return res.status(result.statusCode).json({
                    success: false,
                    message: result.message
                });
            }

            console.log(`✅ Successfully updated: Dummy No: ${dummyNo}, Part Code: ${partCode}, PCB Sr No: ${pcbSrNo}`);

            res.status(200).json({
                success: true,
                message: result.message,
                data: result.data
            });

        } catch (error) {
            console.error('❌ Error updating PCB Sr No:', error.message);
            res.status(500).json({
                success: false,
                message: 'Error updating PCB Serial Number',
                error: error.message
            });
        } finally {
            client.release();
        }
    });

    /**
     * ===== POST /api/dummy/bulk-upload =====
     * Upload an Excel file and bulk update dummy mappings
     * Required columns: Lot no., Part Code, Dummy no., Pcb_sr_no
     */
    router.post('/bulk-upload', upload.single('file'), async (req, res) => {
        const client = await pool.connect();
        const uploadedFilePath = req.file?.path;

        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: 'No file uploaded. Please upload an Excel file.'
                });
            }

            const workbook = xlsx.readFile(req.file.path);
            const firstSheetName = workbook.SheetNames[0];

            if (!firstSheetName) {
                return res.status(400).json({
                    success: false,
                    message: 'Uploaded file has no sheets.'
                });
            }

            const rows = xlsx.utils.sheet_to_json(workbook.Sheets[firstSheetName], { defval: '' });

            if (!rows.length) {
                return res.status(400).json({
                    success: false,
                    message: 'Uploaded file is empty.'
                });
            }

            const { mappedHeaders, missing } = resolveHeaderMap(Object.keys(rows[0]));

            if (missing.length > 0) {
                return res.status(400).json({
                    success: false,
                    message: `Missing required column(s): ${missing.join(', ')}`
                });
            }

            const successful = [];
            const failed = [];

            for (let index = 0; index < rows.length; index++) {
                const excelRow = rows[index];
                const rowNumber = index + 2;

                const partCode = cleanValue(excelRow[mappedHeaders.partCode]);
                const dummyNo = cleanValue(excelRow[mappedHeaders.dummyNo]);
                const pcbSrNo = cleanValue(excelRow[mappedHeaders.pcbSrNo]);
                const clientLotNo = cleanValue(excelRow[mappedHeaders.clientLotNo]);

                if (!partCode || !dummyNo || !pcbSrNo || !clientLotNo) {
                    failed.push({
                        rowNumber,
                        partCode,
                        dummyNo,
                        pcbSrNo,
                        clientLotNo,
                        message: 'Missing one or more required values'
                    });
                    continue;
                }

                try {
                    const result = await updateSingleDummyMapping(client, {
                        partCode,
                        dummyNo,
                        pcbSrNo,
                        clientLotNo
                    });

                    if (!result.success) {
                        failed.push({
                            rowNumber,
                            partCode,
                            dummyNo,
                            pcbSrNo,
                            clientLotNo,
                            message: result.message
                        });
                        continue;
                    }

                    successful.push({
                        rowNumber,
                        partCode,
                        dummyNo,
                        pcbSrNo,
                        clientLotNo
                    });
                } catch (error) {
                    failed.push({
                        rowNumber,
                        partCode,
                        dummyNo,
                        pcbSrNo,
                        clientLotNo,
                        message: error.message
                    });
                }
            }

            return res.status(200).json({
                success: failed.length === 0,
                message: `Bulk upload processed: ${successful.length} successful, ${failed.length} failed`,
                summary: {
                    totalRows: rows.length,
                    successful: successful.length,
                    failed: failed.length
                },
                successful,
                failed
            });
        } catch (error) {
            console.error('❌ Error in dummy bulk upload:', error.message);
            return res.status(500).json({
                success: false,
                message: 'Error processing dummy bulk upload',
                error: error.message
            });
        } finally {
            if (uploadedFilePath && fs.existsSync(uploadedFilePath)) {
                fs.unlinkSync(uploadedFilePath);
            }
            client.release();
        }
    });

    /**
     * ===== POST /api/dummy/batch-update =====
     * Batch update multiple dummy-to-pcb mappings
     * Body: { matches: [{ partCode, dummyNo, pcbSrNo }, ...] }
     */
    router.post('/batch-update', async (req, res) => {
        const client = await pool.connect();
        try {
            const { matches } = req.body;

            if (!Array.isArray(matches) || matches.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid request: provide array of matches'
                });
            }

            await client.query('BEGIN'); // Start transaction

            const results = [];
            const errors = [];

            for (let i = 0; i < matches.length; i++) {
                const { partCode, dummyNo, pcbSrNo } = matches[i];

                // Validation
                if (!partCode || !dummyNo || !pcbSrNo) {
                    errors.push({
                        index: i,
                        message: 'Missing required fields'
                    });
                    continue;
                }

                try {
                    const findTargetQuery = `
                        SELECT client_lot_no
                        FROM manufacturing_data
                        WHERE dummy_no = $1 AND part_code = $2 AND pcb_sr_no LIKE 'DUMMY-%'
                        LIMIT 1
                    `;
                    const findTargetResult = await client.query(findTargetQuery, [dummyNo.trim(), partCode.trim()]);

                    if (findTargetResult.rows.length === 0) {
                        errors.push({
                            index: i,
                            dummyNo,
                            partCode,
                            message: `No unassigned dummy record found`
                        });
                        continue;
                    }

                    const targetLotNo = findTargetResult.rows[0].client_lot_no || 'NA';

                    const checkQuery = `
                        SELECT pcb_sr_no 
                        FROM manufacturing_data 
                        WHERE pcb_sr_no = $1 AND client_lot_no = $2
                    `;
                    const checkResult = await client.query(checkQuery, [pcbSrNo.trim(), targetLotNo]);

                    if (checkResult.rows.length > 0) {
                        errors.push({
                            index: i,
                            dummyNo,
                            pcbSrNo,
                            message: `PCB Serial Number '${pcbSrNo}' already exists for Lot No '${targetLotNo}'`
                        });
                        continue;
                    }

                    // Find and update the record and set dummy_no to NULL
                    const updateQuery = `
                        UPDATE manufacturing_data 
                        SET pcb_sr_no = $1, dummy_no = NULL, updated_at = CURRENT_TIMESTAMP
                        WHERE dummy_no = $2 AND part_code = $3 AND pcb_sr_no LIKE 'DUMMY-%' AND client_lot_no = $4
                        RETURNING *
                    `;
                    const updateResult = await client.query(updateQuery, [pcbSrNo.trim(), dummyNo.trim(), partCode.trim(), targetLotNo]);

                    if (updateResult.rows.length === 0) {
                        errors.push({
                            index: i,
                            dummyNo,
                            partCode,
                            message: `No unassigned dummy record found`
                        });
                        continue;
                    }

                    results.push({
                        index: i,
                        partCode,
                        dummyNo,
                        pcbSrNo,
                        status: 'success'
                    });

                } catch (err) {
                    errors.push({
                        index: i,
                        dummyNo,
                        message: err.message
                    });
                }
            }

            await client.query('COMMIT'); // Commit transaction

            console.log(`✅ Batch update completed: ${results.length} successful, ${errors.length} errors`);

            res.status(200).json({
                success: errors.length === 0,
                message: `Batch update completed: ${results.length} successful, ${errors.length} errors`,
                successful: results,
                failed: errors
            });

        } catch (error) {
            await client.query('ROLLBACK'); // Rollback on error
            console.error('❌ Error in batch update:', error.message);
            res.status(500).json({
                success: false,
                message: 'Error processing batch update',
                error: error.message
            });
        } finally {
            client.release();
        }
    });

    /**
     * ===== GET /api/dummy/verify =====
     * Verify if a dummy-pcb combination is valid (exists and unassigned)
     */
    router.get('/verify', async (req, res) => {
        try {
            const { dummyNo, partCode } = req.query;

            if (!dummyNo || !partCode) {
                return res.status(400).json({
                    success: false,
                    message: 'Missing query parameters: dummyNo, partCode'
                });
            }

            const query = `
                SELECT dummy_no, part_code, pcb_sr_no
                FROM manufacturing_data 
                WHERE dummy_no = $1 AND part_code = $2
                LIMIT 1
            `;
            const result = await pool.query(query, [dummyNo.trim(), partCode.trim()]);

            if (result.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: `Record not found for Dummy No '${dummyNo}' and Part Code '${partCode}'`
                });
            }

            const record = result.rows[0];

            res.status(200).json({
                success: true,
                message: 'Record verified',
                data: {
                    dummyNo: record.dummy_no,
                    partCode: record.part_code,
                    isAssigned: record.pcb_sr_no !== null,
                    pcbSrNo: record.pcb_sr_no
                }
            });

        } catch (error) {
            console.error('❌ Error verifying record:', error.message);
            res.status(500).json({
                success: false,
                message: 'Error verifying record',
                error: error.message
            });
        }
    });

    /**
     * ===== DELETE /api/dummy/reset-pcb =====
     * Reset pcb_sr_no for a given dummy_no (clear the assignment)
     * Body: { dummyNo, partCode }
     */
    router.delete('/reset-pcb', async (req, res) => {
        try {
            const { dummyNo, partCode } = req.body;

            if (!dummyNo || !partCode) {
                return res.status(400).json({
                    success: false,
                    message: 'Missing required fields: dummyNo, partCode'
                });
            }

            const updateQuery = `
                UPDATE manufacturing_data 
                SET pcb_sr_no = NULL, updated_at = CURRENT_TIMESTAMP
                WHERE dummy_no = $1 AND part_code = $2
                RETURNING *
            `;
            const result = await pool.query(updateQuery, [dummyNo.trim(), partCode.trim()]);

            if (result.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: `Record not found with Dummy No '${dummyNo}' and Part Code '${partCode}'`
                });
            }

            console.log(`✅ Reset successful: Dummy No: ${dummyNo}, Part Code: ${partCode}`);

            res.status(200).json({
                success: true,
                message: 'PCB Serial Number reset successfully',
                data: {
                    dummyNo: result.rows[0].dummy_no,
                    partCode: result.rows[0].part_code,
                    pcbSrNo: result.rows[0].pcb_sr_no
                }
            });

        } catch (error) {
            console.error('❌ Error resetting PCB Sr No:', error.message);
            res.status(500).json({
                success: false,
                message: 'Error resetting PCB Serial Number',
                error: error.message
            });
        }
    });

    /**
     * ===== POST /api/dummy/add =====
     * Insert a new dummy record into manufacturing_data (admin only)
     * Body: { dummyNo, partCode, clientLotNo, model, version }
     */
    router.post('/add', authenticate, requireRole('admin'), async (req, res) => {
        const { dummyNo, partCode, clientLotNo, model, version } = req.body;
        if (!dummyNo || !partCode) {
            return res.status(400).json({ success: false, error: 'Dummy No and Part Code are required.' });
        }
        
        try {
            const pcbSrNo = `DUMMY-${dummyNo.trim()}`;
            const lot = (clientLotNo || 'NA').trim();
            
            // Check if already exists in manufacturing_data by pcb_sr_no + client_lot_no
            const checkQuery = `SELECT pcb_sr_no FROM manufacturing_data WHERE pcb_sr_no = $1 AND client_lot_no = $2`;
            const checkRes = await pool.query(checkQuery, [pcbSrNo, lot]);
            if (checkRes.rows.length > 0) {
                return res.status(400).json({ success: false, error: `A record with PCB Serial '${pcbSrNo}' and Lot '${lot}' already exists.` });
            }

            const query = `
                INSERT INTO manufacturing_data (dummy_no, part_code, pcb_sr_no, client_lot_no, model, version, created_at, updated_at)
                VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
                RETURNING *
            `;
            const params = [
                dummyNo.trim(),
                partCode.trim(),
                pcbSrNo,
                lot,
                model ? model.trim() : null,
                version ? version.trim() : null
            ];
            
            const result = await pool.query(query, params);
            res.status(201).json({ success: true, message: 'Dummy record added successfully.', data: result.rows[0] });
        } catch (err) {
            console.error('Error inserting dummy record:', err);
            res.status(500).json({ success: false, error: 'Database error: ' + err.message });
        }
    });

    return router;
};
