import React, { useState, useEffect } from 'react';

const ComponentRequestTab = () => {
  // Boards list (for dropdown selection as fallback to S/N verification)
  const [boards, setBoards] = useState([]);
  const [loadingBoards, setLoadingBoards] = useState(false);

  // Requisition package details
  const [serialNumber, setSerialNumber] = useState('');
  const [clientLotNo, setClientLotNo] = useState('');
  const [pcbData, setPcbData] = useState(null);
  const [isValidating, setIsValidating] = useState(false);
  const [selectedPcbCode, setSelectedPcbCode] = useState('');

  // Component location lookup
  const [location, setLocation] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState(null);
  const [quantity, setQuantity] = useState(1);
  
  const [requestList, setRequestList] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [msg, setMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const auth = JSON.parse(localStorage.getItem('ae_auth') || '{}');
  const token = auth.token;
  const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  // 1. Fetch PCB boards list on mount
  const fetchBoards = async () => {
    setLoadingBoards(true);
    try {
      const res = await fetch(`${API_BASE}/api/master-bom/boards`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setBoards(data.boards || []);
      }
    } catch (err) {
      console.error('Error fetching PCB boards:', err);
    } finally {
      setLoadingBoards(false);
    }
  };

  // 2. Fetch electrician request history log
  const fetchRequestsHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch(`${API_BASE}/api/requests`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
      }
    } catch (err) {
      console.error('Error fetching request history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchBoards();
      fetchRequestsHistory();
    }
  }, [token]);

  // 3. Automatic verification of PCB Serial Number + Lot Number
  useEffect(() => {
    const validatePCB = async () => {
      const trimmedSr = serialNumber.trim();
      const trimmedLot = clientLotNo.trim();

      if (trimmedSr.length >= 10 && trimmedLot) {
        setIsValidating(true);
        setErrorMsg('');
        try {
          const res = await fetch(`${API_BASE}/api/data?serialNumber=${encodeURIComponent(trimmedSr)}&clientLotNo=${encodeURIComponent(trimmedLot)}`);
          if (res.ok) {
            const data = await res.json();
            setPcbData({
              partCode: data['Part Code'] || '',
              version: data['Version'] || '',
              modelType: data['Model Type'] || ''
            });
            setSelectedPcbCode(data['Part Code'] || '');
          } else {
            setPcbData(null);
            setSelectedPcbCode('');
            setErrorMsg('⚠️ PCB Serial Number & Lot combination not found in master logs.');
          }
        } catch (err) {
          console.error(err);
          setPcbData(null);
          setSelectedPcbCode('');
          setErrorMsg('⚠️ Connection error validating PCB.');
        } finally {
          setIsValidating(false);
        }
      }
    };
    validatePCB();
  }, [serialNumber, clientLotNo]);

  // 4. Component Lookup based on Board Part Code & Location (Phase 7)
  useEffect(() => {
    const lookupComponent = async () => {
      const trimmedLoc = location.trim();
      if (trimmedLoc && selectedPcbCode) {
        setLookupLoading(true);
        setErrorMsg('');
        try {
          const res = await fetch(
            `${API_BASE}/api/master-bom/lookup?partCode=${encodeURIComponent(selectedPcbCode)}&location=${encodeURIComponent(trimmedLoc)}`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          if (res.ok) {
            const data = await res.json();
            setLookupResult(data.component);
          } else {
            setLookupResult(null);
            // Don't show hard error immediately while operator is typing
            if (trimmedLoc.length >= 2) {
              setErrorMsg(`⚠️ Location "${trimmedLoc}" not mapped on PCB board: ${selectedPcbCode}`);
            }
          }
        } catch (err) {
          console.error(err);
          setLookupResult(null);
        } finally {
          setLookupLoading(false);
        }
      } else {
        setLookupResult(null);
      }
    };

    const timer = setTimeout(lookupComponent, 400); // 400ms debounce
    return () => clearTimeout(timer);
  }, [location, selectedPcbCode]);

  const handleAddItemToList = (e) => {
    e.preventDefault();
    setMsg('');
    setErrorMsg('');

    if (!selectedPcbCode) {
      setErrorMsg('Please verify a PCB Board first by scanning S/N or selecting a board.');
      return;
    }

    if (!location.trim() || !lookupResult) {
      setErrorMsg('Please enter a mapped component location.');
      return;
    }

    if (!quantity || quantity <= 0) {
      setErrorMsg('Please enter a valid quantity.');
      return;
    }

    if (quantity > lookupResult.available_quantity) {
      setErrorMsg(`Cannot request more than available warehouse stock (${lookupResult.available_quantity} pcs).`);
      return;
    }

    const uniqueKey = `${lookupResult.uid}_${location.trim().toUpperCase()}`;
    if (requestList.some(item => `${item.uid}_${item.location.toUpperCase()}` === uniqueKey)) {
      setErrorMsg(`Location ${location.trim().toUpperCase()} is already in your request list.`);
      return;
    }

    const newItem = {
      inventory_id: lookupResult.uid,
      uid: lookupResult.uid,
      location: location.trim().toUpperCase(),
      part_name: lookupResult.description,
      part_code: lookupResult.uid,
      requested_quantity: parseInt(quantity, 10),
      make: lookupResult.make,
      manufacturer: lookupResult.manufacturer
    };

    setRequestList(prev => [...prev, newItem]);
    setLocation('');
    setLookupResult(null);
    setQuantity(1);
  };

  const handleRemoveFromList = (uniqueId) => {
    setRequestList(prev => prev.filter(item => item.uid !== uniqueId));
  };

  const handleSubmitAll = async () => {
    setMsg('');
    setErrorMsg('');

    if (!selectedPcbCode) {
      setErrorMsg('Please verify or select a PCB board first.');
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
          pcb_sr_no: serialNumber.trim() || null,
          client_lot_no: clientLotNo.trim() || null,
          items: requestList.map(item => ({
            inventory_id: item.uid,
            uid: item.uid,
            location: item.location,
            requested_quantity: item.requested_quantity
          }))
        })
      });

      const data = await res.json();
      if (res.ok) {
        setMsg('✓ Component requisition request successfully submitted.');
        setRequestList([]);
        setSerialNumber('');
        setClientLotNo('');
        setPcbData(null);
        setLocation('');
        setLookupResult(null);
        fetchRequestsHistory();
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
            Part Requisitions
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
              {/* COMPONENT LOCATION SEARCH */}
              <div className="col-12">
                <label className="form-label mb-1.5 text-white-50 small" style={{ fontWeight: 600 }}>
                  Enter Component Location (e.g. C28, D1, U3)
                </label>
                <div className="input-group">
                  <span className="input-group-text bg-dark border-secondary text-white-50"><i className="bi bi-geo"></i></span>
                  <input
                    type="text"
                    className="form-control bg-dark text-white border-secondary"
                    placeholder="e.g. C28"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    disabled={!selectedPcbCode}
                    required
                  />
                </div>
                {!selectedPcbCode && (
                  <small className="text-warning small-text mt-1 d-block">
                    * Scan serial number or select a PCB board on the right first to unlock.
                  </small>
                )}
              </div>

              {/* AUTOMATIC COMPONENT LOOKUP DISPATCH (Phase 7) */}
              <div className="col-12">
                {lookupLoading ? (
                  <div className="p-3 border border-secondary rounded bg-dark text-center">
                    <div className="spinner-border spinner-border-sm text-warning me-2" role="status"></div>
                    Resolving component from location...
                  </div>
                ) : lookupResult ? (
                  <div className="p-3 border border-success rounded bg-dark small">
                    <div className="d-flex justify-content-between align-items-center border-bottom border-secondary pb-1.5 mb-2">
                      <span className="text-success fw-bold">✓ Component Resolved</span>
                      <code className="text-warning px-1.5 py-0.5 bg-black border border-secondary rounded">{lookupResult.uid}</code>
                    </div>
                    <div className="mb-1.5">
                      <span className="text-white-50 small">Description:</span>
                      <div className="fw-bold text-white fs-6 mt-0.5">{lookupResult.description}</div>
                    </div>
                    <div className="row g-2 text-slate-300">
                      {lookupResult.make && (
                        <div className="col-6"><span className="text-white-50">Make:</span> <strong>{lookupResult.make}</strong></div>
                      )}
                      {lookupResult.manufacturer && (
                        <div className="col-6"><span className="text-white-50">Mfg:</span> <strong>{lookupResult.manufacturer}</strong></div>
                      )}
                      <div className="col-12">
                        <span className="text-white-50">Warehouse Stock:</span>{' '}
                        <strong className={lookupResult.available_quantity < lookupResult.minimum_quantity ? 'text-danger' : 'text-success'}>
                          {lookupResult.available_quantity} pcs available
                        </strong>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 border border-secondary rounded bg-dark text-center text-muted small">
                    Enter a location above to fetch component details automatically.
                  </div>
                )}
              </div>

              {/* QUANTITY AND SUBMISSION */}
              <div className="col-6">
                <label className="form-label mb-1.5 text-white-50 small" style={{ fontWeight: 600 }}>Required Quantity</label>
                <input 
                  type="number" 
                  className="form-control bg-dark text-white border-secondary" 
                  min="1" 
                  value={quantity} 
                  onChange={e => setQuantity(e.target.value)} 
                  disabled={!lookupResult}
                  required 
                />
              </div>

              <div className="col-6 d-flex align-items-end">
                <button 
                  className="btn btn-warning w-100 py-2 fw-bold text-dark" 
                  type="submit" 
                  disabled={!lookupResult || quantity > lookupResult.available_quantity}
                >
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
            
            <div className="row g-2 mb-3">
              {/* BOARD SELECTOR DROPDOWN (User selects PCB Part Code) */}
              <div className="col-12 mb-2">
                <label className="form-label mb-1 text-white-50 small" style={{ fontWeight: 600 }}>Select PCB Board Model</label>
                <select 
                  className="form-select bg-dark text-white border-secondary"
                  value={selectedPcbCode}
                  onChange={e => {
                    setSelectedPcbCode(e.target.value);
                    setPcbData(null); // Clear S/N data if overridden manually
                    setSerialNumber('');
                    setClientLotNo('');
                  }}
                  disabled={loadingBoards}
                >
                  <option value="">-- Choose Board Model --</option>
                  {boards.map(b => (
                    <option key={b.part_code} value={b.part_code}>
                      {b.board} ({b.part_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-12 text-center text-muted small my-1">
                <span>— OR Scan PCB For Auto Verification —</span>
              </div>

              <div className="col-6">
                <label className="form-label mb-1 text-white-50 small" style={{ fontWeight: 600 }}>PCB Serial Number</label>
                <input
                  type="text"
                  className="form-control bg-dark text-white border-secondary"
                  placeholder="Scan/Input PCB S/N"
                  value={serialNumber}
                  onChange={e => setSerialNumber(e.target.value)}
                />
              </div>
              <div className="col-6">
                <label className="form-label mb-1 text-white-50 small" style={{ fontWeight: 600 }}>Client Lot Number</label>
                <input
                  type="text"
                  className="form-control bg-dark text-white border-secondary"
                  placeholder="Enter Lot Number"
                  value={clientLotNo}
                  onChange={e => setClientLotNo(e.target.value)}
                />
              </div>
            </div>

            {isValidating && (
              <div className="text-warning small mb-3">
                <div className="spinner-border spinner-border-sm text-warning me-2" role="status" />
                Verifying PCB S/N log...
              </div>
            )}

            {pcbData && (
              <div className="p-3 rounded mb-3 bg-dark border border-success small animate-fade-in">
                <span className="text-success fw-bold d-block mb-1.5" style={{ fontSize: '0.8rem' }}>✓ PCB Verified From Master Log</span>
                <div className="row g-2 text-slate-300">
                  <div className="col-6"><span className="text-white-50">Part Code:</span> <strong className="text-white">{pcbData.partCode}</strong></div>
                  <div className="col-6"><span className="text-white-50">Version:</span> <strong className="text-white">{pcbData.version}</strong></div>
                  <div className="col-12"><span className="text-white-50">Model:</span> <strong className="text-white">{pcbData.modelType}</strong></div>
                </div>
              </div>
            )}

            {/* REQUEST LIST BUCKET */}
            <div className="border border-secondary rounded p-2 mb-3 bg-dark scrollbar" style={{ minHeight: '120px', maxHeight: '180px', overflowY: 'auto' }}>
              {requestList.length === 0 ? (
                <p className="text-muted text-center pt-4 small">No components added to request list yet.</p>
              ) : (
                <ul className="list-group list-group-flush bg-transparent">
                  {requestList.map((item) => (
                    <li key={item.uid} className="list-group-item bg-transparent text-white border-secondary d-flex justify-content-between align-items-center py-1.5 px-1 small">
                      <div>
                        <span className="fw-semibold text-warning font-monospace me-1">[{item.location}]</span>
                        <span>{item.part_name}</span>
                        <code className="text-muted small ms-1">({item.uid})</code>
                      </div>
                      <div className="d-flex align-items-center gap-2.5">
                        <span className="badge bg-secondary font-monospace">{item.requested_quantity} pcs</span>
                        <button type="button" className="btn btn-sm btn-outline-danger py-0 px-1.5" onClick={() => handleRemoveFromList(item.uid)}>×</button>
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
                    <th>Component Location</th>
                    <th>Part Description</th>
                    <th>UID</th>
                    <th>Requested Qty</th>
                    <th>Allocated Qty</th>
                    <th>Actual Used</th>
                    <th className="text-center pe-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingHistory ? (
                    <tr>
                      <td colSpan="9" className="text-center py-3 text-muted">Syncing request history...</td>
                    </tr>
                  ) : requests.length === 0 ? (
                    <tr>
                      <td colSpan="9" className="text-center py-3 text-muted">No requests submitted yet.</td>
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
                                <div className="d-flex flex-column gap-1 small">
                                  {r.pcb_sr_no ? (
                                    <>
                                      <div><span className="text-white-50">S/N:</span> <code className="text-white">{r.pcb_sr_no}</code></div>
                                      <div><span className="text-white-50">Lot:</span> <code className="text-white">{r.client_lot_no || 'NA'}</code></div>
                                      <div><span className="text-white-50">Model:</span> <span className="badge bg-secondary">{r.pcb_part_code}</span></div>
                                    </>
                                  ) : (
                                    <span className="badge bg-secondary">{r.pcb_part_code || 'N/A'}</span>
                                  )}
                                </div>
                              </td>
                            )}
                            <td><span className="badge bg-dark border border-secondary text-warning font-monospace">{item.location || 'N/A'}</span></td>
                            <td className="fw-medium text-white">{item.part_name || 'N/A'}</td>
                            <td><code className="text-warning bg-dark px-1.5 py-0.5 border border-secondary rounded">{item.uid || item.part_code || 'N/A'}</code></td>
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