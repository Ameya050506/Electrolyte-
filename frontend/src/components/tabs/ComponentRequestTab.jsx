import React, { useState, useEffect } from 'react';

const ComponentRequestTab = () => {
  const [inventory, setInventory] = useState([]);
  const [selectedInventoryId, setSelectedInventoryId] = useState('');
  const [quantity, setQuantity] = useState(1);
  
  // New States
  const [pcbPartCodes, setPcbPartCodes] = useState([]);
  const [selectedPcbCode, setSelectedPcbCode] = useState('');
  const [requestList, setRequestList] = useState([]);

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

  // Fetch PCB Part Codes from Dummy Assign data
  const fetchPcbPartCodes = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/dummy/pcb-part-codes`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setPcbPartCodes(data.data || []);
        if (data.data && data.data.length > 0) {
          setSelectedPcbCode(data.data[0]);
        }
      }
    } catch (err) {
      console.error('Error fetching PCB part codes:', err);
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
      fetchPcbPartCodes();
    }
  }, [token]);

  const handleAddItemToList = (e) => {
    e.preventDefault();
    setMsg('');
    setErrorMsg('');

    if (!selectedInventoryId || !quantity || quantity <= 0) {
      setErrorMsg('Please select a component and enter a valid quantity.');
      return;
    }

    const selectedItem = inventory.find(i => i.id == selectedInventoryId);
    if (!selectedItem) return;

    if (quantity > selectedItem.quantity) {
      setErrorMsg(`Cannot request more than available stock (${selectedItem.quantity} ${selectedItem.unit}).`);
      return;
    }

    if (requestList.some(item => item.inventory_id === selectedItem.id)) {
      setErrorMsg('This component is already in your request list.');
      return;
    }

    const newItem = {
      inventory_id: selectedItem.id,
      requested_quantity: parseInt(quantity, 10),
      part_name: selectedItem.part_name,
      part_code: selectedItem.part_code
    };

    setRequestList(prev => [...prev, newItem]);
    setQuantity(1);
  };

  const handleRemoveFromList = (inventoryId) => {
    setRequestList(prev => prev.filter(item => item.inventory_id !== inventoryId));
  };

  const handleSubmitAll = async () => {
    setMsg('');
    setErrorMsg('');

    if (!selectedPcbCode) {
      setErrorMsg('Please select the PCB Part Code being repaired.');
      return;
    }

    if (requestList.length === 0) {
      setErrorMsg('Your request list is empty. Add components first.');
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
          pcb_part_code: selectedPcbCode,
          items: requestList.map(item => ({
            inventory_id: item.inventory_id,
            requested_quantity: item.requested_quantity
          }))
        })
      });

      const data = await res.json();
      if (res.ok) {
        setMsg('✅ Requisition request with all components successfully submitted.');
        setRequestList([]);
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
          <h5 className="fw-bold text-white m-0">File Multi-Component Request</h5>
        </div>
      </div>

      {msg && <div className="alert alert-success py-2 px-3 small rounded-3 mb-3">{msg}</div>}
      {errorMsg && <div className="alert alert-danger py-2 px-3 small rounded-3 mb-3">⚠️ {errorMsg}</div>}

      {/* TOP ROW: SUBMIT REQUEST FORM */}
      <div className="row mb-4">
        {/* LEFT COLUMN: ADD TO LIST FORM */}
        <div className="col-12 col-lg-6">
          <form className="card border-slate-700 shadow-none p-4 bg-slate-900 text-white h-100" onSubmit={handleAddItemToList}>
            <h6 className="fw-bold text-white mb-3" style={{ fontSize: '0.95rem' }}>Select Component Parts</h6>
            
            <div className="row g-3">
              <div className="col-12">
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

              <div className="col-6">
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

              <div className="col-6 d-flex align-items-end">
                <button className="btn btn-warning w-100 py-2 fw-bold text-dark" type="submit" disabled={inventory.length === 0}>
                  Add to List
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* RIGHT COLUMN: LIST PREVIEW & SUBMIT */}
        <div className="col-12 col-lg-6">
          <div className="card border-slate-700 shadow-none p-4 bg-slate-900 text-white h-100">
            <h6 className="fw-bold text-white mb-3" style={{ fontSize: '0.95rem' }}>Requisition Package Details</h6>
            
            <div className="mb-3">
              <label className="form-label mb-1.5 text-white-50" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Select Target PCB Model</label>
              <select 
                className="form-select bg-dark text-white border-secondary"
                value={selectedPcbCode} 
                onChange={e => setSelectedPcbCode(e.target.value)} 
                required
              >
                {pcbPartCodes.length === 0 ? (
                  <option value="">-- No PCB Codes Available --</option>
                ) : (
                  pcbPartCodes.map(code => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="border border-secondary rounded p-2 mb-3 bg-dark" style={{ minHeight: '120px', maxHeight: '180px', overflowY: 'auto' }}>
              {requestList.length === 0 ? (
                <p className="text-muted text-center pt-4 small">No components added to request list yet.</p>
              ) : (
                <ul className="list-group list-group-flush bg-transparent">
                  {requestList.map((item) => (
                    <li key={item.inventory_id} className="list-group-item bg-transparent text-white border-secondary d-flex justify-content-between align-items-center py-1.5 px-1">
                      <div>
                        <span className="small fw-semibold">{item.part_name}</span> <code className="text-warning small ms-1">({item.part_code})</code>
                      </div>
                      <div className="d-flex align-items-center gap-2">
                        <span className="badge bg-secondary font-monospace">{item.requested_quantity}</span>
                        <button type="button" className="btn btn-sm btn-outline-danger py-0 px-1.5" onClick={() => handleRemoveFromList(item.inventory_id)}>×</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button 
              type="button" 
              className="btn btn-success w-100 py-2.5 fw-bold" 
              onClick={handleSubmitAll}
              disabled={requestList.length === 0 || !selectedPcbCode}
            >
              Submit Requisition Package
            </button>
          </div>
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
                    <th>Target PCB</th>
                    <th>Part Required</th>
                    <th>Part Code</th>
                    <th>Requested Qty</th>
                    <th>Allocated Qty</th>
                    <th>Actual Used</th>
                    <th className="text-center pe-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="8" className="text-center py-3 text-muted">Syncing request history...</td>
                    </tr>
                  ) : requests.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="text-center py-3 text-muted">No requests submitted yet.</td>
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
                            {idx === 0 && (
                              <td className="font-monospace" rowSpan={r.items.length}>
                                <span className="badge bg-secondary">{r.pcb_part_code || 'N/A'}</span>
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