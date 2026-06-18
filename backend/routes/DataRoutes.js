const express = require('express');
const multer = require('multer');
const DataHandlers = require('../handlers/dataHandlers');

/**
 * Data Routes
 * Registers all data-related endpoints
 */
function createDataRoutes(pool) {
    const router = express.Router();
    
    // Configure multer for file uploads
    const storage = multer.diskStorage({
        destination: function (req, file, cb) {
            cb(null, 'uploads/');
        },
        filename: function (req, file, cb) {
            cb(null, Date.now() + '-' + file.originalname);
        }
    });

    const upload = multer({ storage: storage });
    
    // Initialize handlers
    const handlers = new DataHandlers(pool, upload);

    // Routes
    router.get('/', handlers.getDataBySerialNumber);
    router.post('/upload', upload.array('files', 10), handlers.uploadFiles);

    return router;
}

module.exports = createDataRoutes;
