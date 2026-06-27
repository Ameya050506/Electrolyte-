# Electrolyte — PCB & Electrical Inventory Management System

Electrolyte is a modern, full-stack inventory, parts requisition, allocation, and actual usage tracking system tailored for electrical and PCB repair operators.

---

## Architecture Overview

1. **Frontend**: Vite + React (responsive theme with dark-mode aesthetic).
2. **Backend**: Express + Node.js (RESTful APIs with JWT authentication).
3. **Database**: PostgreSQL (relational storage with transactional safety, indexes, and cascades).

---

## Workflow Diagram

```mermaid
sequenceDiagram
    autonumber
    actor Technician as Electrician/User
    actor Admin as Operations Manager
    participant DB as PostgreSQL Database

    Technician->>Admin: Request parts (e.g. STM8S chip x2)
    Note over Admin: Request is Pending
    Admin->>Admin: Allocate parts from stock (e.g. 2 allocated)
    Note over Admin: Stock remains unchanged in inventory table
    Admin->>Technician: Request is Approved with allocation
    Technician->>Technician: Use components in repair (e.g. 1 used)
    Technician->>DB: Submit usage (used: 1, unused: 1 remains)
    Note over DB: Transaction: inventory decreases by used qty (1)
    Note over DB: Request status transitions to Completed
```

---

## PostgreSQL Database Setup

Run the following SQL commands to create the database, roles, and schema for local development.

```sql
-- Create database
CREATE DATABASE electrolyte;

-- Create application user
CREATE USER electrolyte_user WITH PASSWORD 'password';

-- Grant privileges
GRANT ALL PRIVILEGES ON DATABASE electrolyte TO electrolyte_user;
```

The database tables, indices, constraints, and default seed data are automatically provisioned on the first server start via the backend initializer. Alternatively, you can view or execute the manual commands inside [schema.sql](file:///d:/finelectro/Electrolyte-/schema.sql).

---

## Local Development Guide

### 1. Environment Configuration

The backend environment variable file `backend/.env` is set up with:
```ini
DB_HOST=localhost
DB_PORT=5432
DB_NAME=electrolyte
DB_USER=electrolyte_user
DB_PASSWORD=password
JWT_SECRET=supersecretkey12345!
JWT_EXPIRES_IN=1d
PORT=5000
ADMIN_EMAIL=admin@atomberg.local
ADMIN_PASSWORD=admin123
ADMIN_NAME=Super Admin
```

### 2. Install Dependencies & Launch Backend

```bash
cd backend
npm install
npm run dev
```

### 3. Install Dependencies & Launch Frontend

```bash
cd ../frontend
npm install
npm run dev
```

The website will be active at `http://localhost:5173`. Use the following default admin credentials to login and provision other users:
- **Email**: `admin@atomberg.local`
- **Password**: `admin123`

---

## Backend REST API Endpoints

### Authentication
* `POST /api/auth/login` — Login and receive JWT token.
* `POST /api/auth/register` — Provision a new technician or manager (Admin only).
* `GET /api/auth/users` — List team nodes directory (Admin only).
* `GET /api/auth/me` — Verify current user session details.

### Inventory Control
* `GET /api/inventory` — Fetch inventory items list.
* `POST /api/inventory` — Register a new component part (Admin only).
* `PUT /api/inventory/:id` — Update stock levels or part information (Admin only).
* `DELETE /api/inventory/:id` — Delete a part record (Admin only).

### Requisitions & Workflow
* `GET /api/requests` — View requests list (Technicians see their own; Admins see all).
* `POST /api/requests` — Submit a parts request.
* `POST /api/requests/:id/approve` — Approve request and allocate parts (Admin only).
* `POST /api/requests/:id/reject` — Reject request (Admin only).
* `POST /api/requests/usage` — Report actual parts used (decreases inventory count).

### Dashboard & Analytics
* `GET /api/dashboard/stats` — KPI counts for total parts, pending, approved, and low stock (Admin only).
* `GET /api/dashboard/reports` — Historical audit logs of usages and current stock levels (Admin only).
