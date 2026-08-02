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

        // 1. Create master_components table
        await client.query(`
            CREATE TABLE IF NOT EXISTS master_components (
                uid VARCHAR(100) PRIMARY KEY,
                description TEXT NOT NULL,
                make VARCHAR(255),
                manufacturer VARCHAR(255),
                active BOOLEAN NOT NULL DEFAULT TRUE
            );
        `);

        // 2. Create pcb_boards table
        await client.query(`
            CREATE TABLE IF NOT EXISTS pcb_boards (
                part_code VARCHAR(100) PRIMARY KEY,
                board VARCHAR(255) NOT NULL
            );
        `);

        // 3. Create pcb_component_mapping table
        await client.query(`
            CREATE TABLE IF NOT EXISTS pcb_component_mapping (
                new_part_code VARCHAR(100) PRIMARY KEY,
                part_code VARCHAR(100) NOT NULL REFERENCES pcb_boards(part_code) ON DELETE CASCADE,
                location VARCHAR(100) NOT NULL,
                uid VARCHAR(100) REFERENCES master_components(uid) ON DELETE SET NULL
            );
            CREATE INDEX IF NOT EXISTS idx_mapping_lookup ON pcb_component_mapping(part_code, location);
        `);

        // 4. Create consumption_history table
        await client.query(`
            CREATE TABLE IF NOT EXISTS consumption_history (
                id SERIAL PRIMARY KEY,
                uid VARCHAR(100) NOT NULL REFERENCES master_components(uid) ON DELETE CASCADE,
                part_code VARCHAR(100) NOT NULL REFERENCES pcb_boards(part_code) ON DELETE CASCADE,
                location VARCHAR(100) NOT NULL,
                quantity INT NOT NULL CHECK (quantity > 0),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                remarks TEXT
            );
        `);

        // 5. Create bom_imports table
        await client.query(`
            CREATE TABLE IF NOT EXISTS bom_imports (
                id SERIAL PRIMARY KEY,
                import_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                filename VARCHAR(255) NOT NULL,
                total_rows INT NOT NULL,
                imported INT NOT NULL,
                updated INT NOT NULL,
                skipped INT NOT NULL,
                errors TEXT,
                status VARCHAR(50) NOT NULL
            );
        `);

        // 6. Create requests table (base)
        await client.query(`
            CREATE TABLE IF NOT EXISTS requests (
                id SERIAL PRIMARY KEY,
                electrician_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                request_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                status VARCHAR(50) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Completed')),
                pcb_part_code VARCHAR(100),
                pcb_sr_no VARCHAR(100),
                client_lot_no VARCHAR(100)
            );
            ALTER TABLE requests ADD COLUMN IF NOT EXISTS pcb_part_code VARCHAR(100);
            ALTER TABLE requests ADD COLUMN IF NOT EXISTS pcb_sr_no VARCHAR(100);
            ALTER TABLE requests ADD COLUMN IF NOT EXISTS client_lot_no VARCHAR(100);
        `);

        // Check if old inventory table format exists and needs migrating
        const checkCols = await client.query(`
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name = 'inventory' AND column_name = 'part_code'
        `);

        if (checkCols.rowCount > 0) {
            console.log('🔄 Old inventory table detected! Migrating to new UID-based schema...');
            
            // Seed the 4 old parts in master_components first
            await client.query(`
                INSERT INTO master_components (uid, description, make, manufacturer, active)
                VALUES 
                ('UID00096', 'STM8S003F3P , low-cost 8-bit ', NULL, NULL, TRUE),
                ('UID00095', 'DRV10983 , 3-phase BLDC motor driver', NULL, NULL, TRUE),
                ('UID_SA0025', 'Electrolytic Capacitor 10uF (450V)', NULL, NULL, TRUE),
                ('UID00070', '  10kΩ  ±5% ( 103 ) ', NULL, NULL, TRUE)
                ON CONFLICT (uid) DO NOTHING;
            `);

            // Seed board records for foreign key checks
            await client.query(`
                INSERT INTO pcb_boards (part_code, board)
                VALUES 
                ('SA0019', 'GV2 Main PCB'),
                ('SA0021', 'GV2 Regulator 1200'),
                ('SA0025', 'Capacitor Board'),
                ('SA0030', 'Resistor Board')
                ON CONFLICT (part_code) DO NOTHING;
            `);

            // Create request_items table if not exists or add uid column
            await client.query(`
                CREATE TABLE IF NOT EXISTS request_items (
                    id SERIAL PRIMARY KEY,
                    request_id INT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
                    inventory_id INT,
                    requested_quantity INT NOT NULL CHECK (requested_quantity > 0)
                );
                ALTER TABLE request_items ADD COLUMN IF NOT EXISTS uid VARCHAR(100);
            `);

            // Update request_items to map old inventory_id to new uid
            await client.query(`
                UPDATE request_items ri
                SET uid = (
                    SELECT CASE 
                        WHEN inv.part_code = 'SA0019' THEN 'UID00096'
                        WHEN inv.part_code = 'SA0021' THEN 'UID00095'
                        WHEN inv.part_code = 'SA0025' THEN 'UID_SA0025'
                        WHEN inv.part_code = 'SA0030' THEN 'UID00070'
                        ELSE NULL
                    END
                    FROM inventory inv
                    WHERE inv.id = ri.inventory_id
                )
                WHERE ri.uid IS NULL;
            `);

            // Fallback for any other items
            await client.query(`
                UPDATE request_items SET uid = 'UID00096' WHERE uid IS NULL;
            `);

            // Drop foreign key to old inventory
            await client.query(`
                ALTER TABLE request_items DROP CONSTRAINT IF EXISTS request_items_inventory_id_fkey;
            `);

            // Add constraint to new master_components
            await client.query(`
                ALTER TABLE request_items ALTER COLUMN uid SET NOT NULL;
                ALTER TABLE request_items DROP CONSTRAINT IF EXISTS fk_request_items_uid;
                ALTER TABLE request_items ADD CONSTRAINT fk_request_items_uid FOREIGN KEY (uid) REFERENCES master_components(uid) ON DELETE CASCADE;
            `);

            // Rename inventory to inventory_old
            await client.query(`
                ALTER TABLE inventory RENAME TO inventory_old;
            `);

            // Create new inventory table
            await client.query(`
                CREATE TABLE inventory (
                    uid VARCHAR(100) PRIMARY KEY REFERENCES master_components(uid) ON DELETE CASCADE,
                    available_quantity INT NOT NULL DEFAULT 0 CHECK (available_quantity >= 0),
                    minimum_quantity INT NOT NULL DEFAULT 10 CHECK (minimum_quantity >= 0),
                    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            `);

            // Move the quantities
            await client.query(`
                INSERT INTO inventory (uid, available_quantity, minimum_quantity)
                VALUES 
                ('UID00096', COALESCE((SELECT quantity FROM inventory_old WHERE part_code = 'SA0019' LIMIT 1), 150), COALESCE((SELECT minimum_stock FROM inventory_old WHERE part_code = 'SA0019' LIMIT 1), 20)),
                ('UID00095', COALESCE((SELECT quantity FROM inventory_old WHERE part_code = 'SA0021' LIMIT 1), 80),  COALESCE((SELECT minimum_stock FROM inventory_old WHERE part_code = 'SA0021' LIMIT 1), 10)),
                ('UID_SA0025', COALESCE((SELECT quantity FROM inventory_old WHERE part_code = 'SA0025' LIMIT 1), 500), COALESCE((SELECT minimum_stock FROM inventory_old WHERE part_code = 'SA0025' LIMIT 1), 50)),
                ('UID00070', COALESCE((SELECT quantity FROM inventory_old WHERE part_code = 'SA0030' LIMIT 1), 1000), COALESCE((SELECT minimum_stock FROM inventory_old WHERE part_code = 'SA0030' LIMIT 1), 100))
                ON CONFLICT (uid) DO UPDATE 
                SET available_quantity = EXCLUDED.available_quantity, minimum_quantity = EXCLUDED.minimum_quantity;
            `);

            // Drop column inventory_id and temporary table
            await client.query(`
                ALTER TABLE request_items DROP COLUMN IF EXISTS inventory_id;
                DROP TABLE IF EXISTS inventory_old CASCADE;
            `);

            console.log('✅ Old inventory migration complete.');
        } else {
            // New database setup
            await client.query(`
                CREATE TABLE IF NOT EXISTS inventory (
                    uid VARCHAR(100) PRIMARY KEY REFERENCES master_components(uid) ON DELETE CASCADE,
                    available_quantity INT NOT NULL DEFAULT 0 CHECK (available_quantity >= 0),
                    minimum_quantity INT NOT NULL DEFAULT 10 CHECK (minimum_quantity >= 0),
                    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            `);

            await client.query(`
                CREATE TABLE IF NOT EXISTS request_items (
                    id SERIAL PRIMARY KEY,
                    request_id INT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
                    uid VARCHAR(100) NOT NULL REFERENCES master_components(uid) ON DELETE CASCADE,
                    requested_quantity INT NOT NULL CHECK (requested_quantity > 0)
                );
            `);
        }

        // Create allocations table
        await client.query(`
            CREATE TABLE IF NOT EXISTS allocations (
                id SERIAL PRIMARY KEY,
                request_item_id INT NOT NULL REFERENCES request_items(id) ON DELETE CASCADE,
                allocated_quantity INT NOT NULL CHECK (allocated_quantity >= 0),
                allocated_by UUID NOT NULL REFERENCES users(id),
                allocation_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        // Create usage table
        await client.query(`
            CREATE TABLE IF NOT EXISTS usage (
                id SERIAL PRIMARY KEY,
                allocation_id INT NOT NULL UNIQUE REFERENCES allocations(id) ON DELETE CASCADE,
                used_quantity INT NOT NULL CHECK (used_quantity >= 0),
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        // Ensure request_items has location column
        await client.query(`
            ALTER TABLE request_items ADD COLUMN IF NOT EXISTS location VARCHAR(100);
        `);

        // Indexes for performance
        await client.query(`
            CREATE INDEX IF NOT EXISTS idx_requests_electrician ON requests(electrician_id);
            CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
            CREATE INDEX IF NOT EXISTS idx_request_items_request ON request_items(request_id);
            CREATE INDEX IF NOT EXISTS idx_request_items_uid ON request_items(uid);
            CREATE INDEX IF NOT EXISTS idx_allocations_request_item ON allocations(request_item_id);
            CREATE INDEX IF NOT EXISTS idx_usage_allocation ON usage(allocation_id);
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
