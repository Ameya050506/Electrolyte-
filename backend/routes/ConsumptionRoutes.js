// backend/consumptionRoutes.js
const express = require("express");
const router = express.Router();

module.exports = (pool) => {
    const router = express.Router();

/* -------------------- UPSERT CONSUMPTION -------------------- */
router.post("/:serialNumber", async (req, res) => {
    const serialNumber = req.params.serialNumber || req.body.serial_no;
    const data = req.body || {};
    const clientLotNo = data.client_lot_no;

    if (!serialNumber) {
        return res.status(400).json({ error: "Serial Number is required" });
    }

    if (!clientLotNo) {
        return res.status(400).json({ error: "Client Lot No is required" });
    }

    // Normalize values (empty strings -> null) and ensure send_date is valid for DATE column
    const toNull = (v) => (v == undefined || v == null || v == "" ? null : v);
    const repairDate = toNull(data.repair_date);

    try {
        const query = `
            UPDATE manufacturing_data
            SET
                testing_field = $2,
                drv_mc_type = $3,
                failure_reason = $4,
                analysis = $5,
                component_change = $6,
                status = $7,
                ecn = $8,
                firmware_code = $9,
                repair_date = $10,
                first_testing_eng = $11,
                remark = $12,
                updated_at = NOW()
            WHERE pcb_sr_no = $1 AND client_lot_no = $13
            RETURNING *;
        `;
        const params = [
            serialNumber,
            toNull(data.testing_field),
            toNull(data.drv_mc_type),
            toNull(data.failure_reason),
            toNull(data.analysis),
            toNull(data.component_change),
            toNull(data.status),
            toNull(data.ecn),
            toNull(data.firmware_code),
            repairDate,
            toNull(data.first_testing_engineer),
            toNull(data.remark || data.Remark),
            toNull(clientLotNo),
        ];

        const result = await pool.query(query, params);
        
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "PCB Serial Number not found" });
        }

        res.json({ success: true, data: result.rows[0] });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Database error" });
    }
});

    return router;
};
