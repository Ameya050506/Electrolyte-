import React, { useState, useEffect } from 'react';

const ElectricianInventoryTab = () => {
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  const auth = JSON.parse(localStorage.getItem('ae_auth') || '{}');
  const token = auth.token;
  const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  const fetchInventory = async () => {
    setLoading(true);
    try {
      const queryParams = search ? `?search=${encodeURIComponent(search)}` : '';
      const res = await fetch(`${API_BASE}/api/inventory${queryParams}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setInventory(data.inventory || []);
      }
    } catch (err) {
      console.error('Error fetching inventory:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchInventory();
    }
  }, [token, search]);

  return (
    <div className="container-fluid px-0">
      {/* HEADER ROW */}
      <div className="row mb-3">
        <div className="col-12 border-bottom pb-2">
          <p className="eyebrow text-warning mb-0" style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Stock Registry
          </p>
          <h5 className="fw-bold text-white m-0">Live Component Inventory Stock</h5>
        </div>
      </div>

      {/* SEARCH AND FILTER BAR */}
      <div className="row mb-3">
        <div className="col-12 col-md-6">
          <input
            type="text"
            className="form-control bg-dark text-white border-secondary"
            placeholder="Search by UID or description..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* INVENTORY TABLE */}
      <div className="row">
        <div className="col-12">
          <div className="border border-secondary rounded-3 p-4 bg-slate-900 text-white">
            <div className="table-responsive bg-slate-900">
              <table className="table table-dark table-striped align-middle mb-0" style={{ fontSize: '0.85rem' }}>
                <thead>
                  <tr>
                    <th className="ps-2">UID</th>
                    <th>Description</th>
                    <th>Make / Mfg</th>
                    <th>Available Quantity</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="5" className="text-center py-4 text-muted">Syncing stock values...</td>
                    </tr>
                  ) : inventory.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center py-4 text-muted">No inventory parts found matching search.</td>
                    </tr>
                  ) : (
                    inventory.map((item) => {
                      const isLowStock = item.quantity < item.minimum_stock;
                      return (
                        <tr key={item.id} className="hover-bg-light">
                          <td className="fw-bold text-warning ps-2">{item.uid || item.part_code}</td>
                          <td className="text-white">{item.part_name}</td>
                          <td>
                            <small className="text-white-50 d-block">{item.make || '-'}</small>
                            <small className="text-muted d-block">{item.manufacturer || '-'}</small>
                          </td>
                          <td>
                            <span className={`badge font-monospace ${isLowStock ? 'bg-danger text-white' : 'bg-success text-white'}`}>
                              {item.quantity} {item.unit}
                            </span>
                          </td>
                          <td>
                            {isLowStock ? (
                              <span className="text-danger fw-semibold" style={{ fontSize: '0.8rem' }}>⚠️ LOW STOCK</span>
                            ) : (
                              <span className="text-success fw-semibold" style={{ fontSize: '0.8rem' }}>✓ OPTIMAL</span>
                            )}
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

export default ElectricianInventoryTab;
