import React, { useState, useEffect } from 'react';
import MasterBomManagement from './MasterBomManagement';

const AdminDashboard = ({ currentUser, users = [], onCreateUser, onRefreshUsers, usersLoading, onLogout }) => {
  const [activeTab, setActiveTab] = useState('iam'); // iam, inventory, requests, reports, bom

  // IAM state
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'user' });
  const [feedback, setFeedback] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Inventory state
  const [inventoryList, setInventoryList] = useState([]);
  const [invLoading, setInvLoading] = useState(false);
  const [invForm, setInvForm] = useState({ id: null, part_name: '', part_code: '', category: '', quantity: 0, unit: 'pcs', minimum_stock: 10, make: '', manufacturer: '' });
  const [invFeedback, setInvFeedback] = useState(null);
  const [editingInv, setEditingInv] = useState(false);

  // Requests state
  const [requests, setRequests] = useState([]);
  const [reqLoading, setReqLoading] = useState(false);
  const [allocationQuantities, setAllocationQuantities] = useState({}); // { [request_item_id]: qty }
  const [reqFeedback, setReqFeedback] = useState(null);
  const [selectedRequest, setSelectedRequest] = useState(null);

  // Stats state
  const [stats, setStats] = useState({ total_inventory_items: 0, pending_requests: 0, approved_requests: 0, low_stock_items: 0 });

  // Reports state
  const [reportsData, setReportsData] = useState({ inventory: [], allocations_usage: [] });
  const [reportsLoading, setReportsLoading] = useState(false);

  const auth = JSON.parse(localStorage.getItem('ae_auth') || '{}');
  const token = auth.token;
  const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  // API Call helper
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };

  // Fetch Dashboard statistics
  const fetchStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/dashboard/stats`, { headers });
      if (res.ok) {
        const data = await res.json();
        setStats(data.stats);
      }
    } catch (err) {
      console.error('Error fetching stats:', err);
    }
  };

  // Fetch Inventory items
  const fetchInventory = async () => {
    setInvLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/inventory`, { headers });
      if (res.ok) {
        const data = await res.json();
        setInventoryList(data.inventory || []);
      }
    } catch (err) {
      console.error('Error fetching inventory:', err);
    } finally {
      setInvLoading(false);
    }
  };

  // Fetch Requests
  const fetchRequests = async () => {
    setReqLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/requests`, { headers });
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
      }
    } catch (err) {
      console.error('Error fetching requests:', err);
    } finally {
      setReqLoading(false);
    }
  };

  // Fetch Reports
  const fetchReports = async () => {
    setReportsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/dashboard/reports`, { headers });
      if (res.ok) {
        const data = await res.json();
        setReportsData(data.reports || { inventory: [], allocations_usage: [] });
      }
    } catch (err) {
      console.error('Error fetching reports:', err);
    } finally {
      setReportsLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchStats();
      if (activeTab === 'inventory') fetchInventory();
      if (activeTab === 'requests') fetchRequests();
      if (activeTab === 'reports') fetchReports();
    }
  }, [token, activeTab]);

  // Handle IAM submit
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
      if (res) {
        setFeedback({ type: 'success', text: 'User account provisioned successfully.' });
        setForm({ name: '', email: '', password: '', role: 'user' });
        if (onRefreshUsers) onRefreshUsers();
      } else {
        setFeedback({ type: 'danger', text: 'Failed to create user directory entry.' });
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Internal network exception.' });
    } finally {
      setSubmitting(false);
    }
  };

  // Inventory forms handlers
  const handleInvChange = (e) => {
    const { name, value } = e.target;
    setInvForm(prev => ({ ...prev, [name]: value }));
  };

  const handleInvSubmit = async (e) => {
    e.preventDefault();
    setInvFeedback(null);

    const payload = {
      part_name: invForm.part_name,
      part_code: invForm.part_code,
      category: invForm.category,
      quantity: parseInt(invForm.quantity, 10),
      unit: invForm.unit,
      minimum_stock: parseInt(invForm.minimum_stock, 10),
      make: invForm.make,
      manufacturer: invForm.manufacturer
    };

    try {
      let res;
      if (editingInv) {
        res = await fetch(`${API_BASE}/api/inventory/${invForm.id}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(payload)
        });
      } else {
        res = await fetch(`${API_BASE}/api/inventory`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload)
        });
      }

      const data = await res.json();
      if (res.ok) {
        setInvFeedback({ type: 'success', text: editingInv ? 'Part updated successfully.' : 'New part added to inventory.' });
        setInvForm({ id: null, part_name: '', part_code: '', category: '', quantity: 0, unit: 'pcs', minimum_stock: 10, make: '', manufacturer: '' });
        setEditingInv(false);
        fetchInventory();
        fetchStats();
      } else {
        setInvFeedback({ type: 'danger', text: data.error || 'Failed to save part.' });
      }
    } catch (err) {
      setInvFeedback({ type: 'danger', text: 'Server error saving part.' });
    }
  };

  const handleEditClick = (item) => {
    setInvForm(item);
    setEditingInv(true);
  };

  const handleDeleteClick = async (id) => {
    if (!window.confirm('Are you sure you want to delete this component from the inventory registry?')) return;
    try {
      const res = await fetch(`${API_BASE}/api/inventory/${id}`, {
        method: 'DELETE',
        headers
      });
      if (res.ok) {
        setInvFeedback({ type: 'success', text: 'Item deleted from inventory successfully.' });
        fetchInventory();
        fetchStats();
      } else {
        const data = await res.json();
        setInvFeedback({ type: 'danger', text: data.error || 'Failed to delete.' });
      }
    } catch (err) {
      setInvFeedback({ type: 'danger', text: 'Server error deleting component.' });
    }
  };

  // Requests Approvals & Allocations
  const handleAllocQtyChange = (itemId, val) => {
    setAllocationQuantities(prev => ({
      ...prev,
      [itemId]: val
    }));
  };

  const handleApprove = async (reqId, items) => {
    setReqFeedback(null);
    const allocationsList = [];

    // Verify all allocation inputs
    for (const item of items) {
      const qty = allocationQuantities[item.request_item_id];
      if (qty === undefined || qty === '' || parseInt(qty, 10) < 0) {
        setReqFeedback({ type: 'danger', text: 'Please enter valid non-negative allocation quantities for all items.' });
        return;
      }
      allocationsList.push({
        request_item_id: item.request_item_id,
        allocated_quantity: parseInt(qty, 10)
      });
    }

    try {
      const res = await fetch(`${API_BASE}/api/requests/${reqId}/approve`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ allocations: allocationsList })
      });
      const data = await res.json();
      if (res.ok) {
        setReqFeedback({ type: 'success', text: 'Request approved and quantities allocated successfully.' });
        fetchRequests();
        fetchStats();
      } else {
        setReqFeedback({ type: 'danger', text: data.error || 'Failed to approve request.' });
      }
    } catch (err) {
      setReqFeedback({ type: 'danger', text: 'Server error processing approval.' });
    }
  };

  const handleReject = async (reqId) => {
    if (!window.confirm('Reject this component request?')) return;
    setReqFeedback(null);
    try {
      const res = await fetch(`${API_BASE}/api/requests/${reqId}/reject`, {
        method: 'POST',
        headers
      });
      if (res.ok) {
        setReqFeedback({ type: 'success', text: 'Request rejected successfully.' });
        fetchRequests();
        fetchStats();
      } else {
        const data = await res.json();
        setReqFeedback({ type: 'danger', text: data.error || 'Failed to reject.' });
      }
    } catch (err) {
      setReqFeedback({ type: 'danger', text: 'Server error rejecting request.' });
    }
  };

  return (
    <div className="admin-shell px-4 py-3 bg-slate-950 text-white min-h-screen">
      {/* CENTRAL BRANDING STATUS HEADER */}
      <header className="admin-header bg-slate-900 border border-slate-800 rounded-3 p-4 mb-4 text-white d-flex justify-content-between align-items-center">
        <div>
          <span className="eyebrow text-warning d-block mb-1">Centralized Command Panel</span>
          <h3 className="fw-bold m-0 tracking-wider">Atomberg Control Gateway</h3>
        </div>
        <div className="d-flex align-items-center gap-3">
          <div className="nav-user-tag px-3 py-1 rounded-2 border border-secondary-subtle bg-slate-800 d-flex align-items-center gap-2">
            <span className="user-dot"></span>
            <span className="font-monospace text-white-50 small" style={{ fontSize: '0.82rem' }}>
              {currentUser?.email || 'admin@atomberg.local'} ({currentUser?.role || 'admin'})
            </span>
          </div>
          <button className="btn btn-sm btn-outline-light border-secondary-subtle px-3 py-1.5 fw-semibold" onClick={onLogout}>
            Close Gateway
          </button>
        </div>
      </header>

      {/* STATS KPIs CARDS */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-3">
          <div className="card bg-slate-900 border-secondary p-3 text-white">
            <small className="text-white-50 text-uppercase fw-semibold" style={{ fontSize: '0.72rem' }}>Total Parts Cataloged</small>
            <h4 className="fw-bold font-monospace text-warning m-0 mt-1">{stats.total_inventory_items}</h4>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="card bg-slate-900 border-secondary p-3 text-white">
            <small className="text-white-50 text-uppercase fw-semibold" style={{ fontSize: '0.72rem' }}>Pending Requests</small>
            <h4 className="fw-bold font-monospace text-warning m-0 mt-1">{stats.pending_requests}</h4>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="card bg-slate-900 border-secondary p-3 text-white">
            <small className="text-white-50 text-uppercase fw-semibold" style={{ fontSize: '0.72rem' }}>Approved Requests</small>
            <h4 className="fw-bold font-monospace text-warning m-0 mt-1">{stats.approved_requests}</h4>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="card bg-slate-900 border-secondary p-3 text-white">
            <small className="text-white-50 text-uppercase fw-semibold" style={{ fontSize: '0.72rem' }}>Low Stock Items</small>
            <h4 className={`fw-bold font-monospace m-0 mt-1 ${stats.low_stock_items > 0 ? 'text-danger' : 'text-success'}`}>{stats.low_stock_items}</h4>
          </div>
        </div>
      </div>

      {/* DASHBOARD TAB SELECTOR */}
      <div className="d-flex gap-2 border-bottom border-secondary mb-4 pb-2">
        <button className={`btn btn-sm ${activeTab === 'iam' ? 'btn-warning text-dark font-weight-bold' : 'btn-outline-light'}`} onClick={() => setActiveTab('iam')}>
          Staff Directory & IAM
        </button>
        <button className={`btn btn-sm ${activeTab === 'inventory' ? 'btn-warning text-dark font-weight-bold' : 'btn-outline-light'}`} onClick={() => setActiveTab('inventory')}>
          Inventory Registry
        </button>
        <button className={`btn btn-sm ${activeTab === 'requests' ? 'btn-warning text-dark font-weight-bold' : 'btn-outline-light'}`} onClick={() => setActiveTab('requests')}>
          Requisition Queue {stats.pending_requests > 0 && <span className="badge bg-danger ms-1">{stats.pending_requests}</span>}
        </button>
        <button className={`btn btn-sm ${activeTab === 'reports' ? 'btn-warning text-dark font-weight-bold' : 'btn-outline-light'}`} onClick={() => setActiveTab('reports')}>
          History & Reports
        </button>
        <button className={`btn btn-sm ${activeTab === 'bom' ? 'btn-warning text-dark font-weight-bold' : 'btn-outline-light'}`} onClick={() => setActiveTab('bom')}>
          Master BOM Management
        </button>
      </div>

      {/* MAIN VIEW AREA CONTAINER */}
      <div className="row g-4">
        {/* TAB Master BOM */}
        {activeTab === 'bom' && (
          <div className="col-12 animate-fade-in">
            <MasterBomManagement />
          </div>
        )}

        {/* TAB 1: IAM (STAFF DIRECTORY) */}
        {activeTab === 'iam' && (
          <>
            <div className="col-12 col-lg-4">
              <div className="card bg-slate-900 border-secondary h-100 text-white" style={{ borderRadius: '12px' }}>
                <div className="card-header bg-transparent border-0 p-4 pb-1">
                  <p className="eyebrow text-warning mb-1">Identity & Access Management (IAM)</p>
                  <h5 className="fw-bold text-white m-0">Provision New Employee Node</h5>
                </div>
                <div className="card-body p-4 pt-3">
                  {feedback && <div className={`alert alert-${feedback.type} py-2 px-3 small rounded-3 mb-3`}>{feedback.text}</div>}
                  <form onSubmit={handleFormSubmit} className="row g-3">
                    <div className="col-12">
                      <label className="form-label mb-1">Full Name</label>
                      <input type="text" name="name" className="form-control bg-dark text-white border-secondary" placeholder="Enter operator full name" value={form.name} onChange={handleFormChange} required />
                    </div>
                    <div className="col-12">
                      <label className="form-label mb-1">Corporate Email Address</label>
                      <input type="email" name="email" className="form-control bg-dark text-white border-secondary" placeholder="name@atomberg.com" value={form.email} onChange={handleFormChange} required />
                    </div>
                    <div className="col-12">
                      <label className="form-label mb-1">Default Password String</label>
                      <input type="password" name="password" className="form-control bg-dark text-white border-secondary" placeholder="••••••••" value={form.password} onChange={handleFormChange} required />
                    </div>
                    <div className="col-12">
                      <label className="form-label mb-1">Assign Clearance Role</label>
                      <select name="role" className="form-select bg-dark text-white border-secondary" value={form.role} onChange={handleFormChange}>
                        <option value="user">Floor Technician (User)</option>
                        <option value="electrician">Electrician (Specialist)</option>
                        <option value="admin">Operations Manager (Admin)</option>
                      </select>
                    </div>
                    <div className="col-12 d-grid mt-4">
                      <button className="btn btn-warning text-dark fw-bold py-2.5" type="submit" disabled={submitting}>
                        {submitting ? 'Registering Hash...' : 'Authorize and Deploy Node'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>

            <div className="col-12 col-lg-8">
              <div className="card bg-slate-900 border-secondary h-100 text-white" style={{ borderRadius: '12px' }}>
                <div className="card-header bg-transparent border-0 p-4 pb-1">
                  <p className="eyebrow text-warning mb-1">Node Registry</p>
                  <h5 className="fw-bold text-white m-0">Active Team Management Directories</h5>
                </div>
                <div className="card-body p-4 pt-3">
                  <div className="table-responsive border border-secondary rounded-3">
                    <table className="table table-dark align-middle mb-0" style={{ fontSize: '0.9rem' }}>
                      <thead>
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
                            <tr key={u.id}>
                              <td className="fw-bold text-white ps-3">{u.name}</td>
                              <td className="font-monospace text-white-50">{u.email}</td>
                              <td>
                                <span className={`badge text-uppercase rounded-1 ${u.role === 'admin' ? 'bg-warning text-dark' : 'bg-dark text-white border border-secondary'}`} style={{ fontSize: '0.72rem' }}>
                                  {u.role}
                                </span>
                              </td>
                              <td className="pe-3 text-end text-white-50 font-monospace" style={{ fontSize: '0.8rem' }}>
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
          </>
        )}

        {/* TAB 2: INVENTORY CRUD */}
        {activeTab === 'inventory' && (
          <>
            <div className="col-12 col-lg-4">
              <div className="card bg-slate-900 border-secondary text-white" style={{ borderRadius: '12px' }}>
                <div className="card-header bg-transparent border-0 p-4 pb-1">
                  <p className="eyebrow text-warning mb-1">Catalog Manager</p>
                  <h5 className="fw-bold text-white m-0">{editingInv ? 'Modify Catalog Entry' : 'Catalog New Hardware Component'}</h5>
                </div>
                <div className="card-body p-4 pt-3">
                  {invFeedback && <div className={`alert alert-${invFeedback.type} py-2 px-3 small rounded-3 mb-3`}>{invFeedback.text}</div>}
                  <form onSubmit={handleInvSubmit} className="row g-3">
                    <div className="col-12">
                      <label className="form-label mb-1">UID (Part Code)</label>
                      <input type="text" name="part_code" className="form-control bg-dark text-white border-secondary" placeholder="e.g. UID00001 or SA0019" value={invForm.part_code} onChange={handleInvChange} required disabled={editingInv} />
                    </div>
                    <div className="col-12">
                      <label className="form-label mb-1">Component Description</label>
                      <input type="text" name="part_name" className="form-control bg-dark text-white border-secondary" placeholder="e.g. 100nF 0805 Capacitor" value={invForm.part_name} onChange={handleInvChange} required />
                    </div>
                    <div className="col-6">
                      <label className="form-label mb-1">Make</label>
                      <input type="text" name="make" className="form-control bg-dark text-white border-secondary" placeholder="e.g. Yageo" value={invForm.make || ''} onChange={handleInvChange} />
                    </div>
                    <div className="col-6">
                      <label className="form-label mb-1">Manufacturer</label>
                      <input type="text" name="manufacturer" className="form-control bg-dark text-white border-secondary" placeholder="e.g. ST" value={invForm.manufacturer || ''} onChange={handleInvChange} />
                    </div>
                    <div className="col-12">
                      <label className="form-label mb-1">Category Group (Auto-assigned)</label>
                      <input type="text" name="category" className="form-control bg-dark text-white border-secondary" placeholder="e.g. Capacitors, Resistors" value={invForm.category || ''} onChange={handleInvChange} disabled />
                    </div>
                    <div className="col-6">
                      <label className="form-label mb-1">Physical Stock</label>
                      <input type="number" name="quantity" className="form-control bg-dark text-white border-secondary" min="0" value={invForm.quantity} onChange={handleInvChange} required />
                    </div>
                    <div className="col-6">
                      <label className="form-label mb-1">Unit</label>
                      <input type="text" name="unit" className="form-control bg-dark text-white border-secondary" placeholder="pcs" value={invForm.unit} onChange={handleInvChange} required />
                    </div>
                    <div className="col-12">
                      <label className="form-label mb-1">Minimum Alert Threshold</label>
                      <input type="number" name="minimum_stock" className="form-control bg-dark text-white border-secondary" min="0" value={invForm.minimum_stock} onChange={handleInvChange} required />
                    </div>
                    <div className="col-12 d-flex gap-2 mt-4">
                      <button className="btn btn-warning text-dark fw-bold w-100 py-2" type="submit">
                        {editingInv ? 'Save Modifications' : 'Create Component Record'}
                      </button>
                      {editingInv && (
                        <button className="btn btn-outline-light w-100 py-2" type="button" onClick={() => {
                          setEditingInv(false);
                          setInvForm({ id: null, part_name: '', part_code: '', category: '', quantity: 0, unit: 'pcs', minimum_stock: 10, make: '', manufacturer: '' });
                        }}>
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                </div>
              </div>
            </div>

            <div className="col-12 col-lg-8">
              <div className="card bg-slate-900 border-secondary text-white shadow-sm" style={{ borderRadius: '12px' }}>
                <div className="card-header bg-transparent border-0 p-4 pb-1">
                  <p className="eyebrow text-warning mb-1">Stock Listing</p>
                  <h5 className="fw-bold text-white m-0">Live Inventory Warehouse Ledger</h5>
                </div>
                <div className="card-body p-4 pt-3">
                  <div className="table-responsive border border-secondary rounded-3">
                    <table className="table table-dark align-middle mb-0" style={{ fontSize: '0.85rem' }}>
                      <thead>
                        <tr>
                          <th className="ps-3">UID</th>
                          <th>Description</th>
                          <th>Make / Mfg</th>
                          <th>In Stock</th>
                          <th>Alert Limit</th>
                          <th className="pe-3 text-end" style={{ width: '130px' }}>Control Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invLoading ? (
                          <tr>
                            <td colSpan="6" className="text-center py-4 text-muted">Syncing warehouse database...</td>
                          </tr>
                        ) : inventoryList.length === 0 ? (
                          <tr>
                            <td colSpan="6" className="text-center py-4 text-muted">No components registered in inventory.</td>
                          </tr>
                        ) : (
                          inventoryList.map((item) => (
                            <tr key={item.id}>
                              <td className="fw-bold text-warning ps-3">{item.uid || item.part_code}</td>
                              <td className="text-white">{item.part_name}</td>
                              <td>
                                <small className="text-white-50 d-block">{item.make || '-'}</small>
                                <small className="text-muted d-block">{item.manufacturer || '-'}</small>
                              </td>
                              <td>
                                <span className={`badge ${item.quantity < item.minimum_stock ? 'bg-danger text-white' : 'bg-success text-white'}`}>
                                  {item.quantity} {item.unit}
                                </span>
                              </td>
                              <td className="font-monospace text-white-50">{item.minimum_stock} {item.unit}</td>
                              <td className="pe-3 text-end">
                                <button className="btn btn-sm btn-outline-warning me-1.5 px-2" onClick={() => handleEditClick(item)}>Edit</button>
                                <button className="btn btn-sm btn-outline-danger px-2" onClick={() => handleDeleteClick(item.id)}>Delete</button>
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
          </>
        )}

        {/* TAB 3: REQUESTS & ALLOCATIONS */}
        {activeTab === 'requests' && (
          <div className="col-12">
            <div className="card bg-slate-900 border-secondary text-white" style={{ borderRadius: '12px' }}>
              <div className="card-header bg-transparent border-0 p-4 pb-1">
                <p className="eyebrow text-warning mb-1">Authorization Desk</p>
                <h5 className="fw-bold text-white m-0">Pending Component Requisition Pipeline</h5>
              </div>
              <div className="card-body p-4 pt-3">
                {reqFeedback && <div className={`alert alert-${reqFeedback.type} py-2 px-3 small rounded-3 mb-3`}>{reqFeedback.text}</div>}
                
                <div className="table-responsive border border-secondary rounded-3">
                  <table className="table table-dark align-middle mb-0" style={{ fontSize: '0.85rem' }}>
                    <thead>
                      <tr>
                        <th className="ps-3">Technician / Electrician</th>
                        <th>Request Date</th>
                        <th>Target PCB</th>
                        <th>Component Details</th>
                        <th>Required Qty</th>
                        <th>Status</th>
                        <th className="pe-3 text-end" style={{ width: '300px' }}>Allocation and Admin Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reqLoading ? (
                        <tr>
                          <td colSpan="7" className="text-center py-4 text-muted">Loading active pipeline items...</td>
                        </tr>
                      ) : requests.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="text-center py-4 text-muted">No component requisition requests found in the system.</td>
                        </tr>
                      ) : (
                        requests.map((req) => (
                          <React.Fragment key={req.id}>
                            {req.items && req.items.map((item, idx) => (
                              <tr key={`${req.id}-${idx}`}>
                                {idx === 0 && (
                                  <td className="ps-3 fw-bold text-white" rowSpan={req.items.length}>
                                    {req.electrician_name} <br/>
                                    <small className="text-white-50 fw-normal font-monospace">{req.electrician_email}</small>
                                  </td>
                                )}
                                {idx === 0 && (
                                  <td className="font-monospace text-white-50" rowSpan={req.items.length}>
                                    {new Date(req.request_date).toLocaleString()}
                                  </td>
                                )}
                                {idx === 0 && (
                                  <td className="font-monospace" rowSpan={req.items.length}>
                                    <div className="d-flex flex-column gap-1 small">
                                      {req.pcb_sr_no ? (
                                        <>
                                          <div><span className="text-white-50">S/N:</span> <code className="text-white">{req.pcb_sr_no}</code></div>
                                          <div><span className="text-white-50">Lot:</span> <code className="text-white">{req.client_lot_no || 'NA'}</code></div>
                                          <div><span className="text-white-50">Model:</span> <span className="badge bg-secondary">{req.pcb_part_code}</span></div>
                                        </>
                                      ) : (
                                        <span className="badge bg-secondary">{req.pcb_part_code || 'N/A'}</span>
                                      )}
                                    </div>
                                  </td>
                                )}
                                <td>
                                  <span className="fw-medium text-white">{item.part_name}</span> <br/>
                                  <code className="text-warning bg-black px-1.5 py-0.5 border border-secondary rounded" style={{ fontSize: '0.72rem' }}>{item.part_code}</code>
                                </td>
                                <td>
                                  <span className="badge bg-secondary font-monospace">{item.requested_quantity}</span>
                                </td>
                                {idx === 0 && (
                                  <td rowSpan={req.items.length}>
                                    <span className={`badge text-uppercase rounded-1 px-2.5 py-1.5 ${
                                      req.status === 'Approved' ? 'bg-info text-dark' : 
                                      req.status === 'Rejected' ? 'bg-danger text-white' : 
                                      req.status === 'Completed' ? 'bg-success text-white' :
                                      'bg-warning text-dark'
                                    }`} style={{ fontSize: '0.7rem', letterSpacing: '0.03em' }}>
                                      {req.status}
                                    </span>
                                  </td>
                                )}
                                {idx === 0 && (
                                  <td className="pe-3 text-end" rowSpan={req.items.length}>
                                    {req.status === 'Pending' ? (
                                      <button className="btn btn-sm btn-warning fw-bold px-3 py-1.5" onClick={() => {
                                        setSelectedRequest(req);
                                        const initialInputs = {};
                                        req.items.forEach(it => {
                                          initialInputs[it.request_item_id] = it.requested_quantity;
                                        });
                                        setAllocationQuantities(prev => ({ ...prev, ...initialInputs }));
                                      }}>
                                        Process Request
                                      </button>
                                    ) : (
                                      <div className="d-flex flex-column align-items-end gap-1">
                                        {req.items.map((it, itemIdx) => (
                                          <div key={itemIdx} className="small font-monospace text-white-50">
                                            {it.part_code}: Allocated <span className="text-warning fw-bold">{it.allocated_quantity}</span> | Used <span className="text-success fw-bold">{it.used_quantity || 0}</span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </td>
                                )}
                              </tr>
                            ))}
                          </React.Fragment>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: REPORTS */}
        {activeTab === 'reports' && (
          <div className="col-12">
            <div className="card bg-slate-900 border-secondary text-white" style={{ borderRadius: '12px' }}>
              <div className="card-header bg-transparent border-0 p-4 pb-1">
                <p className="eyebrow text-warning mb-1">Operations Logs</p>
                <h5 className="fw-bold text-white m-0">Historical Audits & Allocation Reports</h5>
              </div>
              <div className="card-body p-4 pt-3">
                {reportsLoading ? (
                  <p className="text-center text-muted py-4">Generating live database tables...</p>
                ) : (
                  <>
                    <h6 className="fw-bold text-white mb-2 pb-1 border-bottom border-secondary">Allocation & Component Usage History Log</h6>
                    <div className="table-responsive border border-secondary rounded-3 mb-4">
                      <table className="table table-dark align-middle mb-0" style={{ fontSize: '0.8rem' }}>
                        <thead>
                          <tr>
                            <th className="ps-3">Technician</th>
                            <th>Allocated By</th>
                            <th>Part Code / Name</th>
                            <th>Request Qty</th>
                            <th>Allocated Qty</th>
                            <th>Used Quantity</th>
                            <th>Unused Quantity</th>
                            <th>Allocation Date</th>
                            <th className="pe-3 text-end">Usage Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {reportsData.allocations_usage.length === 0 ? (
                            <tr>
                              <td colSpan="9" className="text-center py-3 text-muted">No historical allocations found.</td>
                            </tr>
                          ) : (
                            reportsData.allocations_usage.map((r, i) => (
                              <tr key={i}>
                                <td className="ps-3 fw-bold text-white">{r.electrician_name}</td>
                                <td>{r.allocated_by_name}</td>
                                <td>
                                  <span className="fw-medium text-white">{r.part_name}</span> <br/>
                                  <code className="text-warning bg-black px-1.5 py-0.5 border border-secondary rounded" style={{ fontSize: '0.7rem' }}>{r.part_code}</code>
                                </td>
                                <td><span className="badge bg-secondary font-monospace">{r.requested_quantity}</span></td>
                                <td><span className="badge bg-info text-dark font-monospace">{r.allocated_quantity}</span></td>
                                <td><span className="badge bg-success font-monospace">{r.used_quantity}</span></td>
                                <td>
                                  <span className={`badge font-monospace ${r.unused_quantity > 0 ? 'bg-warning text-dark' : 'bg-light text-dark'}`}>
                                    {r.unused_quantity}
                                  </span>
                                </td>
                                <td className="font-monospace text-white-50">{new Date(r.allocation_date).toLocaleDateString()}</td>
                                <td className="pe-3 text-end font-monospace text-white-50">{r.usage_date ? new Date(r.usage_date).toLocaleString() : 'No usage reported yet'}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    <h6 className="fw-bold text-white mb-2 pb-1 border-bottom border-secondary">Current Stock Alerts</h6>
                    <div className="table-responsive border border-secondary rounded-3">
                      <table className="table table-dark align-middle mb-0" style={{ fontSize: '0.8rem' }}>
                        <thead>
                          <tr>
                            <th className="ps-3">Part Details</th>
                            <th>Code</th>
                            <th>Category</th>
                            <th>Stock Count</th>
                            <th className="pe-3 text-end">Alert Level</th>
                          </tr>
                        </thead>
                        <tbody>
                          {reportsData.inventory.length === 0 ? (
                            <tr>
                              <td colSpan="5" className="text-center py-3 text-muted">No cataloged components.</td>
                            </tr>
                          ) : (
                            reportsData.inventory.map((item) => {
                              const isLow = item.quantity < item.minimum_stock;
                              return (
                                <tr key={item.id}>
                                  <td className="ps-3 fw-bold text-white">{item.part_name}</td>
                                  <td><code className="text-warning bg-black px-1.5 py-0.5 border border-secondary rounded">{item.part_code}</code></td>
                                  <td>{item.category}</td>
                                  <td>
                                    <span className={`badge ${isLow ? 'bg-danger text-white' : 'bg-success text-white'}`}>
                                      {item.quantity} {item.unit}
                                    </span>
                                  </td>
                                  <td className="pe-3 text-end">
                                    {isLow ? (
                                      <span className="text-danger fw-bold">⚠️ CRITICAL STOCK ({item.minimum_stock} req)</span>
                                    ) : (
                                      <span className="text-success fw-semibold">✓ SATISFACTORY</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* RENDER REQUEST ALLOCATION MODAL */}
      {selectedRequest && (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 1050 }} tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered text-white" style={{ maxWidth: '600px' }}>
            <div className="modal-content bg-slate-900 border-secondary">
              <div className="modal-header border-secondary px-4 py-3">
                <div>
                  <small className="text-warning eyebrow">Authorization Desk</small>
                  <h5 className="modal-title fw-bold">Process Requisition Request</h5>
                </div>
                <button type="button" className="btn-close btn-close-white" onClick={() => setSelectedRequest(null)} aria-label="Close"></button>
              </div>
              <div className="modal-body px-4 py-3">
                <div className="p-3 bg-slate-950 border border-secondary rounded-3 mb-3 small">
                  <div className="row g-2">
                    <div className="col-6">
                      <span className="text-white-50 text-uppercase d-block mb-0.5" style={{ fontSize: '0.72rem' }}>Technician</span>
                      <strong className="text-white">{selectedRequest.electrician_name}</strong>
                      <span className="d-block text-white-50" style={{ fontSize: '0.8rem' }}>{selectedRequest.electrician_email}</span>
                    </div>
                    <div className="col-6">
                      <span className="text-white-50 text-uppercase d-block mb-0.5" style={{ fontSize: '0.72rem' }}>Request Date</span>
                      <strong className="text-white">{new Date(selectedRequest.request_date).toLocaleString()}</strong>
                    </div>
                    <div className="col-12 mt-2 pt-2 border-top border-secondary">
                      <span className="text-white-50 text-uppercase d-block mb-0.5" style={{ fontSize: '0.72rem' }}>PCB Under Repair</span>
                      {selectedRequest.pcb_sr_no ? (
                        <div className="row g-2 mt-1">
                          <div className="col-6"><span className="text-white-50">S/N:</span> <code className="text-white font-monospace bg-black px-2 py-0.5 border border-secondary rounded" style={{ fontSize: '0.76rem' }}>{selectedRequest.pcb_sr_no}</code></div>
                          <div className="col-6"><span className="text-white-50">Lot:</span> <code className="text-white font-monospace bg-black px-2 py-0.5 border border-secondary rounded" style={{ fontSize: '0.76rem' }}>{selectedRequest.client_lot_no || 'NA'}</code></div>
                          <div className="col-12 mt-1.5"><span className="text-white-50">Model Code:</span> <span className="badge bg-secondary ms-1">{selectedRequest.pcb_part_code}</span></div>
                        </div>
                      ) : (
                        <code className="text-warning fw-bold font-monospace bg-black px-2 py-0.5 border border-secondary rounded" style={{ fontSize: '0.85rem' }}>
                          {selectedRequest.pcb_part_code || 'N/A'}
                        </code>
                      )}
                    </div>
                  </div>
                </div>

                <h6 className="fw-bold text-white mb-2 pb-1 border-bottom border-secondary" style={{ fontSize: '0.9rem' }}>Component Parts Allocation</h6>
                <div className="d-flex flex-column gap-2" style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  {selectedRequest.items.map((item) => (
                    <div key={item.request_item_id} className="p-3 bg-dark border border-secondary rounded d-flex justify-content-between align-items-center">
                      <div style={{ flex: 1 }}>
                        <span className="fw-semibold text-white d-block" style={{ fontSize: '0.9rem' }}>{item.part_name}</span>
                        <code className="text-warning small bg-black px-1.5 py-0.5 rounded">{item.part_code}</code>
                      </div>
                      <div className="d-flex align-items-center gap-3" style={{ width: '220px' }}>
                        <div className="text-end" style={{ flex: 1 }}>
                          <span className="text-white-50 small d-block">Requested</span>
                          <span className="badge bg-secondary font-monospace">{item.requested_quantity}</span>
                        </div>
                        <div style={{ width: '120px' }}>
                          <label className="text-white-50 small d-block mb-0.5">Allocate Qty</label>
                          <input
                            type="number"
                            className="form-control form-control-sm bg-dark text-white border-secondary text-center font-monospace"
                            min="0"
                            value={allocationQuantities[item.request_item_id] !== undefined ? allocationQuantities[item.request_item_id] : ''}
                            onChange={(e) => handleAllocQtyChange(item.request_item_id, e.target.value)}
                            required
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="modal-footer border-secondary px-4 py-3 d-flex justify-content-between">
                <button type="button" className="btn btn-outline-light px-3" onClick={() => setSelectedRequest(null)}>Cancel</button>
                <div className="d-flex gap-2">
                  <button type="button" className="btn btn-danger fw-bold px-3" onClick={() => { handleReject(selectedRequest.id); setSelectedRequest(null); }}>Reject Request</button>
                  <button type="button" className="btn btn-success fw-bold px-3" onClick={async () => {
                    await handleApprove(selectedRequest.id, selectedRequest.items);
                    setSelectedRequest(null);
                  }}>Approve & Allocate</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;