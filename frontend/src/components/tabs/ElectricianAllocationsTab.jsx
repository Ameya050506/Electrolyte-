import React, { useState, useEffect } from 'react';

const ElectricianAllocationsTab = () => {
  const [allocations, setAllocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [usageInputs, setUsageInputs] = useState({});
  const [msg, setMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const auth = JSON.parse(localStorage.getItem('ae_auth') || '{}');
  const token = auth.token;
  const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  const fetchAllocations = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/requests`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        // Extract allocated items from requests list
        const list = [];
        data.requests.forEach(req => {
          if (req.status === 'Approved' || req.status === 'Completed') {
            req.items.forEach(item => {
              if (item.allocation_id) {
                list.push({
                  ...item,
                  request_id: req.id,
                  request_date: req.request_date,
                  status: req.status
                });
              }
            });
          }
        });
        setAllocations(list);
      }
    } catch (err) {
      console.error('Error fetching allocations:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchAllocations();
    }
  }, [token]);

  const handleInputChange = (allocId, value) => {
    setUsageInputs(prev => ({
      ...prev,
      [allocId]: value
    }));
  };

  const handleUsageSubmit = async (e, alloc) => {
    e.preventDefault();
    setMsg('');
    setErrorMsg('');

    const value = usageInputs[alloc.allocation_id];
    if (value === undefined || value === '') {
      setErrorMsg('Please enter a usage quantity.');
      return;
    }

    const usedQty = parseInt(value, 10);
    if (isNaN(usedQty) || usedQty < 0) {
      setErrorMsg('Please enter a valid non-negative number.');
      return;
    }

    if (usedQty > alloc.allocated_quantity) {
      setErrorMsg(`Used quantity (${usedQty}) cannot exceed allocated quantity (${alloc.allocated_quantity}).`);
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/api/requests/usage`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          allocation_id: alloc.allocation_id,
          used_quantity: usedQty
        })
      });

      const data = await res.json();
      if (res.ok) {
        setMsg(`✅ Usage for ${alloc.part_name} reported successfully.`);
        fetchAllocations();
        setUsageInputs(prev => ({ ...prev, [alloc.allocation_id]: '' }));
        setTimeout(() => setMsg(''), 4000);
      } else {
        setErrorMsg(data.error || 'Failed to submit usage.');
      }
    } catch (err) {
      console.error('Usage submission error:', err);
      setErrorMsg('Error contacting server.');
    }
  };

  return (
    <div className="container-fluid px-0">
      {/* HEADER ROW */}
      <div className="row mb-3">
        <div className="col-12 border-bottom pb-2">
          <p className="eyebrow text-warning mb-0" style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Allocations & Usage
          </p>
          <h5 className="fw-bold text-white m-0">My Allocated Parts & Usage Logs</h5>
        </div>
      </div>

      {msg && <div className="alert alert-success py-2 px-3 small rounded-3 mb-3">{msg}</div>}
      {errorMsg && <div className="alert alert-danger py-2 px-3 small rounded-3 mb-3">⚠️ {errorMsg}</div>}

      {/* ALLOCATIONS LIST */}
      <div className="row">
        <div className="col-12">
          <div className="border border-secondary rounded-3 p-4 bg-slate-900 text-white">
            <div className="table-responsive bg-slate-900">
              <table className="table table-dark table-striped align-middle mb-0" style={{ fontSize: '0.85rem' }}>
                <thead>
                  <tr>
                    <th className="ps-2">Allocation Date</th>
                    <th>Part Name</th>
                    <th>Part Code</th>
                    <th>Allocated Quantity</th>
                    <th>Used Quantity</th>
                    <th>Unused Left</th>
                    <th className="pe-2 text-end" style={{ width: '250px' }}>Report Usage</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="7" className="text-center py-4 text-muted">Syncing allocation logs...</td>
                    </tr>
                  ) : allocations.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="text-center py-4 text-muted">No allocations found. Requests must be approved by the admin.</td>
                    </tr>
                  ) : (
                    allocations.map((alloc) => {
                      const unusedQty = alloc.allocated_quantity - (alloc.used_quantity || 0);
                      return (
                        <tr key={alloc.allocation_id}>
                          <td className="ps-2 font-monospace">{new Date(alloc.request_date).toLocaleDateString()}</td>
                          <td className="fw-bold text-white">{alloc.part_name}</td>
                          <td><code className="text-warning bg-dark px-1.5 py-0.5 border border-secondary rounded">{alloc.part_code}</code></td>
                          <td><span className="badge bg-secondary font-monospace">{alloc.allocated_quantity}</span></td>
                          <td><span className="badge bg-success font-monospace">{alloc.used_quantity || 0}</span></td>
                          <td>
                            <span className={`badge font-monospace ${unusedQty > 0 ? 'bg-warning text-dark' : 'bg-light text-dark'}`}>
                              {unusedQty}
                            </span>
                          </td>
                          <td className="pe-2 text-end">
                            <form className="d-flex align-items-center justify-content-end gap-2" onSubmit={(e) => handleUsageSubmit(e, alloc)}>
                              <input
                                type="number"
                                className="form-control form-control-sm bg-dark text-white border-secondary text-center"
                                style={{ width: '70px' }}
                                min="0"
                                max={alloc.allocated_quantity}
                                placeholder="Qty"
                                value={usageInputs[alloc.allocation_id] !== undefined ? usageInputs[alloc.allocation_id] : ''}
                                onChange={(e) => handleInputChange(alloc.allocation_id, e.target.value)}
                              />
                              <button type="submit" className="btn btn-sm btn-warning text-dark fw-bold">
                                Submit
                              </button>
                            </form>
                          </td>
                        </tr>
                      );
                    })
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

export default ElectricianAllocationsTab;
