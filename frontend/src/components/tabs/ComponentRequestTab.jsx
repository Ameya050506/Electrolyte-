import React, { useState } from 'react';

const ComponentRequestTab = ({ serialNumber, clientLotNo }) => {
  const [componentName, setComponentName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [msg, setMsg] = useState('');
  
  const [requests, setRequests] = useState([
    { 
      id: 1, 
      pcb_sr_no: 'SN-STM8S-2026A', 
      model: 'EFFICIO-28', 
      part_code: 'SA0019', 
      component_name: 'STM8s Microcontroller Chip', 
      quantity: 1, 
      status: 'approved' 
    },
    { 
      id: 2, 
      pcb_sr_no: 'SN-DRV109-2026B', 
      model: 'RENESA-32', 
      part_code: 'SA0021', 
      component_name: 'DRV10983 Motor Driver IC', 
      quantity: 2, 
      status: 'pending' 
    },
    { 
      id: 3, 
      pcb_sr_no: 'SN-CAPAC-2026C', 
      model: 'STUDIO-NEW', 
      part_code: 'SA0019', 
      component_name: 'Electrolytic Capacitor 10uF (450V)', 
      quantity: 5, 
      status: 'rejected' 
    }
  ]);

  const handleRequestSubmit = (e) => {
    e.preventDefault();
    if (!serialNumber || !clientLotNo) {
      alert('Operational Error: A valid active PCB tracking record must be loaded via the serial scanner before filing parts requests.');
      return;
    }

    const newRequest = {
      id: Date.now(),
      pcb_sr_no: serialNumber,
      model: 'DYNAMIC_DETECTION',
      part_code: 'ALPHA_NODE',
      component_name: componentName,
      quantity: parseInt(quantity, 10),
      status: 'pending'
    };

    setRequests([newRequest, ...requests]);
    setMsg('✅ Component request successfully pushed to the Manager authorization queue.');
    setComponentName('');
    setQuantity(1);
    setTimeout(() => setMsg(''), 4000);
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
                  {requests.map((r) => (
                    <tr key={r.id}>
                      <td className="ps-2"><code className="text-dark fw-bold">{r.pcb_sr_no}</code></td>
                      <td><span className="text-muted">{r.model}</span></td>
                      <td><code className="bg-light px-1 border rounded">{r.part_code}</code></td>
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
                  ))}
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