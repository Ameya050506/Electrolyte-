const fs = require('fs');
const ManufacturingDataImporter = require('../services/dataImporter');

/**
 * Data Handlers
 * Contains all handler functions for data-related endpoints
 */

class DataHandlers {
    constructor(pool, upload) {
        this.pool = pool;
        this.upload = upload;
        this.importer = new ManufacturingDataImporter(pool);
    }

    /**
     * GET /api/data
     * Retrieves manufacturing data by serial number
     */
    getDataBySerialNumber = async (req, res) => {
        const startTime = Date.now();
        const { serialNumber, clientLotNo } = req.query;

        if (!serialNumber || serialNumber.trim() === '') {
            return res.status(400).json({
                success: false,
                error: 'Serial Number is required'
            });
        }

        if (!clientLotNo || clientLotNo.trim() === '') {
            return res.status(400).json({
                success: false,
                error: 'Client Lot No is required'
            });
        }

        try {
            const query = `
                SELECT 
                     pcb_sr_no, client_lot_no, part_code, version , model , analysis , component_change
                FROM manufacturing_data 
                WHERE pcb_sr_no = $1 AND client_lot_no = $2
                LIMIT 1
            `;

            const result = await this.pool.query(query, [serialNumber.trim(), clientLotNo.trim()]);
            const queryTime = Date.now() - startTime;

            if (result.rows.length > 0) {
                const dbData = result.rows[0];

                const responseData = {
                    "Version": dbData.version || '',
                    "Model Type": dbData.model || '',
                    "PCB Sr No": dbData.pcb_sr_no || '',
                    "Client Lot No": dbData.client_lot_no || '',
                    "Part Code": dbData.part_code || '',
                    "Analysis": dbData.analysis || '',
                    "Component Change": dbData.component_change || ''
                };

                res.json(responseData);
                console.log(`✅ Found record for Serial Number: ${serialNumber} (${queryTime}ms)`);
            } else {
                res.status(404).json({
                    success: false,
                    message: `No record found for Serial Number: ${serialNumber} and Client Lot No: ${clientLotNo}`,
                    queryTime: queryTime
                });
                console.log(`⚠️  No record found for Serial Number: ${serialNumber} and Client Lot No: ${clientLotNo}`);
            }
        } catch (error) {
            console.error('❌ Database Error:', error);
            res.status(500).json({
                success: false,
                error: 'Database error occurred',
                message: error.message
            });
        }
    }

    /**
     * POST /api/upload
     * Handles Excel file uploads for batch data import
     */
    uploadFiles = async (req, res) => {
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: "No files uploaded" });
        }

        const startTime = Date.now();
        const results = [];
        const errors = [];

        console.log(`\n📨 Received batch request: ${req.files.length} files`);

        for (const file of req.files) {
            try {
                console.log(`  👉 Processing: ${file.originalname}`);

                const count = await this.importer.processSingleFile(file.path);

                results.push({
                    fileName: file.originalname,
                    status: "Success",
                    recordsInserted: count
                });

                fs.unlinkSync(file.path);

            } catch (err) {
                console.error(`  ❌ Failed: ${file.originalname} - ${err.message}`);

                errors.push({
                    fileName: file.originalname,
                    status: "Failed",
                    error: err.message
                });

                if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
            }
        }

        const duration = (Date.now() - startTime) / 1000;
        const hasErrors = errors.length > 0;
        const httpStatus = (results.length === 0 && hasErrors) ? 400 : 200;

        res.status(httpStatus).json({
            success: !hasErrors,
            summary: {
                totalFiles: req.files.length,
                successful: results.length,
                failed: errors.length,
                timeTakenSeconds: duration
            },
            details: [...results, ...errors]
        });
    }
}

module.exports = DataHandlers;
