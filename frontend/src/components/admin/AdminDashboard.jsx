import React, { useState } from 'react';

const AdminDashboard = ({ currentUser, users = [], onCreateUser, onRefreshUsers, usersLoading, onLogout }) => {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'user' });
  const [feedback, setFeedback] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Simulated management pipeline array populated with your true Atomberg asset codes
  const [requests, setRequests] = useState([
    {
      id: 1,
      technician: 'Ayush Shrivastava',
      pcb_sr_no: 'SN-DRV109-2026B',
      client_lot_no: 'LOT-2026-NUV',
      part_code: 'SA0021',
      model: 'RENESA-32',
      component_name: 'DRV10983 Motor Driver IC',
      quantity: 2,
      status: 'pending',
      action_by: null
    },
    {
      id: 2,
      technician: 'Aditya Yadav',
      pcb_sr_no: 'SN-STM8S-2026A',
      client_lot_no: 'LOT-2026-STM',
      part_code: 'SA0019',
      model: 'EFFICIO-28',
      component_name: 'STM8s Microcontroller Chip',
      quantity: 1,
      status: 'approved',
      action_by: 'Admin Desk'
    }
  ]);

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await onCreateUser(form);
      if (res && res.success) {
        setFeedback({ type: 'success', text: res.message || 'User account provisioned successfully.' });
        setForm({ name: '', email: '', password: '', role: 'user' });
        if (onRefreshUsers) onRefreshUsers();
      } else {
        setFeedback({ type: 'danger', text: (res && res.error) || 'Failed to create user directory entry.' });
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Internal network exception handling authorization push.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = (requestId, targetStatus) => {
    setRequests(prevRequests =>
      prevRequests.map(req =>
        req.id === requestId
          ? { ...req, status: targetStatus, action_by: currentUser?.name || currentUser?.email || 'System Admin' }
          : req
      )
    );
  };

  return (
    <div className="admin-shell px-4 py-3">
      {/* SECTION 1: GLOBAL TOP BRANDING STATUS HEADER */}
      <header className="admin-header bg-slate-900 border border-slate-800 rounded-3 p-4 mb-4 text-white d-flex justify-content-between align-items-center">
        <div>
          <span className="eyebrow text-warning d-block mb-1">Centralized Command Panel</span>
          <h3 className="fw-bold m-0 tracking-wider">Atomberg Control Gateway</h3>
        </div>
        <div className="d-flex align-items-center gap-3">
          <div className="nav-user-tag px-3 py-1 rounded-2 border border-secondary-subtle bg-slate-800 d-flex align-items-center gap-2">
            <span className="user-dot"></span>
            <span className="font-monospace text-white-50 small" style={{ fontSize: '0.82rem' }}>
              {currentUser?.email || 'admin@atomberg.com'} ({currentUser?.role || 'admin'})
            </span>
          </div>
          <button className="btn btn-sm btn-outline-light border-secondary-subtle px-3 py-1.5 fw-semibold" onClick={onLogout}>
            Close Gateway
          </button>
        </div>
      </header>

      <div className="row g-4">
        {/* SECTION 2: LEFT COLUMN - CREATE NEW STAFF USERS */}
        <div className="col-12 col-lg-4">
          <div className="card shadow-sm border-slate-200 h-100 bg-white" style={{ borderRadius: '12px' }}>
            <div className="card-header bg-white border-bottom-0 p-4 pb-1">
              <p className="eyebrow text-slate-500 mb-1">Identity & Access Access (IAM)</p>
              <h5 className="fw-bold text-slate-900 m-0">Provision New Employee Node</h5>
            </div>
            <div className="card-body p-4 pt-3">
              {feedback && (
                <div className={`alert alert-${feedback.type} py-2 px-3 small rounded-3 mb-3`}>
                  {feedback.text}
                </div>
              )}

              <form onSubmit={handleFormSubmit} className="row g-3">
                <div className="col-12">
                  <label className="form-label mb-1">Full Name</label>
                  <input
                    type="text" name="name" className="form-control" placeholder="Enter operator full name"
                    value={form.name} onChange={handleFormChange} required
                  />
                </div>
                <div className="col-12">
                  <label className="form-label mb-1">Corporate Email Address</label>
                  <input
                    type="email" name="email" className="form-control" placeholder="name@atomberg.com"
                    value={form.email} onChange={handleFormChange} required
                  />
                </div>
                <div className="col-12">
                  <label className="form-label mb-1">Default Password String</label>
                  <input
                    type="password" name="password" className="form-control" placeholder="••••••••"
                    value={form.password} onChange={handleFormChange} required
                  />
                </div>
                <div className="col-12">
                  <label className="form-label mb-1">Assign Clearance Role</label>
                  <select name="role" className="form-select" value={form.role} onChange={handleFormChange}>
                    <option value="user">Floor Technician (User)</option>
                    <option value="admin">Operations Manager (Admin)</option>
                  </select>
                </div>
                <div className="col-12 d-grid mt-4">
                  <button className="btn btn-primary bg-slate-900 border-0 fw-bold py-2.5" type="submit" disabled={submitting}>
                    {submitting ? 'Registering Hash...' : 'Authorize and Deploy Node'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>

        {/* SECTION 3: RIGHT COLUMN - STAFF SECURITY ACTIVE DIRECTORY DIRECTORY */}
        <div className="col-12 col-lg-8">
          <div className="card shadow-sm border-slate-200 h-100 bg-white" style={{ borderRadius: '12px' }}>
            <div className="card-header bg-white border-bottom-0 p-4 pb-1">
              <p className="eyebrow text-slate-500 mb-1">Node Registry</p>
              <h5 className="fw-bold text-slate-900 m-0">Active Team Management Directories</h5>
            </div>
            <div className="card-body p-4 pt-3">
              <div className="table-responsive border border-slate-200 rounded-3">
                <table className="table align-middle mb-0" style={{ fontSize: '0.9rem' }}>
                  <thead className="table-light">
                    <tr>
                      <th className="ps-3">Name String</th>
                      <th>Email Identifier</th>
                      <th>Role Profile</th>
                      <th className="pe-3 text-end">Access Timeline</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersLoading ? (
                      <tr>
                        <td colSpan="4" className="text-center py-4 text-muted font-monospace">Syncing authentication logs...</td>
                      </tr>
                    ) : users.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="text-center py-4 text-muted font-monospace">No personnel configurations found.</td>
                      </tr>
                    ) : (
                      users.map((u) => (
                        <tr key={u.id} className="hover-bg-light">
                          <td className="fw-bold text-slate-900 ps-3">{u.name}</td>
                          <td className="font-monospace text-slate-600">{u.email}</td>
                          <td>
                            <span className={`badge text-uppercase rounded-1 ${u.role === 'admin' ? 'bg-dark text-white' : 'bg-light text-dark border'}`} style={{ fontSize: '0.72rem' }}>
                              {u.role}
                            </span>
                          </td>
                          <td className="pe-3 text-end text-slate-500 font-monospace" style={{ fontSize: '0.8rem' }}>
                            {u.created_at ? new Date(u.created_at).toLocaleDateString() : 'Active Static Node'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 4: ENTIRE LOWER PANELS ROW - LIVE COMPONENT REQUISITION PIPELINE SCREEN */}
        <div className="col-12 mt-4">
          <section className="card shadow-sm border-slate-200 bg-white" style={{ borderRadius: '12px' }}>
            <div className="card-header bg-white border-bottom-0 p-4 pb-2">
              <p className="eyebrow text-slate-500 mb-1">Authorization Desk</p>
              <h5 className="fw-bold text-slate-800 m-0">Pending Component Requisition Pipeline</h5>
            </div>
            <div className="card-body p-4 pt-2">
              <div className="table-responsive border border-slate-200 rounded-3">
                <table className="table align-middle mb-0" style={{ fontSize: '0.9rem' }}>
                  <thead className="table-light">
                    <tr>
                      <th className="ps-3">Technician</th>
                      <th>PCB Serial Target</th>
                      <th>Model Variant</th>
                      <th>Part Code</th>
                      <th>Component / Part Request</th>
                      <th>Qty</th>
                      <th>Status State</th>
                      <th className="pe-3 text-end">Administrative Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.length === 0 ? (
                      <tr>
                        <td colSpan="8" className="text-center py-4 text-muted font-monospace">
                          No hardware request items submitted in the queue pool.
                        </td>
                      </tr>
                    ) : (
                      requests.map((req) => (
                        <tr key={req.id}>
                          <td className="fw-bold text-slate-900 ps-3">{req.technician}</td>
                          <td><code className="text-dark fw-bold">{req.pcb_sr_no}</code></td>
                          <td><span className="text-muted small">{req.model}</span></td>
                          <td><code className="bg-light px-1 border rounded">{req.part_code}</code></td>
                          <td className="fw-semibold text-slate-800">{req.component_name}</td>
                          <td><span className="badge bg-slate-200 text-dark font-monospace">{req.quantity}</span></td>
                          <td>
                            <span className={`badge text-uppercase rounded-1 px-2 py-1 ${
                              req.status === 'approved' ? 'bg-success-subtle text-success' : 
                              req.status === 'rejected' ? 'bg-danger-subtle text-danger' : 
                              'bg-warning-subtle text-warning-emphasis'
                            }`} style={{ fontSize: '0.72rem' }}>
                              {req.status}
                            </span>
                          </td>
                          <td className="pe-3 text-end">
                            {req.status === 'pending' ? (
                              <div className="d-inline-flex gap-2">
                                <button className="btn btn-sm btn-success px-2.5 py-1" style={{ fontSize: '0.8rem' }} onClick={() => handleAction(req.id, 'approved')}>
                                  Approve
                                </button>
                                <button className="btn btn-sm btn-danger px-2.5 py-1" style={{ fontSize: '0.8rem' }} onClick={() => handleAction(req.id, 'rejected')}>
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <small className="text-muted font-monospace" style={{ fontSize: '0.8rem' }}>Verified by {req.action_by}</small>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>

      </div>
    </div>
  );
};

export default AdminDashboard;