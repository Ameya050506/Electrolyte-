import React, { useState } from 'react';

const LoginPage = ({ onLogin, errorMessage, onForgotPassword, onResetPassword }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showResetPanel, setShowResetPanel] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [resetError, setResetError] = useState('');
  const [isResetSubmitting, setIsResetSubmitting] = useState(false);
  const [devToken, setDevToken] = useState('');
  const [devExpiresAt, setDevExpiresAt] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    await onLogin(email, password);
    setIsSubmitting(false);
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setResetMessage('');
    setResetError('');
    setDevToken('');
    setDevExpiresAt('');
    setIsResetSubmitting(true);

    const result = (await onForgotPassword?.(forgotEmail)) || { success: false, message: 'Unable to start reset flow' };
    if (!result.success) {
      setResetError(result.message || 'Unable to start reset flow');
    } else {
      setResetMessage(result.message || 'If an account exists, a reset link has been generated.');
      if (result.resetToken) {
        setResetToken(result.resetToken);
        setDevToken(result.resetToken);
      }
      if (result.expiresAt) {
        setDevExpiresAt(result.expiresAt);
      }
    }
    setIsResetSubmitting(false);
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setResetMessage('');
    setResetError('');

    if (!resetToken || !newPassword) {
      setResetError('Reset token and new password are required.');
      return;
    }

    setIsResetSubmitting(true);
    const result = (await onResetPassword?.(resetToken, newPassword)) || { success: false, message: 'Unable to reset password' };
    if (!result.success) {
      setResetError(result.message || 'Unable to reset password');
    } else {
      setResetMessage(result.message || 'Password reset successful. You can now log in.');
      setResetToken('');
      setNewPassword('');
    }
    setIsResetSubmitting(false);
  };

  return (
    <div className="auth-wrapper">
      {/* SLIM MINIMALIST TOP BRANDING RECTANGLE */}
      <div className="auth-top-bar d-flex justify-content-between align-items-center px-4 py-2.5 shadow-sm">
        <div className="d-flex align-items-center gap-2">
          <span className="brand-indicator"></span>
          <span className="font-monospace fw-bold tracking-wider text-white" style={{ fontSize: '0.85rem' }}>
            ATOMBERG INDUSTRIAL SYSTEM NETWORK
          </span>
        </div>
        <span className="font-monospace text-muted opacity-75 d-none d-sm-inline" style={{ fontSize: '0.72rem' }}>
          SECURE NODE GATEWAY v1.0
        </span>
      </div>

      {/* PERFECTLY CENTERED MAIN LOGIN CARD */}
      <div className="auth-container">
        <div className="auth-card card border-slate-200 shadow-sm">
          <div className="card-body p-4.5">
            <div className="d-flex justify-content-between align-items-start mb-4">
              <div>
                <p className="eyebrow text-slate-500 mb-1">Access Protocol</p>
                <h4 className="fw-bold text-slate-900 m-0">Account Gateway</h4>
              </div>
              <span className="badge bg-slate-900 text-uppercase rounded-2 px-2.5 py-1.5" style={{ fontSize: '0.7rem' }}>
                SYS_AUTH
              </span>
            </div>

            {errorMessage && <div className="alert alert-danger py-2.5 px-3 small rounded-3 mb-3">{errorMessage}</div>}

            <form className="row g-3" onSubmit={handleSubmit}>
              <div className="col-12">
                <label className="form-label mb-1.5">Corporate Email</label>
                <input
                  type="email"
                  className="form-control"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@atomberg.com"
                  required
                />
              </div>
              <div className="col-12">
                <label className="form-label mb-1.5">Password</label>
                <input
                  type="password"
                  className="form-control"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>
              <div className="col-12 d-grid mt-4">
                <button className="btn btn-primary fw-bold py-2.5 bg-slate-900 border-0" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Authenticating Gateway...' : 'Initialize Gateway'}
                </button>
              </div>
            </form>

            <div className="mt-4 text-center">
              <button
                type="button"
                className="btn btn-link link-secondary text-decoration-none p-0 small fw-semibold"
                style={{ fontSize: '0.84rem' }}
                onClick={() => setShowResetPanel((v) => !v)}
              >
                {showResetPanel ? 'Hide Recovery Console' : 'Forgot Password Sequence?'}
              </button>
            </div>

            {showResetPanel && (
              <div className="mt-3 p-3 bg-light rounded-3 border border-slate-200">
                <p className="fw-bold text-slate-800 small mb-1">Recovery Console</p>
                <div className="text-muted mb-3" style={{ fontSize: '0.78rem' }}>Issue a reset callback or force token registration properties below.</div>

                {resetError && <div className="alert alert-danger py-2 px-3 small">{resetError}</div>}
                {resetMessage && <div className="alert alert-success py-2 px-3 small">{resetMessage}</div>}

                <form className="row g-2" onSubmit={handleForgotPassword}>
                  <div className="col-12">
                    <input
                      type="email"
                      className="form-control form-control-sm"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="Verify operational email"
                      required
                    />
                  </div>
                  <div className="col-12 d-grid">
                    <button className="btn btn-sm btn-outline-dark" type="submit" disabled={isResetSubmitting}>
                      {isResetSubmitting ? 'Processing Call...' : 'Issue Call'}
                    </button>
                  </div>
                </form>

                <form className="row g-2 mt-3 pt-2 border-top" onSubmit={handleResetPassword}>
                  <div className="col-12">
                    <label className="form-label small text-muted mb-1" style={{ fontSize: '0.72rem' }}>Registration Token</label>
                    <input
                      type="text"
                      className="form-control form-control-sm font-monospace"
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      placeholder="Paste authentication hash"
                      required
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label small text-muted mb-1" style={{ fontSize: '0.72rem' }}>New Secure String</label>
                    <input
                      type="password"
                      className="form-control form-control-sm"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 8 identifiers"
                      required
                    />
                  </div>
                  <div className="col-12 d-grid">
                    <button className="btn btn-sm btn-dark" type="submit" disabled={isResetSubmitting}>
                      {isResetSubmitting ? 'Overriding Hash...' : 'Register Hash Override'}
                  </button>
                </div>
              </form>

                {devToken && (
                  <div className="alert alert-warning p-2.5 mt-3 mb-0" style={{ fontSize: '0.78rem' }}>
                    <div className="fw-bold mb-1">Local Sandbox Trap Token:</div>
                    <code className="d-block bg-white p-1 text-break rounded border font-monospace mb-1">{devToken}</code>
                    {devExpiresAt && <div className="text-muted text-end" style={{ fontSize: '0.72rem' }}>TTL: {devExpiresAt}</div>}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;