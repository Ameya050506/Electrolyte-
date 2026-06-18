const express = require('express');
const xlsx = require('xlsx');
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');

module.exports = function createTestRouter(pool, upload) {
  const router = express.Router();
  const uploadsDir = path.join(__dirname, 'uploads');
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
  const fileUpload = upload || multer({ dest: uploadsDir });

  /**
   * Initialize permanent upload_barcodes table if it doesn't exist
   * Dropping and recreating to ensure schema matches requirements
   */
  async function ensureUploadTable() {
    try {
      // Drop first to ensure we have the correct schema with new columns
      await pool.query('DROP TABLE IF EXISTS upload_barcodes');

      await pool.query(`
        CREATE TABLE upload_barcodes (
          id BIGSERIAL PRIMARY KEY,
          upload_id UUID NOT NULL,
          pcb_barcode TEXT NOT NULL,
          final_testing_eng TEXT,
          final_testing_qc TEXT,
          packing_date TEXT,
          electrolyte_lot_no TEXT , 
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
      console.log('✅ upload_barcodes table ready with extended schema');
    } catch (err) {
      console.error('❌ Error creating upload_barcodes table:', err);
    }
  }

  // Initialize table on module load
  ensureUploadTable();

  /**
   * User uploads Excel → Extract pcb_barcode & update columns → Bulk insert to permanent table with uploadId
   * Returns: uploadId (for tracking) and rowsInserted
   */
  router.post('/upload', fileUpload.single('file'), async (req, res) => {
    let uploadId = null;

    try {
      if (!req.file) {
        return res.status(400).json({ success: false, error: 'Excel file is required as `file`' });
      }

      uploadId = uuidv4();

      const workbook = xlsx.readFile(req.file.path);
      const pkList = [];

      // Extract details from all sheets
      // Alias Mapping (Normalized: lowercase, no spaces/underscores)
      const COLUMN_ALIASES = {
        barcode: [
          'pcbbarcode', 'barcode', 'pcb', 'pcbsrno', 'pcbserialno', 'serialno', 'serialnumber', 'qrcode', 'srno',
          'barcodeno', 'pcbid'
        ],
        final_testing_eng: [
          'finaltestingeng', 'finaltestingengineer', 'testingeng', 'testingengineer', 'finaleng', 'engineer',
          'testedby', 'finaltestby', 'eng', 'finaltester'
        ],
        final_testing_qc: [
          'finaltestingqc', 'finalqc', 'testingqc', 'qc', 'qualitycheck', 'qcby', 'qcstatus', 'checkedby', 'verifiedby'
        ],
        packing_date: [
          'packingdate', 'packdate', 'dateofpacking', 'packingtime', 'dispatchdate'
        ],
        electrolyte_lot_no: [
          'electrolytelotno', 'electrolytelotno.', 'electrolytelotno', 'electrolyte lot no', 'electrolyte lot no.', 'electrolyte_lot_no', 'electrolyte_lot_no.'
        ]
      };

      // Extract details from all sheets
      for (const sheetName of workbook.SheetNames) {
        try {
          const raw = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: null });

          for (const row of raw) {
            let barcodeVal = null;
            let finalEng = null;
            let finalQc = null;
            let packDate = null;
            let electrolyteLotNo = null;

            // Normalize keys and find relevant columns
            for (const key of Object.keys(row)) {
              const normalized = key.toLowerCase().replace(/[\s_.]/g, '');
              const val = row[key] ? String(row[key]).trim() : null;

              // Helper to check aliases
              const isType = (type) => COLUMN_ALIASES[type].includes(normalized);

              if (isType('barcode')) {
                barcodeVal = val;
              } else if (isType('final_testing_eng')) {
                finalEng = val;
              } else if (isType('electrolyte_lot_no')) {
                electrolyteLotNo = val;
              }
              else if (isType('final_testing_qc')) {
                finalQc = val;
              } else if (isType('packing_date')) {
                // If it's a number (Excel serial date), convert it
                if (typeof row[key] === 'number') {
                  const excelEpoch = new Date(1899, 11, 30);
                  const dateObj = new Date(excelEpoch.getTime() + row[key] * 86400000);
                  packDate = dateObj.toISOString().split('T')[0];
                } else {
                  packDate = val;
                }
              }
            }

            // Only add if barcode exists
            if (barcodeVal && barcodeVal !== '') {
              pkList.push({
                barcode: barcodeVal,
                final_testing_eng: finalEng,
                final_testing_qc: finalQc,
                packing_date: packDate,
                electrolyte_lot_no: electrolyteLotNo
              });
            }
          }
        } catch (sheetErr) {
          console.warn(`⚠️  Failed to parse sheet "${sheetName}": ${sheetErr.message}`);
        }
      }

      // Cleanup file
      try {
        if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      } catch (_) { }

      if (pkList.length === 0) {
        return res.status(400).json({ success: false, error: 'No valid barcodes found in Excel file' });
      }

      // STEP 2: Bulk insert into table
      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        // Bulk insert in batches of 1000
        const BATCH_SIZE = 1000;
        for (let i = 0; i < pkList.length; i += BATCH_SIZE) {
          const batch = pkList.slice(i, i + BATCH_SIZE);
          const valueClauses = [];
          const params = [uploadId];
          let idx = 2;

          for (const item of batch) {
            valueClauses.push(`($1, $${idx}, $${idx + 1}, $${idx + 2}, $${idx + 3}, $${idx + 4})`);
            params.push(item.barcode, item.final_testing_eng, item.final_testing_qc, item.packing_date, item.electrolyte_lot_no);
            idx += 5;
          }

          const query = `
            INSERT INTO upload_barcodes 
            (upload_id, pcb_barcode, final_testing_eng, final_testing_qc, packing_date , electrolyte_lot_no) 
            VALUES ${valueClauses.join(', ')}
          `;
          await client.query(query, params);
        }

        await client.query('COMMIT');

        console.log(`✅ Uploaded ${pkList.length} rows with uploadId: ${uploadId}`);

        return res.json({
          success: true,
          uploadId,
          rowsInserted: pkList.length,
          message: 'Upload successful. Use uploadId to process results.'
        });
      } catch (err) {
        await client.query('ROLLBACK');
        console.error('❌ Error bulk inserting to permanent table:', err);
        return res.status(500).json({ success: false, error: 'Database error', message: err.message });
      } finally {
        client.release();
      }
    } catch (err) {
      console.error('❌ /api/test/upload error:', err);
      try {
        if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      } catch (_) { }
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  /**
   * STEP 3 & 4: UPDATE query + SELECT (LEFT JOIN) + Export to Excel
   * POST /process
   * 
   * Takes uploadId -> UPDATES manufacturing_data from upload_barcodes -> Returns all rows -> Streams Excel
   */
  router.post('/process', async (req, res) => {
    const { uploadId } = req.body;

    if (!uploadId) {
      return res.status(400).json({ success: false, error: 'uploadId is required' });
    }

    let outputFilePath = null;

    try {
      const client = await pool.connect();
      try {
        // STEP 3a: UPDATE manufacturing_data with new values where provided
        console.log(`🔄 Performing Bulk UPDATE for uploadId: ${uploadId}...`);

        await client.query(`
          UPDATE manufacturing_data AS m
          SET 
            final_testing_eng = COALESCE(u.final_testing_eng, m.final_testing_eng),
            final_testing_qc = COALESCE(u.final_testing_qc, m.final_testing_qc),
            packing_date = COALESCE(NULLIF(u.packing_date, '')::date, m.packing_date), 
            electrolyte_lot_no = COALESCE(u.electrolyte_lot_no, m.electrolyte_lot_no)
          FROM upload_barcodes AS u
          WHERE m.pcb_sr_no = u.pcb_barcode 
          AND u.upload_id = $1
          AND (
            u.final_testing_eng IS NOT NULL
            OR u.final_testing_qc IS NOT NULL
            OR u.packing_date IS NOT NULL
            OR u.electrolyte_lot_no IS NOT NULL
          );
        `, [uploadId]);

        console.log(`✅ Bulk UPDATE completed.`);

        // STEP 3b: THE QUERY (LEFT JOIN)
        // Get all input PKs from permanent table with manufacturing_data info; mark as 'Not Found' if no match
        const Query = `
          SELECT
            t.pcb_barcode AS "PCB_Barcode",
            COALESCE(m.pcb_sr_no, 'Not Found') AS "PCB_SR_NO",
            COALESCE(m.part_code , '') AS "Part_Code",
            COALESCE(m.version, '') AS "Version",
            COALESCE(m.model, '') AS "Model",
            COALESCE(m.electrolyte_lot_no , '') AS "Electrolyte_lot_No" ,
            COALESCE(m.client_lot_no , '' ) AS "RF_Lot_No" ,
            COALESCE(m.repair_date::text, '') AS "Repair_Date",
            COALESCE(m.ticket_no, '') AS "Ticket_No",
            COALESCE(m.wolin , '') AS "Line_Item_No.",
            COALESCE(m.customer_complaint , '') AS "Customer_Complaint",
            COALESCE(m.symptom , '') AS "Symptom",
            COALESCE(m.defect , '') AS "Defect",
            COALESCE(m.rf_observation , '') AS "RF_Observation",
            COALESCE(m.testing_field , '') AS "Testing",
            COALESCE(m.drv_mc_type , '') AS "DRV_MC_Type",
            COALESCE(m.failure_reason , '') AS "Failure_Reason",
            COALESCE(m.analysis , '') AS "Analysis",
            COALESCE(m.component_change , '') AS "Component_Change",
            COALESCE(m.status , '') AS "Status",
            COALESCE(m.ecn , '') AS "ECN",
            COALESCE(m.firmware_code , '') AS "Firmware_Code",
            COALESCE(m.packing_date::text, '') AS "Send_Date" 
          FROM upload_barcodes t
          LEFT JOIN manufacturing_data m ON t.pcb_barcode = m.pcb_sr_no
          WHERE t.upload_id = $1
          ORDER BY t.pcb_barcode ASC
        `;

        console.log(`📊 Executing LEFT JOIN query for uploadId: ${uploadId}...`);
        const queryResult = await client.query(Query, [uploadId]);
        const rows = queryResult.rows;

        console.log(`✅ Query returned ${rows.length} rows`);

        if (rows.length === 0) {
          return res.status(400).json({ success: false, error: 'No barcodes found for this uploadId' });
        }

        // STEP 4: Stream to Excel with conditional formatting
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Results');

        const dynamicHeaders = [
          'Entry-Date',
          'Month',
          'QTY',
          'Box-No',
          'Status',
          'Entry-Done-By',
          'Lot No.',
          'Handover to Service Store'
        ];

        const sourceKeys = Object.keys(rows[0] || {});
        const usedSourceKeys = new Set(['PCB_SR_NO', 'Part_Code', 'Version', 'Model']);

        const orderedColumns = [
          { header: 'Entry-Date', key: 'dyn_entry_date', dynamic: true },
          { header: 'Month', key: 'dyn_month', dynamic: true },
          { header: 'PCB_sr_no', key: 'src_pcb_sr_no', source: 'PCB_SR_NO', dynamic: false },
          { header: 'Part Code', key: 'src_part_code', source: 'Part_Code', dynamic: false },
          { header: 'Version Model ', key: 'src_version_model', source: 'Version', dynamic: false },
          { header: 'Model', key: 'src_model', source: 'Model', dynamic: false },
          { header: 'QTY', key: 'dyn_qty', dynamic: true },
          { header: 'Box-No', key: 'dyn_box_no', dynamic: true },
          { header: 'Status', key: 'dyn_status', dynamic: true },
          { header: 'Entry-Done-By', key: 'dyn_entry_done_by', dynamic: true },
          { header: 'Lot No.', key: 'dyn_lot_no', dynamic: true },
          { header: 'Handover to Service Store', key: 'dyn_handover', dynamic: true }
        ];

        const remainingColumns = sourceKeys
          .filter((sourceKey) => !usedSourceKeys.has(sourceKey))
          .map((sourceKey) => ({
            header: sourceKey,
            key: `src_${sourceKey.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
            source: sourceKey,
            dynamic: false
          }));

        const allColumns = [...orderedColumns, ...remainingColumns];
        worksheet.columns = allColumns.map((col) => ({ header: col.header, key: col.key, width: 18 }));

        // Add data rows with conditional formatting
        for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
          const row = rows[rowIndex];
          const exportRow = {};

          for (const col of allColumns) {
            if (col.source) {
              exportRow[col.key] = row[col.source] ?? '';
            } else {
              exportRow[col.key] = '';
            }
          }

          const excelRow = worksheet.addRow(exportRow);

          // If PCB is not found, color entire row red
          // if (String(row.PCB_SR_NO || '').trim().toLowerCase() === 'not found') {
          //   excelRow.eachCell((cell) => {
          //     cell.fill = {
          //       type: 'pattern',
          //       pattern: 'solid',
          //       fgColor: { argb: 'FFFF0000' } // Red
          //     };
          //     cell.font = { color: { argb: 'FFFFFFFF' }, bold: true }; // White bold text
          //   });
          // }
        }

        // Style header row: dynamic columns in yellow, remaining in green
        worksheet.getRow(1).eachCell((cell, colNumber) => {
          const columnDef = allColumns[colNumber - 1];
          const isDynamicColumn = dynamicHeaders.includes(columnDef.header);

          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: isDynamicColumn ? 'FFFFFF00' : 'FF70AD47' }
          };
          cell.font = { color: { argb: isDynamicColumn ? 'FF000000' : 'FFFFFFFF' }, bold: true };
          cell.alignment = { horizontal: 'center', vertical: 'center' };
        });

        // Save to temp file
        const outputDir = path.join(__dirname, 'uploads');
        if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

        outputFilePath = path.join(outputDir, `results_${uploadId}.xlsx`);
        await workbook.xlsx.writeFile(outputFilePath);

        console.log(`✅ Excel file saved to ${outputFilePath}`);

        // Clean up upload_barcodes records for this uploadId (after successful processing)
        await client.query('DELETE FROM upload_barcodes WHERE upload_id = $1', [uploadId]);
        console.log(`🗑️  Cleaned up upload_barcodes records for uploadId: ${uploadId}`);

        // Stream file to user
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="test_results_${uploadId}.xlsx"`);
        res.sendFile(outputFilePath, (err) => {
          if (err) console.error('❌ Error sending file:', err);
          // Cleanup file after sending
          try {
            if (fs.existsSync(outputFilePath)) fs.unlinkSync(outputFilePath);
          } catch (_) { }
        });
      } finally {
        client.release();
      }
    } catch (err) {
      console.error('❌ /api/test/process error:', err);
      // Cleanup on error
      try {
        if (outputFilePath && fs.existsSync(outputFilePath)) fs.unlinkSync(outputFilePath);
      } catch (_) { }
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  /**
   * Search for a single PCB barcode in manufacturing_data
   * Returns: Found data or "Not Found"
   */
  router.post('/search-single', async (req, res) => {
    const { pcbBarcode } = req.body;

    if (!pcbBarcode || pcbBarcode.trim() === '') {
      return res.status(400).json({ success: false, error: 'PCB barcode is required' });
    }

    try {
      const client = await pool.connect();
      try {
        const query = `
          SELECT 
            *
          FROM manufacturing_data
          WHERE pcb_sr_no = $1
          LIMIT 1
        `;

        const result = await client.query(query, [pcbBarcode.trim()]);

        if (result.rows.length > 0) {
          return res.json({
            success: true,
            found: true,
            data: result.rows[0]
          });
        } else {
          return res.json({
            success: true,
            found: false,
            data: null
          });
        }
      } finally {
        client.release();
      }
    } catch (err) {
      console.error('❌ /api/test/search-single error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
};
