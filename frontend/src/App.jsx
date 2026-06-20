import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PCBFrontend from './PCBFrontend';
import LoginPage from './components/auth/LoginPage';
import AdminDashboard from './components/admin/AdminDashboard';
import './App.css';

const STORAGE_KEYS = { AUTH: 'ae_auth' };
const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

const safeParse = (value, fallback) => {
  if (!value) return fallback;
  try {
    return JSON.parse(value) ?? fallback;
  } catch (err) {
    console.warn('Failed to parse stored value', err);
    return fallback;
  }
};

function App() {
  const [auth, setAuth] = useState(() => safeParse(localStorage.getItem(STORAGE_KEYS.AUTH), null));
  const [authError, setAuthError] = useState('');
  const [booting, setBooting] = useState(true);
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);

  const authHeaders = useMemo(() => {
    return auth?.token ? { Authorization: `Bearer ${auth.token}` } : {};
  }, [auth?.token]);

  const persistAuth = (payload) => {
    if (payload) {
      localStorage.setItem(STORAGE_KEYS.AUTH, JSON.stringify(payload));
    } else {
      localStorage.removeItem(STORAGE_KEYS.AUTH);
    }
  };

  const handleLogout = useCallback(() => {
    setAuth(null);
    setAuthError('');
    persistAuth(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!auth?.token) {
        if (!cancelled) setBooting(false);
        return;
      }
      try {
        const res = await fetch(`${API_BASE}/api/auth/me`, {
          headers: {
            Authorization: `Bearer ${auth.token}`,
            'Content-Type': 'application/json'
          }
        });
        if (!res.ok) throw new Error('Session expired');
        const data = await res.json();
        if (!cancelled) {
          setAuth({ token: auth.token, user: data.user });
          persistAuth({ token: auth.token, user: data.user });
        }
      } catch (err) {
        console.warn('Session verification failed', err);
        if (!cancelled) handleLogout();
      } finally {
        if (!cancelled) setBooting(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [API_BASE, auth?.token, handleLogout]);

  const fetchUsers = useCallback(async () => {
    if (!auth?.token) return;
    setUsersLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/users`, { headers: authHeaders });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (!res.ok) throw new Error('Failed to load users');
      const data = await res.json();
      setUsers(data.users || []);
    } catch (err) {
      console.error(err);
    } finally {
      setUsersLoading(false);
    }
  }, [API_BASE, auth?.token, authHeaders, handleLogout]);

  useEffect(() => {
    if (auth?.user?.role === 'admin') {
      fetchUsers();
    }
  }, [auth?.user?.role, fetchUsers]);

  const handleLogin = async (email, password) => {
    setAuthError('');
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Login failed');
        return false;
      }
      setAuth({ token: data.token, user: data.user });
      persistAuth({ token: data.token, user: data.user });
      return true;
    } catch (err) {
      console.log(err, API_BASE);
      setAuthError('Unable to reach server');
      return false;
    }
  };

  const handleCreateUser = async (payload) => {
    if (!auth?.token) throw new Error('Not authenticated');
    const res = await fetch(`${API_BASE}/api/auth/register`, {
      method: 'POST',
      headers: {
        ...authHeaders,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to create user');
    }
    fetchUsers();
    return data.user;
  };

  const handleForgotPassword = async (email) => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, message: data.error || 'Unable to start reset flow' };
      }
      return {
        success: true,
        message: data.message || 'If an account exists, a reset link has been generated.',
        resetToken: data.resetToken,
        expiresAt: data.expiresAt
      };
    } catch (err) {
      return { success: false, message: 'Unable to reach server' };
    }
  };

  const handleResetPassword = async (token, newPassword) => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword })
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, message: data.error || 'Unable to reset password' };
      }
      return { success: true, message: data.message || 'Password reset successful.' };
    } catch (err) {
      return { success: false, message: 'Unable to reach server' };
    }
  };

  const sortedUsers = useMemo(
    () => [...users].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)),
    [users]
  );

  if (booting) {
    return (
      <div className="app-shell d-flex align-items-center justify-content-center text-muted">
        Validating session...
      </div>
    );
  }

  if (!auth?.user) {
    return (
      <LoginPage
        onLogin={handleLogin}
        errorMessage={authError}
        onForgotPassword={handleForgotPassword}
        onResetPassword={handleResetPassword}
      />
    );
  }

  if (auth.user.role === 'admin') {
    return (
      <AdminDashboard
        currentUser={auth.user}
        token={auth.token}
        users={sortedUsers}
        onCreateUser={handleCreateUser}
        onRefreshUsers={fetchUsers}
        usersLoading={usersLoading}
        onLogout={handleLogout}
      />
    );
  }

  if (booting) {
    return (
      <div className="app-shell d-flex align-items-center justify-content-center text-muted font-monospace">
        <div className="spinner-border spinner-border-sm me-2" role="status"></div>
        Validating secure system session...
      </div>
    );
  }

  if (!auth?.user) {
    return (
      <LoginPage
        onLogin={handleLogin}
        errorMessage={authError}
        onForgotPassword={handleForgotPassword}
        onResetPassword={handleResetPassword}
      />
    );
  }

  if (auth.user.role === 'admin') {
    return (
      <AdminDashboard
        currentUser={auth.user}
        token={auth.token}
        users={sortedUsers}
        onCreateUser={handleCreateUser}
        onRefreshUsers={fetchUsers}
        usersLoading={usersLoading}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="app-shell">
      {/* ENTERPRISE HORIZONTAL TOP NAVBAR */}
      <header className="app-header shadow-sm border-0 d-flex justify-content-between align-items-center px-4 py-3">
        <div className="d-flex align-items-center">
          <div className="border-start border-3 border-warning ps-3">
            <p className="eyebrow tracking-wider font-monospace mb-0.5" style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: '600' }}>
              PCB Operational Environment
            </p>
            <h4 className="fw-bold m-0 text-white tracking-tight" style={{ fontSize: '1.25rem' }}>
              Welcome back, <span style={{ color: '#f8fafc' }}>{auth.user.name || 'Technician'}</span>
            </h4>
          </div>
        </div>
        
        <div className="d-flex align-items-center gap-3">
          {/* REBUILT CLEAN USER TAG */}
          <div className="nav-user-tag d-flex align-items-center gap-2 px-3 py-2 rounded-2">
            <span className="user-dot"></span>
            <span className="text-uppercase font-monospace text-white fw-bold" style={{ letterSpacing: '0.06em', fontSize: '0.75rem' }}>
              {auth.user.role}
            </span>
          </div>

          <button 
            className="btn btn-sm btn-outline-light px-3 py-2 fw-semibold" 
            style={{ borderRadius: '6px', fontSize: '0.82rem', transition: 'all 0.15s ease' }}
            onClick={handleLogout}
          >
            Sign Out
          </button>
        </div>
      </header>

      {/* WORKSPACE MAIN CANVAS BODY */}
      <main className="app-content card shadow-sm border-slate-200 p-4">
        <PCBFrontend auth={auth} />
      </main>
    </div>
  );
}

export default App;



