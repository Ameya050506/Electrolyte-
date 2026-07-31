import React, { useState, useEffect } from 'react';

const ElectricianAllocationsTab = () => {
  const [allocations, setAllocations] = useState([]);
  const [loading, setLoading] = useState(false);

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

  return (
    <div className="container-fluid px-0">
      {/* HEADER ROW */}
      <div className="row mb-3">
        <div className="col-12 border-bottom pb-2">
          <p className="eyebrow text-warning mb-0" style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Allocated Parts Bucket
          </p>
          <h5 className="fw-bold text-white m-0">My Personal Stock (Allocated vs Used)</h5>
        </div>
      </div>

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
                    <th>Used Quantity (from Debug)</th>
                    <th>Remaining Bucket</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="6" className="text-center py-4 text-muted">Syncing allocation logs...</td>
                    </tr>
                  ) : allocations.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="text-center py-4 text-muted">No allocations found. Requests must be approved by the admin.</td>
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
