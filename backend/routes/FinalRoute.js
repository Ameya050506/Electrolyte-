// backend/routes/FinalRoute.js
const express = require("express");

module.exports = (pool) => {
    const router = express.Router();

    /* -------------------- SAVE FINAL TESTING DATA -------------------- */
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

        // Normalize values (empty strings -> null)
        const toNull = (v) => (v == undefined || v == null || v == "" ? null : v);

        try {
            const query = `
                UPDATE manufacturing_data
                SET
                    final_testing_eng = $2,
                    final_testing_qc = $3,
                    packing_date = $4,
                    updated_at = NOW()
                WHERE pcb_sr_no = $1 AND client_lot_no = $5
                RETURNING *;
            `;
            const params = [
                serialNumber,
                toNull(data.final_testing_engineer),
                toNull(data.final_testing_qc),
                toNull(data.packing_date),
                toNull(clientLotNo),
            ];

            const result = await pool.query(query, params);

            if (result.rows.length === 0) {
                return res.status(404).json({ error: "Serial number not found" });
            }

            res.status(200).json({
                message: "✅ Final Testing data saved successfully",
                data: result.rows[0]
            });

        } catch (error) {
            console.error("Database error:", error);
            res.status(500).json({ error: "Database error: " + error.message });
        }
    });

    return router;
};
