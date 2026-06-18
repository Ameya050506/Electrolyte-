const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const xlsx = require('xlsx');

module.exports = (pool) => {
    const router = express.Router();

    const uploadDir = path.join(__dirname, '..', 'uploads');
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
        return String(header)
            .trim()
            .toLowerCase()
            .replace(/[._-]/g, ' ')
            .replace(/\s+/g, ' ');
    };

    const cleanValue = (value) => {
        if (value === undefined || value === null) return '';
        return String(value).trim();
    };

    const toNull = (value) => (value === undefined || value === null || value === '' ? null : value);

    const excelDateToISO = (excelDate) => {
        if (excelDate === undefined || excelDate === null || excelDate === '') return null;

        if (typeof excelDate === 'string') {
            const parsed = new Date(excelDate);
            if (!Number.isNaN(parsed.getTime())) {
                return parsed.toISOString().split('T')[0];
            }
            return null;
        }

        if (typeof excelDate === 'number') {
            const parsed = xlsx.SSF.parse_date_code(excelDate);
            if (!parsed) return null;
            const year = String(parsed.y).padStart(4, '0');
            const month = String(parsed.m).padStart(2, '0');
            const day = String(parsed.d).padStart(2, '0');
            return `${year}-${month}-${day}`;
        }

        return null;
    };

    const resolveHeaderMap = (headers) => {
        const normalizedMap = new Map();
        headers.forEach((header) => {
            normalizedMap.set(normalizeHeader(header), header);
        });

        const expected = {
            clientLotNo: ['lot no', 'lot no.'],
            serialNumber: ['pcb sr no', 'pcb sr no.', 'pcb sr no', 'pcb sr no.', 'pcb_sr_no'],
            debugBy: ['debug by', 'debug_by', 'qc fail eng name', 'qc fail eng name.', 'qc_fail_eng_name'],
            qcBy: ['qc by', 'qc_by'],
            qcFailDate: ['qc fail date', 'qc fail date.', 'qc_fail_date']
        };

        const mappedHeaders = {};
        const missing = [];

        for (const [field, variants] of Object.entries(expected)) {
            let matchedHeader = null;
            for (const variant of variants) {
                const normalizedVariant = normalizeHeader(variant);
                if (normalizedMap.has(normalizedVariant)) {
                    matchedHeader = normalizedMap.get(normalizedVariant);
                    break;
                }
            }

            if (!matchedHeader) {
                missing.push(variants[0]);
            } else {
                mappedHeaders[field] = matchedHeader;
            }
        }

        return { mappedHeaders, missing };
    };

    router.post('/:serialNumber', async (req, res, next) => {
        if (String(req.params.serialNumber || '').toLowerCase() === 'bulk-upload') {
            return next();
        }

        const serialNumber = req.params.serialNumber || req.body.serial_no;
        const data = req.body || {};
        const clientLotNo = data.client_lot_no;

        if (!serialNumber) {
            return res.status(400).json({ error: 'Serial Number is required' });
        }

        if (!clientLotNo) {
            return res.status(400).json({ error: 'Client Lot No is required' });
        }

        try {
            const query = `
                UPDATE manufacturing_data
                SET
                    qc_fail_eng_name = $2,
                    qc_by = $3,
                    qc_fail_date = $4,
                    updated_at = NOW()
                WHERE pcb_sr_no = $1 AND client_lot_no = $5
                RETURNING *;
            `;
            const params = [
                serialNumber,
                toNull(data.debug_by || data.qc_fail_eng_name),
                toNull(data.qc_by),
                toNull(data.qc_fail_date),
                toNull(clientLotNo)
            ];

            const result = await pool.query(query, params);

            if (result.rows.length === 0) {
                return res.status(404).json({ error: 'PCB Serial Number not found' });
            }

            return res.status(200).json({
                success: true,
                message: 'QC Fail data saved successfully',
                data: result.rows[0]
            });
        } catch (error) {
            console.error('QC fail save error:', error);
            return res.status(500).json({ error: 'Database error' });
        }
    });

    router.post('/bulk-upload', upload.single('file'), async (req, res) => {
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
                const sourceRow = rows[index];
                const rowNumber = index + 2;

                const serialNumber = cleanValue(sourceRow[mappedHeaders.serialNumber]);
                const clientLotNo = cleanValue(sourceRow[mappedHeaders.clientLotNo]);
                const debugBy = cleanValue(sourceRow[mappedHeaders.debugBy]);
                const qcBy = cleanValue(sourceRow[mappedHeaders.qcBy]);
                const qcFailDateRaw = sourceRow[mappedHeaders.qcFailDate];
                const qcFailDate = excelDateToISO(qcFailDateRaw);

                if (!serialNumber || !clientLotNo || !debugBy || !qcBy || !qcFailDate) {
                    failed.push({
                        rowNumber,
                        pcb_sr_no: serialNumber,
                        lot_no: clientLotNo,
                        debug_by: debugBy,
                        qc_by: qcBy,
                        qc_fail_date: qcFailDateRaw,
                        message: 'Missing or invalid required values'
                    });
                    continue;
                }

                try {
                    const query = `
                        UPDATE manufacturing_data
                        SET
                            qc_fail_eng_name = $2,
                            qc_by = $3,
                            qc_fail_date = $4,
                            updated_at = NOW()
                        WHERE pcb_sr_no = $1 AND client_lot_no = $5
                        RETURNING *;
                    `;
                    const params = [serialNumber, debugBy, qcBy, qcFailDate, clientLotNo];
                    const result = await pool.query(query, params);

                    if (result.rows.length === 0) {
                        failed.push({
                            rowNumber,
                            pcb_sr_no: serialNumber,
                            lot_no: clientLotNo,
                            debug_by: debugBy,
                            qc_by: qcBy,
                            qc_fail_date: qcFailDate,
                            message: 'PCB Serial Number and Lot no. combination not found'
                        });
                        continue;
                    }

                    successful.push({
                        rowNumber,
                        pcb_sr_no: serialNumber,
                        lot_no: clientLotNo,
                        debug_by: debugBy,
                        qc_by: qcBy,
                        qc_fail_date: qcFailDate
                    });
                } catch (error) {
                    failed.push({
                        rowNumber,
                        pcb_sr_no: serialNumber,
                        lot_no: clientLotNo,
                        debug_by: debugBy,
                        qc_by: qcBy,
                        qc_fail_date: qcFailDate,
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
            console.error('QC Fail bulk upload error:', error);
            return res.status(500).json({
                success: false,
                message: 'Error processing QC Fail bulk upload',
                error: error.message
            });
        } finally {
            if (uploadedFilePath && fs.existsSync(uploadedFilePath)) {
                fs.unlinkSync(uploadedFilePath);
            }
        }
    });

    return router;
};
