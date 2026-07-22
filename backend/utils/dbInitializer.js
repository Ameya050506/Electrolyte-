const bcrypt = require('bcryptjs');
const ManufacturingDataImporter = require('../services/dataImporter');

/**
 * Database Initialization Module
 * Handles table creation and index management
 */

/**
 * Create manufacturing_data table
 */
async function createManufacturingTable(pool) {
    try {
        const query = `
        CREATE TABLE IF NOT EXISTS manufacturing_data (
            date VARCHAR(100),
            month VARCHAR(100),
            dummy_no VARCHAR(100) ,
            pcb_sr_no VARCHAR(100) NOT NULL,
            client_lot_no VARCHAR(100) NOT NULL DEFAULT 'NA',
            part_code VARCHAR(100),
            version VARCHAR(50),
            model VARCHAR(100),
            ticket_no VARCHAR(100),
            wolin VARCHAR(100),
            barcode VARCHAR(100) ,
            asp VARCHAR(100),
            customer_complaint TEXT,
            symptom TEXT,
            defect TEXT,
            rf_observation TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP , 
            testing_field VARCHAR(255),
            drv_mc_type VARCHAR(255),
            failure_reason TEXT,
            analysis TEXT,
            component_change TEXT,
            status VARCHAR(100),
            ecn VARCHAR(100),
            firmware_code VARCHAR(255),
            repair_date DATE,
            Remark TEXT,
            first_testing_eng VARCHAR(255),
            debug_eng VARCHAR(255),
            scrap_eng VARCHAR(255),
            final_testing_eng VARCHAR(255),
            final_testing_QC VARCHAR(255),
            qc_fail_eng_name VARCHAR(255),
            qc_by VARCHAR(255),
            qc_fail_date DATE,
            packing_date DATE,
            electrolyte_lot_no VARCHAR(100),
            sent_to_electrolyte VARCHAR(100),             
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (pcb_sr_no, client_lot_no)
        )
        `;
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            await client.query(query);
            await client.query('COMMIT');

            console.log("✅ Table 'manufacturing_data' created successfully");
            console.log("🔑 Primary Key: (pcb_sr_no, client_lot_no)");
        } finally {
            client.release();
        }
    } catch (e) {
        console.error(`❌ Error creating table: ${e.message}`);
        throw e;
    }
}

async function altertable(pool) {
    try {
        query = `ALTER TABLE manufacturing_data 
        ADD COLUMN IF NOT EXISTS client_lot_no VARCHAR(100) ,
        ADD COLUMN IF NOT EXISTS electrolyte_lot_no VARCHAR(100) ,
        ADD COLUMN IF NOT EXISTS sent_to_electrolyte VARCHAR(100) ,
        ADD COLUMN IF NOT EXISTS qc_fail_eng_name VARCHAR(255),
        ADD COLUMN IF NOT EXISTS qc_by VARCHAR(255),
        ADD COLUMN IF NOT EXISTS qc_fail_date DATE;`
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            await client.query(query);

            await client.query(`
                UPDATE manufacturing_data
                SET client_lot_no = 'NA'
                WHERE client_lot_no IS NULL OR TRIM(client_lot_no) = '';
            `);

            await client.query(`
                ALTER TABLE manufacturing_data
                ALTER COLUMN client_lot_no SET DEFAULT 'NA',
                ALTER COLUMN client_lot_no SET NOT NULL,
                ALTER COLUMN pcb_sr_no SET NOT NULL;
            `);

            await client.query(`
                ALTER TABLE manufacturing_data DROP CONSTRAINT IF EXISTS manufacturing_data_pkey;
            `);

            await client.query(`
                ALTER TABLE manufacturing_data
                ADD CONSTRAINT manufacturing_data_pkey PRIMARY KEY (pcb_sr_no, client_lot_no);
            `);

            await client.query('COMMIT');
            console.log("✅ Table 'manufacturing_data' altered successfully");
        } finally {
            client.release();
        }
    } catch (e) {
        console.error(`❌ Error altering table: ${e.message}`);
        throw e;
    }
}

async function createUsersTable(pool) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto";');
        const query = `
        CREATE TABLE IF NOT EXISTS users (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name VARCHAR(150) NOT NULL,
            email VARCHAR(180) UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
            provider VARCHAR(30) NOT NULL DEFAULT 'local',
            reset_token_hash TEXT,
            reset_token_expires TIMESTAMP,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
        CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
        `;
        await client.query(query);
        await client.query('COMMIT');
        console.log("✅ Table 'users' ready (with indexes)");
    } catch (e) {
        await client.query('ROLLBACK');
        console.error(`❌ Error creating users table: ${e.message}`);
        throw e;
    } finally {
        client.release();
    }
}

async function seedDefaultAdmin(pool) {
    const email = (process.env.ADMIN_EMAIL || 'admin@atomberg.local').toLowerCase();
    const password = process.env.ADMIN_PASSWORD || 'admin123';
    const name = process.env.ADMIN_NAME || 'Super Admin';

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const exists = await client.query('SELECT id FROM users WHERE email = $1 LIMIT 1', [email]);
        if (exists.rowCount === 0) {
            const hash = await bcrypt.hash(password, 12);
            await client.query(
                'INSERT INTO users (name, email, password_hash, role, provider) VALUES ($1, $2, $3, $4, $5)',
                [name, email, hash, 'admin', 'local']
            );
            await client.query('COMMIT');
            console.log(`✅ Seeded default admin (${email})`);
        } else {
            await client.query('ROLLBACK');
            console.log('ℹ️  Admin seed skipped (already exists)');
        }
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('❌ Failed seeding admin:', err.message);
        throw err;
    } finally {
        client.release();
    }
}

/**
 * Drop indexes before bulk operations
 */
async function dropIndexes(pool, tableName = 'manufacturing_data') {
    try {
        const query = `
        SELECT indexname FROM pg_indexes 
        WHERE tablename = $1 
        AND indexname != 'manufacturing_data_pkey'
        `;
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const res = await client.query(query, [tableName]);
            const indexes = res.rows;

            for (const row of indexes) {
                const dropQuery = `DROP INDEX IF EXISTS ${row.indexname}`;
                await client.query(dropQuery);
                console.log(` 🗑️  Dropped index: ${row.indexname}`);
            }

            await client.query('COMMIT');
        } finally {
            client.release();
        }
    } catch (e) {
        console.error(`⚠️  Warning dropping indexes: ${e.message}`);
    }
}

/**
 * Create indexes after bulk operations
 */
async function createIndexes(pool) {
    try {
        const indexes = [
            "CREATE INDEX IF NOT EXISTS idx_ticket_no ON manufacturing_data(ticket_no)",
            "CREATE INDEX IF NOT EXISTS idx_model ON manufacturing_data(model)",
            "CREATE INDEX IF NOT EXISTS idx_part_code ON manufacturing_data(part_code)",
        ];

        console.log("\n🔧 Creating indexes...");
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            for (const idxQuery of indexes) {
                await client.query(idxQuery);

                const idxName = idxQuery.split('idx_')[1].split(' ON')[0];
                console.log(` ✅ Index on ${idxName}`);
            }

            await client.query('COMMIT');
        } finally {
            client.release();
        }
    } catch (e) {
        console.error(`❌ Error creating indexes: ${e.message}`);
    }
}

/**
 * Initialize database on startup
 * Creates table if it doesn't exist
 */
async function initializeDatabaseOnce(pool) {
    const client = await pool.connect();
    try {
        // 1. Create users and default credentials first
        await createUsersTable(pool);
        await seedDefaultAdmin(pool);

        // 2. Check if manufacturing_data table exists before doing anything else
        const res = await client.query("SELECT to_regclass('public.manufacturing_data') AS exists");
        const exists = res.rows && res.rows[0] && res.rows[0].exists;

        if (!exists) {
            console.log('⚙️  manufacturing_data table not found. Creating table and indexes now...');
            // Create the baseline table structure cleanly
            await createManufacturingTable(pool);
            await createIndexes(pool);
            console.log('✅ Base table and indexes created.');
        } else {
            console.log('✅ manufacturing_data table already exists');
        }

        // 3. Now it is 100% safe to run updates/alterations on the table
        console.log('⚙️  Running table alterations and check-constraints...');
        await altertable(pool);

        // 4. Initialize inventory management system tables
        console.log('⚙️  Initializing inventory management tables...');
        await initializeInventorySystem(pool);

        console.log('✅ Database initialization complete');

    } catch (err) {
        console.error('❌ Database initialization error:', err);
        throw err;
    } finally {
        client.release();
    }
}

async function initializeInventorySystem(pool) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        // Alter users check constraint if needed
        await client.query(`
            ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
            ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'user', 'electrician'));
        `);

        // Create inventory
        await client.query(`
            CREATE TABLE IF NOT EXISTS inventory (
                id SERIAL PRIMARY KEY,
                part_name VARCHAR(255) NOT NULL,
                part_code VARCHAR(100) UNIQUE NOT NULL,
                category VARCHAR(100) NOT NULL,
                quantity INT NOT NULL DEFAULT 0 CHECK (quantity >= 0),
                unit VARCHAR(50) NOT NULL DEFAULT 'pcs',
                minimum_stock INT NOT NULL DEFAULT 10 CHECK (minimum_stock >= 0),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        // Create requests
        await client.query(`
            CREATE TABLE IF NOT EXISTS requests (
                id SERIAL PRIMARY KEY,
                electrician_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                request_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                status VARCHAR(50) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Completed')),
                pcb_part_code VARCHAR(100),
                pcb_sr_no VARCHAR(100)
            );
            ALTER TABLE requests ADD COLUMN IF NOT EXISTS pcb_part_code VARCHAR(100);
            ALTER TABLE requests ADD COLUMN IF NOT EXISTS pcb_sr_no VARCHAR(100);
        `);

        // Create request_items
        await client.query(`
            CREATE TABLE IF NOT EXISTS request_items (
                id SERIAL PRIMARY KEY,
                request_id INT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
                inventory_id INT NOT NULL REFERENCES inventory(id) ON DELETE CASCADE,
                requested_quantity INT NOT NULL CHECK (requested_quantity > 0)
            );
        `);

        // Create allocations
        await client.query(`
            CREATE TABLE IF NOT EXISTS allocations (
                id SERIAL PRIMARY KEY,
                request_item_id INT NOT NULL REFERENCES request_items(id) ON DELETE CASCADE,
                allocated_quantity INT NOT NULL CHECK (allocated_quantity >= 0),
                allocated_by UUID NOT NULL REFERENCES users(id),
                allocation_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        // Create usage
        await client.query(`
            CREATE TABLE IF NOT EXISTS usage (
                id SERIAL PRIMARY KEY,
                allocation_id INT NOT NULL UNIQUE REFERENCES allocations(id) ON DELETE CASCADE,
                used_quantity INT NOT NULL CHECK (used_quantity >= 0),
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        // Indexes
        await client.query(`
            CREATE INDEX IF NOT EXISTS idx_inventory_part_code ON inventory(part_code);
            CREATE INDEX IF NOT EXISTS idx_requests_electrician ON requests(electrician_id);
            CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
            CREATE INDEX IF NOT EXISTS idx_request_items_request ON request_items(request_id);
            CREATE INDEX IF NOT EXISTS idx_allocations_request_item ON allocations(request_item_id);
            CREATE INDEX IF NOT EXISTS idx_usage_allocation ON usage(allocation_id);
        `);

        // Seed data
        await client.query(`
            INSERT INTO inventory (part_name, part_code, category, quantity, unit, minimum_stock)
            VALUES 
            ('STM8s Microcontroller Chip', 'SA0019', 'IC', 150, 'pcs', 20),
            ('DRV10983 Motor Driver IC', 'SA0021', 'Driver IC', 80, 'pcs', 10),
            ('Electrolytic Capacitor 10uF (450V)', 'SA0025', 'Capacitor', 500, 'pcs', 50),
            ('Thick Film Resistor 10k Ohm', 'SA0030', 'Resistor', 1000, 'pcs', 100)
            ON CONFLICT (part_code) DO NOTHING;
        `);

        await client.query('COMMIT');
        console.log("✅ Inventory Management System tables initialized successfully");
    } catch (e) {
        await client.query('ROLLBACK');
        console.error(`❌ Error initializing inventory tables: ${e.message}`);
        throw e;
    } finally {
        client.release();
    }
}
module.exports = {
    createManufacturingTable,
    dropIndexes,
    createIndexes,
    createUsersTable,
    seedDefaultAdmin,
    initializeDatabaseOnce
};
