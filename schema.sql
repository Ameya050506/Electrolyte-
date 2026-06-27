-- ========================================================
-- ELECTROLYTE DATABASE SCHEMA
-- ========================================================

-- Database initialization (run manually on database setup)
-- CREATE DATABASE electrolyte;
-- CREATE USER electrolyte_user WITH PASSWORD 'password';
-- GRANT ALL PRIVILEGES ON DATABASE electrolyte TO electrolyte_user;

-- 1. Ensure extension for UUID generation is present
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Modify check constraint on users table if it exists
-- The application code handles role-based authorization for 'admin', 'user', and 'electrician'
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'user', 'electrician'));

-- 3. Inventory Table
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

-- 4. Requests Table
CREATE TABLE IF NOT EXISTS requests (
    id SERIAL PRIMARY KEY,
    electrician_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(50) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Completed'))
);

-- 5. Request Items Table
CREATE TABLE IF NOT EXISTS request_items (
    id SERIAL PRIMARY KEY,
    request_id INT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    inventory_id INT NOT NULL REFERENCES inventory(id) ON DELETE CASCADE,
    requested_quantity INT NOT NULL CHECK (requested_quantity > 0)
);

-- 6. Allocations Table
CREATE TABLE IF NOT EXISTS allocations (
    id SERIAL PRIMARY KEY,
    request_item_id INT NOT NULL REFERENCES request_items(id) ON DELETE CASCADE,
    allocated_quantity INT NOT NULL CHECK (allocated_quantity >= 0),
    allocated_by UUID NOT NULL REFERENCES users(id),
    allocation_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 7. Usage Table
CREATE TABLE IF NOT EXISTS usage (
    id SERIAL PRIMARY KEY,
    allocation_id INT NOT NULL UNIQUE REFERENCES allocations(id) ON DELETE CASCADE,
    used_quantity INT NOT NULL CHECK (used_quantity >= 0),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_inventory_part_code ON inventory(part_code);
CREATE INDEX IF NOT EXISTS idx_requests_electrician ON requests(electrician_id);
CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
CREATE INDEX IF NOT EXISTS idx_request_items_request ON request_items(request_id);
CREATE INDEX IF NOT EXISTS idx_allocations_request_item ON allocations(request_item_id);
CREATE INDEX IF NOT EXISTS idx_usage_allocation ON usage(allocation_id);

-- Seed Data (Initial Inventory Components)
INSERT INTO inventory (part_name, part_code, category, quantity, unit, minimum_stock)
VALUES 
('STM8s Microcontroller Chip', 'SA0019', 'IC', 150, 'pcs', 20),
('DRV10983 Motor Driver IC', 'SA0021', 'Driver IC', 80, 'pcs', 10),
('Electrolytic Capacitor 10uF (450V)', 'SA0025', 'Capacitor', 500, 'pcs', 50),
('Thick Film Resistor 10k Ohm', 'SA0030', 'Resistor', 1000, 'pcs', 100)
ON CONFLICT (part_code) DO NOTHING;
