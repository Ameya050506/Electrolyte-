const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { authenticate, requireRole, generateToken } = require('../middleware/auth');

module.exports = (pool) => {
    const router = express.Router();

    const RESET_TOKEN_TTL_MS = parseInt(process.env.RESET_TOKEN_TTL_MS || `${60 * 60 * 1000}`, 10);

    const sanitizeUser = (row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role,
        provider: row.provider,
        created_at: row.created_at,
        updated_at: row.updated_at
    });

    router.post('/login', async (req, res) => {
        const email = (req.body.email || '').toLowerCase().trim();
        const password = req.body.password || '';

        if (!email || !password) {
            return res.status(400).json({ success: false, error: 'Email and password are required.' });
        }

        try {
            const result = await pool.query('SELECT * FROM users WHERE email = $1 LIMIT 1', [email]);
            const user = result.rows[0];
            if (!user) {
                return res.status(401).json({ success: false, error: 'Invalid credentials.' });
            }

            const ok = await bcrypt.compare(password, user.password_hash || '');
            if (!ok) {
                return res.status(401).json({ success: false, error: 'Invalid credentials.' });
            }

            const token = generateToken(user);
            return res.json({ success: true, token, user: sanitizeUser(user) });
        } catch (err) {
            console.error('Login error:', err);
            return res.status(500).json({ success: false, error: 'Server error' });
        }
    });

    router.post('/forgot-password', async (req, res) => {
        const email = (req.body.email || '').toLowerCase().trim();
        if (!email) {
            return res.status(400).json({ success: false, error: 'Email is required.' });
        }

        const genericResponse = {
            success: true,
            message: 'If an account exists for that email, a reset token has been generated.',
        };

        try {
            const result = await pool.query('SELECT id, email, provider FROM users WHERE email = $1 LIMIT 1', [email]);
            const user = result.rows[0];

            if (!user || user.provider !== 'local') {
                return res.json(genericResponse);
            }

            const rawToken = crypto.randomBytes(32).toString('hex');
            const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
            const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

            await pool.query(
                'UPDATE users SET reset_token_hash = $1, reset_token_expires = $2, updated_at = NOW() WHERE id = $3',
                [hashedToken, expiresAt, user.id]
            );

            const payload = { ...genericResponse };
            if (process.env.NODE_ENV !== 'production') {
                payload.resetToken = rawToken;
                payload.expiresAt = expiresAt.toISOString();
            }

            console.log(`[password-reset] Token issued for ${email}, expires at ${expiresAt.toISOString()}`);
            return res.json(payload);
        } catch (err) {
            console.error('Forgot password error:', err);
            return res.status(500).json({ success: false, error: 'Server error' });
        }
    });

    router.post('/reset-password', async (req, res) => {
        const token = (req.body.token || '').trim();
        const newPassword = req.body.newPassword || '';

        if (!token || !newPassword) {
            return res.status(400).json({ success: false, error: 'Token and new password are required.' });
        }
        if (newPassword.length < 8) {
            return res.status(400).json({ success: false, error: 'Password must be at least 8 characters.' });
        }

        try {
            const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

            const result = await pool.query(
                'SELECT id FROM users WHERE reset_token_hash = $1 AND reset_token_expires > NOW() LIMIT 1',
                [hashedToken]
            );

            const user = result.rows[0];
            if (!user) {
                return res.status(400).json({ success: false, error: 'Invalid or expired token.' });
            }

            const newHash = await bcrypt.hash(newPassword, 12);
            await pool.query(
                'UPDATE users SET password_hash = $1, reset_token_hash = NULL, reset_token_expires = NULL, updated_at = NOW() WHERE id = $2',
                [newHash, user.id]
            );

            return res.json({ success: true, message: 'Password updated. You can now log in.' });
        } catch (err) {
            console.error('Reset password error:', err);
            return res.status(500).json({ success: false, error: 'Server error' });
        }
    });

    router.post('/register', authenticate, requireRole('admin'), async (req, res) => {
        const { name, email, password, role = 'user' } = req.body;
        const normalizedEmail = (email || '').toLowerCase().trim();

        if (!name || !normalizedEmail || !password) {
            return res.status(400).json({ success: false, error: 'Name, email, and password are required.' });
        }
        if (!['admin', 'user'].includes(role)) {
            return res.status(400).json({ success: false, error: 'Role must be admin or user.' });
        }

        try {
            const exists = await pool.query('SELECT id FROM users WHERE email = $1 LIMIT 1', [normalizedEmail]);
            if (exists.rowCount > 0) {
                return res.status(409).json({ success: false, error: 'User already exists.' });
            }

            const hash = await bcrypt.hash(password, 12);
            const insert = await pool.query(
                'INSERT INTO users (name, email, password_hash, role, provider) VALUES ($1, $2, $3, $4, $5) RETURNING *',
                [name, normalizedEmail, hash, role, 'local']
            );

            const user = insert.rows[0];
            return res.status(201).json({ success: true, user: sanitizeUser(user) });
        } catch (err) {
            console.error('Register error:', err);
            return res.status(500).json({ success: false, error: 'Server error' });
        }
    });

    router.get('/users', authenticate, requireRole('admin'), async (req, res) => {
        try {
            const result = await pool.query('SELECT id, name, email, role, provider, created_at, updated_at FROM users ORDER BY created_at DESC');
            return res.json({ success: true, users: result.rows });
        } catch (err) {
            console.error('List users error:', err);
            return res.status(500).json({ success: false, error: 'Server error' });
        }
    });

    router.get('/me', authenticate, async (req, res) => {
        try {
            const result = await pool.query('SELECT id, name, email, role, provider, created_at, updated_at FROM users WHERE id = $1 LIMIT 1', [req.user.id]);
            const user = result.rows[0];
            if (!user) {
                return res.status(404).json({ success: false, error: 'User not found' });
            }
            return res.json({ success: true, user });
        } catch (err) {
            console.error('Me endpoint error:', err);
            return res.status(500).json({ success: false, error: 'Server error' });
        }
    });

    return router;
};
