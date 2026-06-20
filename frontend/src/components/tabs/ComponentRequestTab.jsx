import React, { useState, useEffect } from 'react';

const ComponentRequestTab = ({ serialNumber, clientLotNo, pcbData, auth }) => {
  const [componentName, setComponentName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [msg, setMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);

  const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  const fetchRequests = async () => {
    if (!auth?.token) return;
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/api/requests`, {
        headers: {
          'Authorization': `Bearer ${auth.token}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        setRequests(data.requests || []);
      } else {
        console.error('Failed to fetch component requests');
      }
    } catch (error) {
      console.error('Error fetching component requests:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [auth]);

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    if (!serialNumber || !clientLotNo) {
      alert('Operational Error: A valid active PCB tracking record must be loaded via the serial scanner before filing parts requests.');
      return;
    }

    try {
      const payload = {
        pcb_sr_no: serialNumber,
        client_lot_no: clientLotNo,
        part_code: pcbData?.['Part Code'] || '',
        component_name: componentName,
        quantity: parseInt(quantity, 10)
      };

      const response = await fetch(`${API_BASE}/api/requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${auth.token}`
        },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        setMsg('✅ Component request successfully pushed to the Manager authorization queue.');
        setComponentName('');
        setQuantity(1);
        fetchRequests();
        setTimeout(() => setMsg(''), 4000);
      } else {
        const data = await response.json();
        setErrorMsg(data.error || 'Failed to submit component request');
        setTimeout(() => setErrorMsg(''), 4000);
      }
    } catch (error) {
      console.error('Error submitting request:', error);
      setErrorMsg('Network error occurred. Please try again.');
      setTimeout(() => setErrorMsg(''), 4000);
    }
  };

  return (
    <div className="container-fluid px-0">
      {/* HEADER ROW */}
      <div className="row mb-3">
        <div className="col-12 border-bottom pb-2">
          <p className="eyebrow text-slate-500 mb-0" style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Part Inventory Requisition
          </p>
          <h5 className="fw-bold text-slate-900 m-0">File Hardware Component Request</h5>
        </div>
      </div>

      {/* TOP ROW: RE-ENGINEERED TO BE THE EXACT SAME SIZE AS THE LOWER BOX */}
      <div className="row mb-4">
        <div className="col-12">
          <form className="card border-slate-200 shadow-none p-4 bg-light-subtle" onSubmit={handleRequestSubmit}>
            <h6 className="fw-bold text-slate-800 mb-3" style={{ fontSize: '0.95rem' }}>New Requisition Item</h6>
            {msg && <div className="alert alert-success py-2 px-3 small rounded-3 mb-3">{msg}</div>}
            {errorMsg && <div className="alert alert-danger py-2 px-3 small rounded-3 mb-3">{errorMsg}</div>}
            
            <div className="row align-items-end g-3">
              <div className="col-12 col-md-6">
                <label className="form-label mb-1.5" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Target Component / Part Name</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. STM8s Chip, Capacitor 10uF, MOSFET"
                  value={componentName} 
                  onChange={e => setComponentName(e.target.value)} 
                  required 
                />
              </div>

              <div className="col-12 col-md-3">
                <label className="form-label mb-1.5" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Required Quantity</label>
                <input 
                  type="number" 
                  className="form-control" 
                  min="1" 
                  max="50"
                  value={quantity} 
                  onChange={e => setQuantity(e.target.value)} 
                  required 
                />
              </div>

              <div className="col-12 col-md-3">
                <button className="btn btn-dark bg-slate-900 border-0 w-100 py-2 fw-bold" type="submit">
                  Submit Request
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* BOTTOM ROW: LOG LEDGER PANEL */}
      <div className="row">
        <div className="col-12">
          <div className="border border-slate-200 rounded-3 p-4 bg-white">
            <h6 className="fw-bold text-slate-800 mb-3" style={{ fontSize: '0.95rem' }}>My Request History Log</h6>
            <div className="table-responsive">
              <table className="table table-striped align-middle mb-0" style={{ fontSize: '0.85rem', width: '100%' }}>
                <thead className="table-light">
                  <tr>
                    <th className="ps-2">PCB Serial Target</th>
                    <th>Model Variant</th>
                    <th>Part Code</th>
                    <th>Part Required</th>
                    <th>Quantity</th>
                    <th className="text-center pe-2">Status State</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="6" className="text-center py-3 text-muted">Loading requests...</td>
                    </tr>
                  ) : requests.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="text-center py-3 text-muted">No request history found.</td>
                    </tr>
                  ) : (
                    requests.map((r) => (
                      <tr key={r.id}>
                        <td className="ps-2"><code className="text-dark fw-bold">{r.pcb_sr_no}</code></td>
                        <td><span className="text-muted">{r.model || '—'}</span></td>
                        <td><code className="bg-light px-1 border rounded">{r.part_code || '—'}</code></td>
                        <td className="fw-medium text-slate-800">{r.component_name}</td>
                        <td><span className="badge bg-light text-dark border font-monospace">{r.quantity}</span></td>
                        <td className="text-center pe-2">
                          <span className={`badge text-uppercase rounded-1 px-2.5 py-1.5 ${
                            r.status === 'approved' ? 'bg-success-subtle text-success' : 
                            r.status === 'rejected' ? 'bg-danger-subtle text-danger' : 
                            'bg-warning-subtle text-warning-emphasis'
                          }`} style={{ fontSize: '0.7rem', letterSpacing: '0.03em' }}>
                            {r.status}
                          </span>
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
    </div>
  );
};

export default ComponentRequestTab;
