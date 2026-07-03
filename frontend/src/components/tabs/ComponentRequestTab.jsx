import React, { useState, useEffect } from 'react';

const ComponentRequestTab = ({ serialNumber, clientLotNo }) => {
  const [inventory, setInventory] = useState([]);
  const [selectedInventoryId, setSelectedInventoryId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [msg, setMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);

  const auth = JSON.parse(localStorage.getItem('ae_auth') || '{}');
  const token = auth.token;
  const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  // Fetch inventory for selection
  const fetchInventory = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/inventory`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setInventory(data.inventory || []);
        if (data.inventory && data.inventory.length > 0) {
          setSelectedInventoryId(data.inventory[0].id);
        }
      }
    } catch (err) {
      console.error('Error fetching inventory:', err);
    }
  };

  // Fetch request history
  const fetchRequests = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/requests`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
      }
    } catch (err) {
      console.error('Error fetching requests:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchInventory();
      fetchRequests();
    }
  }, [token]);

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    setMsg('');
    setErrorMsg('');

    if (!selectedInventoryId || !quantity || quantity <= 0) {
      setErrorMsg('Please select a component and enter a valid quantity.');
      return;
    }

    // Optional constraint checking:
    const selectedItem = inventory.find(i => i.id == selectedInventoryId);
    if (selectedItem && quantity > selectedItem.quantity) {
      setErrorMsg(`Cannot request more than available stock (${selectedItem.quantity} ${selectedItem.unit}).`);
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/api/requests`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          items: [
            {
              inventory_id: parseInt(selectedInventoryId, 10),
              requested_quantity: parseInt(quantity, 10)
            }
          ]
        })
      });

      const data = await res.json();
      if (res.ok) {
        setMsg('✅ Component request successfully submitted to the central queue.');
        setQuantity(1);
        fetchRequests();
        setTimeout(() => setMsg(''), 4000);
      } else {
        setErrorMsg(data.error || 'Failed to submit request.');
      }
    } catch (err) {
      console.error('Submit request error:', err);
      setErrorMsg('Error contacting server.');
    }
  };

  return (
    <div className="container-fluid px-0">
      {/* HEADER ROW */}
      <div className="row mb-3">
        <div className="col-12 border-bottom pb-2">
          <p className="eyebrow text-warning mb-0" style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Part Inventory Requisition
          </p>
          <h5 className="fw-bold text-white m-0">File Hardware Component Request</h5>
        </div>
      </div>

      {/* TOP ROW: SUBMIT REQUEST FORM */}
      <div className="row mb-4">
        <div className="col-12">
          <form className="card border-slate-700 shadow-none p-4 bg-slate-900 text-white" onSubmit={handleRequestSubmit}>
            <h6 className="fw-bold text-white mb-3" style={{ fontSize: '0.95rem' }}>New Requisition Item</h6>
            
            {msg && <div className="alert alert-success py-2 px-3 small rounded-3 mb-3">{msg}</div>}
            {errorMsg && <div className="alert alert-danger py-2 px-3 small rounded-3 mb-3">⚠️ {errorMsg}</div>}
            
            <div className="row align-items-end g-3">
              <div className="col-12 col-md-6">
                <label className="form-label mb-1.5 text-white-50" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Target Component / Part Name</label>
                <select 
                  className="form-select bg-dark text-white border-secondary"
                  value={selectedInventoryId} 
                  onChange={e => setSelectedInventoryId(e.target.value)} 
                  required
                >
                  {inventory.length === 0 ? (
                    <option value="">No parts available in stock</option>
                  ) : (
                    inventory.map(item => (
                      <option key={item.id} value={item.id}>
                        {item.part_name} ({item.part_code}) — Stock: {item.quantity} {item.unit}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="col-12 col-md-3">
                <label className="form-label mb-1.5 text-white-50" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Required Quantity</label>
                <input 
                  type="number" 
                  className="form-control bg-dark text-white border-secondary" 
                  min="1" 
                  value={quantity} 
                  onChange={e => setQuantity(e.target.value)} 
                  required 
                />
              </div>

              <div className="col-12 col-md-3">
                <button className="btn btn-warning w-100 py-2 fw-bold text-dark" type="submit" disabled={inventory.length === 0}>
                  Submit Request
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* BOTTOM ROW: REQUEST HISTORY LOG */}
      <div className="row">
        <div className="col-12">
          <div className="border border-secondary rounded-3 p-4 bg-slate-900 text-white">
            <h6 className="fw-bold text-white mb-3" style={{ fontSize: '0.95rem' }}>My Request History Log</h6>
            <div className="table-responsive bg-slate-900">
              <table className="table table-dark table-striped align-middle mb-0" style={{ fontSize: '0.85rem', width: '100%' }}>
                <thead>
                  <tr>
                    <th className="ps-2">Request Date</th>
                    <th>Part Required</th>
                    <th>Part Code</th>
                    <th>Requested Quantity</th>
                    <th>Allocated Quantity</th>
                    <th>Actual Used</th>
                    <th className="text-center pe-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="7" className="text-center py-3 text-muted">Syncing request history...</td>
                    </tr>
                  ) : requests.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="text-center py-3 text-muted">No requests submitted yet.</td>
                    </tr>
                  ) : (
                    requests.map((r) => (
                      <React.Fragment key={r.id}>
                        {r.items && r.items.map((item, idx) => (
                          <tr key={`${r.id}-${idx}`}>
                            {idx === 0 && (
                              <td className="ps-2 font-monospace" rowSpan={r.items.length}>
                                {new Date(r.request_date).toLocaleDateString()}
                              </td>
                            )}
                            <td className="fw-medium text-white">{item.part_name || 'N/A'}</td>
                            <td><code className="text-warning bg-dark px-1.5 py-0.5 border border-secondary rounded">{item.part_code || 'N/A'}</code></td>
                            <td><span className="badge bg-secondary font-monospace">{item.requested_quantity}</span></td>
                            <td><span className="badge bg-info text-dark font-monospace">{item.allocated_quantity}</span></td>
                            <td><span className="badge bg-success font-monospace">{item.used_quantity || 0}</span></td>
                            {idx === 0 && (
                              <td className="text-center pe-2" rowSpan={r.items.length}>
                                <span className={`badge text-uppercase rounded-1 px-2.5 py-1.5 ${
                                  r.status === 'Approved' ? 'bg-info text-dark' : 
                                  r.status === 'Rejected' ? 'bg-danger text-white' : 
                                  r.status === 'Completed' ? 'bg-success text-white' :
                                  'bg-warning text-dark'
                                }`} style={{ fontSize: '0.7rem', letterSpacing: '0.03em' }}>
                                  {r.status}
                                </span>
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
    </div>
  );
};

export default ComponentRequestTab;