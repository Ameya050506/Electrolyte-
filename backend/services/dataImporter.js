const xlsx = require('xlsx');
const { v4: uuidv4 } = require('uuid');

/**
 * Manufacturing Data Importer Service
 * Handles Excel file import, data normalization, and database operations
 */
class ManufacturingDataImporter {
    constructor(dbPool) {
        this.pool = dbPool;
    }

    normalizeColumnName(colName) {
        if (!colName) return '';
        const lowerName = colName.toString().toLowerCase().trim();

        const columnMapping = {
            'date': 'date', 'Date': 'date', 'DATE': 'date',

            'Month': 'month', 'month': 'month', 'MONTH': 'month',

            'dummy no': 'dummy_no', 'dummy no.': 'dummy_no', 'dummy_no': 'dummy_no', 'dummy_no.': 'dummy_no', 'Dummy No': 'dummy_no', 'Dummy No.': 'dummy_no',

            'pcb sr no.': 'pcb_sr_no', 'pcb sr no': 'pcb_sr_no', 'pcb_sr_no': 'pcb_sr_no',

            'ticket no.': 'ticket_no', 'ticket no': 'ticket_no', 'ticket_no': 'ticket_no', 'ticket': 'ticket_no',

            'version': 'version',

            'part code': 'part_code', 'part_code': 'part_code',

            'model': 'model', 'model no': 'model', 'model_no': 'model',

            'customer complaint': 'customer_complaint', 'complaint': 'customer_complaint',

            'wolin': 'wolin',

            'barcode': 'barcode', 'barcode no': 'barcode', 'barcode_no': 'barcode',

            'asp': 'asp',

            'symptom': 'symptom', 'symtom': 'symptom',

            'defect': 'defect',

            'rf observation': 'rf_observation', 'observation': 'rf_observation',

            'client lot no': 'client_lot_no', 'client_lot_no': 'client_lot_no',
            'client lot no.': 'client_lot_no',
            'lot no': 'client_lot_no', 'lot no.': 'client_lot_no',
            'lot_no': 'client_lot_no', 'lot_no.': 'client_lot_no',

            'sent to electrolyte': 'sent_to_electrolyte', 'sent_to_electrolyte': 'sent_to_electrolyte',
        };

        return columnMapping[lowerName] || null;
    }

    convertExcelDate(excelSerialDate) {
        /**
         * Convert Excel serial date number to readable date string
         * Excel stores dates as: number of days since Dec 30, 1899
         */
        if (!excelSerialDate || typeof excelSerialDate !== 'number') {
            return null;
        }

        const excelEpoch = new Date(1899, 11, 30);
        const millisecondsPerDay = 24 * 60 * 60 * 1000;

        const actualDate = new Date(excelEpoch.getTime() + excelSerialDate * millisecondsPerDay);

        const day = String(actualDate.getDate()).padStart(2, '0');
        const monthShort = actualDate.toLocaleDateString('en-US', { month: 'short' });
        const year = String(actualDate.getFullYear()).slice(-2);

        return `${day}-${monthShort}-${year}`;
    }

    cleanData(value) {
        if (value == undefined || value == null || value == '') return null;
        if (typeof value === 'number') return value.toString();
        return value.toString().trim();
    }

    async processSingleFile(filePath) {
        const client = await this.pool.connect();

        try {
            console.log(`  📖 Reading Excel file from upload...`);
            const workbook = xlsx.readFile(filePath);
            let sheetName = workbook.SheetNames[1];
            if (!sheetName || !workbook.Sheets[sheetName]) {
                sheetName = workbook.SheetNames[0];
            }
            const rawData = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: null });

            // Normalize Keys
            const normalizedData = rawData.map(row => {
                const newRow = {};
                for (let key in row) {
                    const normalizedKey = this.normalizeColumnName(key);
                    if (normalizedKey) newRow[normalizedKey] = row[key];
                }
                return newRow;
            });

            let insertedCount = 0;
            let batch = [];
            const batchSize = 5000;

            await client.query('BEGIN');

            for (let i = 0; i < normalizedData.length; i++) {
                const row = normalizedData[i];
                const pcbSrNo = this.cleanData(row['pcb_sr_no']);

                if (!pcbSrNo) continue;

                let dummyForInsert = null;
                let pcbForInsert = null;
                const clientLotNo = this.cleanData(row['client_lot_no']) || 'NA';

                if (pcbSrNo.length <= 12) {
                    dummyForInsert = pcbSrNo;
                    pcbForInsert = `DUMMY-${uuidv4()}`;
                } else {
                    dummyForInsert = null;
                    pcbForInsert = pcbSrNo;
                }

                const values = [
                    this.convertExcelDate(row['date']) || this.cleanData(row['date']),
                    this.convertExcelDate(row['month']) || this.cleanData(row['month']),
                    dummyForInsert,
                    pcbForInsert,
                    this.cleanData(row['part_code']),
                    this.cleanData(row['version']),
                    this.cleanData(row['model']),
                    this.cleanData(row['ticket_no']),
                    this.cleanData(row['wolin']),
                    this.cleanData(row['barcode']),
                    this.cleanData(row['asp']),
                    this.cleanData(row['customer_complaint']),
                    this.cleanData(row['symptom']),
                    this.cleanData(row['defect']),
                    this.cleanData(row['rf_observation']),
                    clientLotNo,
                    this.convertExcelDate(row['sent_to_electrolyte']) || this.cleanData(row['sent_to_electrolyte'])
                ];

                if (i < 3 && values.length !== 17) {
                    console.error(`❌ Row ${i}: Expected 17 values, got ${values.length}. Content:`, values);
                }

                batch.push(values);

                if (batch.length >= batchSize) {
                    await this._executeBatch(client, batch);
                    insertedCount += batch.length;
                    batch = [];
                }
            }

            if (batch.length > 0) {
                await this._executeBatch(client, batch);
                insertedCount += batch.length;
            }

            await client.query('COMMIT');
            return insertedCount;

        } catch (err) {
            await client.query('ROLLBACK');
            throw err;
        } finally {
            client.release();
        }
    }

    async _executeBatch(client, batch) {
        if (batch.length === 0) {
            console.log('    ⚠️  Empty batch, skipping execution');
            return;
        }

        let successCount = 0;
        let skipCount = 0;

        for (let i = 0; i < batch.length; i++) {
            const row = batch[i];

            if (!Array.isArray(row) || row.length !== 17) {
                console.error(`❌ Row ${i}: Invalid structure. Expected array of 17 values, got:`, row);
                continue;
            }

            const cleanRow = row.map((val, idx) => {
                if (Array.isArray(val)) {
                    console.warn(`⚠️  Row ${i}, Column ${idx}: Nested array found, converting to null`);
                    return null;
                }
                if (typeof val === 'object' && val !== null) {
                    console.warn(`⚠️  Row ${i}, Column ${idx}: Object found, converting to null`);
                    return null;
                }
                return val;
            });

            try {
                const query = `
                    INSERT INTO manufacturing_data 
                    (date, month, dummy_no ,  pcb_sr_no, part_code, version, model, ticket_no, wolin, barcode, asp,
                     customer_complaint, symptom, defect, rf_observation , client_lot_no, sent_to_electrolyte)
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14 , $15 , $16 , $17)
                    ON CONFLICT (pcb_sr_no, client_lot_no) DO NOTHING
                `;

                const result = await client.query(query, cleanRow);
                if (result.rowCount > 0) {
                    successCount++;
                } else {
                    skipCount++;
                }
            } catch (err) {
                console.error(`❌ Error inserting row ${i}:`, err.message);
                console.error(`    Row data:`, cleanRow);
                throw err;
            }
        }

        console.log(`    ✅ Batch complete: ${successCount} inserted, ${skipCount} skipped (duplicates)`);
    }
}

module.exports = ManufacturingDataImporter;
