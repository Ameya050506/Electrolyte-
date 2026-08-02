import React, { useState, useRef, useEffect } from 'react';
import ComponentRequestTab from './components/tabs/ComponentRequestTab';
import ElectricianAllocationsTab from './components/tabs/ElectricianAllocationsTab';
import 'bootstrap/dist/css/bootstrap.min.css';
import FileUploadSection from './components/tabs/FileUploadSection';
import FinalTestTab from './components/tabs/FinalTestTab';
import FirstTestingTab from './components/tabs/FirstTestingTab';
import ScrapTab from './components/tabs/ScrapTab';
import DebugTab from './components/tabs/DebugTab';
import DummySrNoEntry from './components/tabs/DummySrNoEntry';
import QcFailTab from './components/tabs/QcFailTab';
const PCBFrontend = () => {
  const [activeSection, setActiveSection] = useState('entry'); // entry, inventory, dashboard
  const [activeTab, setActiveTab] = useState('dummysrno');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [expandedSections, setExpandedSections] = useState({
    entry: true,
    inventory: false,
    dashboard: false
  });
  const [serialNumber, setSerialNumber] = useState('');
  const [clientLotNo, setClientLotNo] = useState('');
  const serialNumberInputRef = useRef(null);
  
  const [pcbData, setPcbData] = useState({
    'Version': '',
    'Model Type': '',
    'Part Code': '',
    'Analysis': '',
    'Component Change': ''
  });
  const [fetchStatus, setFetchStatus] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  // Technician Dashboard State
  const [requests, setRequests] = useState([]);
  const [reqLoading, setReqLoading] = useState(false);

  const fetchRequests = async () => {
    setReqLoading(true);
    try {
      const auth = JSON.parse(localStorage.getItem('ae_auth') || '{}');
      const token = auth.token;
      const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
      const res = await fetch(`${API_BASE}/api/requests`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
      }
    } catch (err) {
      console.error('Error fetching requests for dashboard:', err);
    } finally {
      setReqLoading(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'dashboard') {
      fetchRequests();
    }
  }, [activeSection]);

  const clearPcbFields = () => {
    setPcbData({ 'Version': '', 'Model Type': '', 'Part Code': '', 'Analysis': '', 'Component Change': '' });
  };

  const fetchData = async (sn, lotNo) => {
    setIsLoading(true);
    setFetchStatus(null);
    try {
      const response = await fetch((import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000') + `/api/data?serialNumber=${encodeURIComponent(sn)}&clientLotNo=${encodeURIComponent(lotNo)}`);
      if (response.ok) {
        const data = await response.json();
        setPcbData({
          'Version': data['Version'] || '',
          'Model Type': data['Model Type'] || '',
          'Part Code': data['Part Code'] || '',
          'Analysis': data['Analysis'] || '',
          'Component Change': data['Component Change'] || ''
        });
        setFetchStatus('success');
      } else {
        setFetchStatus('error');
        clearPcbFields();
      }
    } catch (error) {
      console.error('Error fetching data:', error);
      setFetchStatus('error');
      clearPcbFields();
    } finally {
      setIsLoading(false);
    }
  };

  const handleSerialNumberChange = (e) => {
    const value = e.target.value;
    setSerialNumber(value);
    if (fetchStatus) setFetchStatus(null);
    if (value.length >= 10 && clientLotNo.trim()) fetchData(value, clientLotNo.trim());
  };

  const handleClientLotNoChange = (e) => {
    const value = e.target.value;
    setClientLotNo(value);
    if (fetchStatus) setFetchStatus(null);
    if (serialNumber.length >= 10 && value.trim()) fetchData(serialNumber, value.trim());
  };

  const requiresTrackingBar = activeSection === 'entry' && activeTab !== 'dummysrno' && activeTab !== 'fileupload';

  return (
    <div className="container-fluid px-0 py-1">
      <div className="d-flex flex-column flex-lg-row gap-4">
        
        {/* VERTICAL SIDEBAR FOR MAIN SECTIONS */}
        <aside 
          className="d-flex flex-column bg-slate-900 text-white rounded-3 p-3 shadow-sm" 
          style={{ 
            width: isSidebarCollapsed ? '76px' : '280px', 
            minHeight: '600px', 
            flexShrink: 0,
            transition: 'width 0.2s ease-in-out'
          }}
        >
          {/* HEADER LAYER */}
          <div className="d-flex align-items-center justify-content-between mb-4 pb-2 border-bottom border-secondary">
            {!isSidebarCollapsed && (
              <div>
                <span className="eyebrow text-warning d-block font-monospace mb-1" style={{ fontSize: '0.72rem', letterSpacing: '0.1em' }}>CONTROL PANEL</span>
                <h6 className="fw-bold m-0 text-uppercase tracking-wider">Electrolyte</h6>
              </div>
            )}
            {isSidebarCollapsed && (
              <span className="fw-bold font-monospace text-warning text-center w-100" style={{ fontSize: '1.2rem' }}>ELY</span>
            )}
            <button 
              className="btn btn-sm btn-outline-light border-0 px-2 py-1" 
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              style={{ fontSize: '0.9rem' }}
              title={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              <i className={isSidebarCollapsed ? "bi bi-chevron-right" : "bi bi-chevron-left"}></i>
            </button>
          </div>
          
          {/* ACCORDION NAVIGATION */}
          <ul className="nav nav-pills flex-column gap-2">
            {[
              {
                id: 'entry',
                label: 'Entry Section',
                icon: 'bi bi-pencil-square',
                items: [
                  { id: 'dummysrno', label: 'Dummy Assignment', icon: 'bi bi-hash' },
                  { id: 'tagentry', label: 'First Testing', icon: 'bi bi-check-circle' },
                  { id: 'consumption', label: 'Debug Management', icon: 'bi bi-tools' },
                  { id: 'setting', label: 'Scrap Ledger', icon: 'bi bi-trash' },
                  { id: 'test', label: 'Final Run Processing', icon: 'bi bi-play-circle' },
                  { id: 'qcfail', label: 'QC Fail Ledger', icon: 'bi bi-exclamation-triangle' },
                  { id: 'fileupload', label: 'Batch Importer', icon: 'bi bi-cloud-upload' }
                ]
              },
              {
                id: 'inventory',
                label: 'Inventory Section',
                icon: 'bi bi-box-seam',
                items: [
                  { id: 'requisition', label: 'Request Parts', icon: 'bi bi-cart-plus' },
                  { id: 'elect_inventory', label: 'Parts Stock', icon: 'bi bi-hdd-stack' }
                ]
              },
              {
                id: 'dashboard',
                label: 'Performance Dashboard',
                icon: 'bi bi-speedometer2',
                items: [
                  { id: 'dashboard', label: 'Workspace Stats', icon: 'bi bi-bar-chart-line' }
                ]
              }
            ].map((sec) => {
              const isExpanded = expandedSections[sec.id];
              return (
                <li className="nav-item d-flex flex-column" key={sec.id}>
                  {/* MAIN SECTION BUTTON */}
                  <button
                    className={`sidebar-btn w-100 text-start fw-semibold py-2.5 px-3 d-flex align-items-center justify-content-between ${
                      activeSection === sec.id ? 'active-section' : ''
                    }`}
                    onClick={() => {
                      if (isSidebarCollapsed) {
                        setIsSidebarCollapsed(false);
                        setExpandedSections((prev) => ({ ...prev, [sec.id]: true }));
                      } else {
                        setExpandedSections((prev) => ({ ...prev, [sec.id]: !prev[sec.id] }));
                      }
                    }}
                  >
                    <div className="d-flex align-items-center gap-2.5">
                      <i className={sec.icon} style={{ fontSize: '1.1rem' }}></i>
                      {!isSidebarCollapsed && <span>{sec.label}</span>}
                    </div>
                    {!isSidebarCollapsed && (
                      <i 
                        className="bi bi-chevron-down ms-auto small" 
                        style={{ 
                          fontSize: '0.75rem',
                          transform: isExpanded ? 'rotate(180deg)' : 'none',
                          transition: 'transform 0.2s'
                        }}
                      ></i>
                    )}
                  </button>

                  {/* SUB-TABS DROP LIST (ACCORDION) */}
                  {!isSidebarCollapsed && isExpanded && (
                    <ul className="nav flex-column gap-1 mt-1 ms-3 ps-2 border-start border-secondary">
                      {sec.items.map((tab) => (
                        <li className="nav-item" key={tab.id}>
                          <button
                            className={`sidebar-sub-btn w-100 text-start d-flex align-items-center gap-2 ${
                              activeTab === tab.id ? 'active-tab' : ''
                            }`}
                            onClick={() => {
                              setActiveSection(sec.id);
                              setActiveTab(tab.id);
                            }}
                          >
                            <i className={tab.icon} style={{ fontSize: '0.9rem' }}></i>
                            <span>{tab.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </aside>

        {/* MAIN BODY AREA */}
        <div className="flex-grow-1">
          <div className="row g-4">
            
            {/* LEFT COMPONENT COLUMN: LIVE CONTEXT PANELS */}
            {requiresTrackingBar && (
              <div className="col-12 col-xl-4">
                <div className="card border-slate-200 shadow-sm h-100 bg-white" style={{ borderRadius: '12px' }}>
                  <div className="card-body p-4">
                    <div className="d-flex align-items-center justify-content-between mb-4 pb-2 border-bottom border-light">
                      <div>
                        <p className="eyebrow text-slate-500 mb-1">Board Context</p>
                        <h5 className="fw-bold text-slate-800 m-0">Verification Layer</h5>
                      </div>
                      <span className={`badge ${fetchStatus === 'success' ? 'bg-success text-white' : 'bg-secondary text-white'} px-2.5 py-1.5 rounded-3 font-monospace`}>
                        {fetchStatus === 'success' ? 'CONNECTED' : 'STANDBY'}
                      </span>
                    </div>

                    <div className="mb-3.5">
                      <label className="form-label mb-1.5">PCB Serial Number</label>
                      <div className="input-group">
                        <input
                          ref={serialNumberInputRef}
                          type="text"
                          className="form-control"
                          placeholder="Scan/Input code"
                          value={serialNumber}
                          onChange={handleSerialNumberChange}
                        />
                        {isLoading && (
                          <span className="input-group-text bg-transparent border-start-0">
                            <div className="spinner-border spinner-border-sm text-muted" role="status" />
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mb-4">
                      <label className="form-label mb-1.5">Client Lot Number</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Enter production batch lot"
                        value={clientLotNo}
                        onChange={handleClientLotNoChange}
                      />
                    </div>

                    <div className="mt-4 pt-3 border-top border-light">
                      <p className="eyebrow text-slate-500 mb-3">Live Specification Data</p>
                      
                      {fetchStatus === 'error' && (
                        <div className="alert alert-danger p-3 rounded-3 small mb-3">
                          ⚠️ Sequence validation failed. Verify combination entries match master logs.
                        </div>
                      )}

                      <div className="p-3 rounded-3" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                        <div className="row g-3">
                          <div className="col-6">
                            <small className="text-muted d-block small text-uppercase fw-semibold mb-0.5" style={{ fontSize: '0.72rem' }}>Part Code</small>
                            <span className="fw-bold text-dark font-monospace">{pcbData['Part Code'] || '—'}</span>
                          </div>
                          <div className="col-6">
                            <small className="text-muted d-block small text-uppercase fw-semibold mb-0.5" style={{ fontSize: '0.72rem' }}>Version</small>
                            <span className="fw-bold text-dark font-monospace">{pcbData['Version'] || '—'}</span>
                          </div>
                          <div className="col-12 mt-2 pt-2 border-top border-200">
                            <small className="text-muted d-block small text-uppercase fw-semibold mb-0.5" style={{ fontSize: '0.72rem' }}>Model Type</small>
                            <span className="fw-bold text-slate-800" style={{ fontSize: '0.92rem' }}>{pcbData['Model Type'] || '—'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* RIGHT COMPONENT COLUMN: WORKSPACE CANVASES */}
            <div className={requiresTrackingBar ? "col-12 col-xl-8" : "col-12"}>
              <div className="card border-slate-200 shadow-sm" style={{ borderRadius: '12px' }}>
                <div className="card-header bg-white border-bottom-0 p-3 pt-4 px-4">
                  <div className="d-flex align-items-center gap-2">
                    <span className="text-muted text-uppercase font-monospace small" style={{ fontSize: '0.72rem' }}>
                      {activeSection === 'entry' ? 'Entry Section' : activeSection === 'inventory' ? 'Inventory Section' : 'Performance Dashboard'}
                    </span>
                    <span className="text-muted small">/</span>
                    <span className="fw-bold text-dark text-uppercase small" style={{ fontSize: '0.72rem', letterSpacing: '0.05em' }}>
                      {activeTab === 'dummysrno' ? 'Dummy Assignment' :
                       activeTab === 'tagentry' ? 'First Testing' :
                       activeTab === 'consumption' ? 'Debug Management' :
                       activeTab === 'setting' ? 'Scrap Ledger' :
                       activeTab === 'test' ? 'Final Run Processing' :
                       activeTab === 'qcfail' ? 'QC Fail Ledger' :
                       activeTab === 'fileupload' ? 'Batch Importer' :
                       activeTab === 'requisition' ? 'Request Parts' :
                       activeTab === 'elect_inventory' ? 'Parts Stock' :
                       'Workspace Stats'}
                    </span>
                  </div>
                </div>

            <div className="card-body p-4 pt-3" style={{ minHeight: '500px' }}>
              {fetchStatus === 'error' && requiresTrackingBar && (
                <div className="alert alert-warning p-3 rounded-3 small mb-4">
                  ℹ️ Actions on form components are locked until valid contextual keys are registered via the lookup sidebar.
                </div>
              )}
              {activeSection === 'entry' && activeTab === 'tagentry' && (
                <FirstTestingTab pcbData={pcbData} serialNumber={serialNumber} clientLotNo={clientLotNo} isLoading={isLoading} serialNumberInputRef={serialNumberInputRef} />
              )}
              {activeSection === 'entry' && activeTab === 'consumption' && (
                <DebugTab pcbData={pcbData} serialNumber={serialNumber} clientLotNo={clientLotNo} isLoading={isLoading} serialNumberInputRef={serialNumberInputRef} />
              )}
              {activeSection === 'entry' && activeTab === 'setting' && (
                <ScrapTab pcbData={pcbData} serialNumber={serialNumber} clientLotNo={clientLotNo} isLoading={isLoading} serialNumberInputRef={serialNumberInputRef} />
              )}
              {activeSection === 'entry' && activeTab === 'test' && (
                <FinalTestTab serialNumber={serialNumber} />
              )}
              {activeSection === 'entry' && activeTab === 'qcfail' && (
                <QcFailTab pcbData={pcbData} serialNumber={serialNumber} clientLotNo={clientLotNo} isLoading={isLoading} serialNumberInputRef={serialNumberInputRef} />
              )}
              {activeSection === 'entry' && activeTab === 'fileupload' && (
                <FileUploadSection />
              )}
              {activeSection === 'entry' && activeTab === 'dummysrno' && (
                <DummySrNoEntry />
              )}
              
              {activeSection === 'inventory' && activeTab === 'requisition' && (
                <ComponentRequestTab serialNumber={serialNumber} clientLotNo={clientLotNo} />
              )}
              {activeSection === 'inventory' && activeTab === 'elect_inventory' && (
                <ElectricianAllocationsTab />
              )}

              {/* READ-ONLY PERFORMANCE DASHBOARD TAB FOR TECHNICIANS */}
              {activeSection === 'dashboard' && (
                <div className="container-fluid px-0">
                  <div className="row mb-4">
                    <div className="col-12 border-bottom pb-2 mb-4">
                      <p className="eyebrow text-warning mb-0" style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                        Technician Workspace Dashboard
                      </p>
                      <h5 className="fw-bold text-slate-800 m-0">My Operations Overview</h5>
                    </div>
                  </div>

                  <div className="row g-3 mb-4">
                    <div className="col-md-4">
                      <div className="card bg-slate-900 text-white p-3 border-slate-700 h-100">
                        <small className="text-white-50 text-uppercase fw-semibold" style={{ fontSize: '0.72rem' }}>Total Requests Submitted</small>
                        <h4 className="fw-bold font-monospace text-warning m-0 mt-2">{requests.length}</h4>
                      </div>
                    </div>
                    <div className="col-md-4">
                      <div className="card bg-slate-900 text-white p-3 border-slate-700 h-100">
                        <small className="text-white-50 text-uppercase fw-semibold" style={{ fontSize: '0.72rem' }}>Pending Requests</small>
                        <h4 className="fw-bold font-monospace text-warning m-0 mt-2">{requests.filter(r => r.status === 'Pending').length}</h4>
                      </div>
                    </div>
                    <div className="col-md-4">
                      <div className="card bg-slate-900 text-white p-3 border-slate-700 h-100">
                        <small className="text-white-50 text-uppercase fw-semibold" style={{ fontSize: '0.72rem' }}>Completed Repairs</small>
                        <h4 className="fw-bold font-monospace text-success m-0 mt-2">{requests.filter(r => r.status === 'Completed').length}</h4>
                      </div>
                    </div>
                  </div>

                  <div className="row">
                    <div className="col-12">
                      <div className="card border-slate-200 p-4 bg-white text-dark shadow-sm">
                        <h6 className="fw-bold text-slate-800 mb-3">Recent Requisitions Log</h6>
                        {reqLoading ? (
                          <p className="text-muted font-monospace text-center py-4">Syncing recent log records...</p>
                        ) : requests.length === 0 ? (
                          <p className="text-muted text-center py-4">No recent requisition logs found.</p>
                        ) : (
                          <div className="table-responsive">
                            <table className="table table-striped align-middle mb-0" style={{ fontSize: '0.85rem' }}>
                              <thead>
                                <tr>
                                  <th>Request Date</th>
                                  <th>Target PCB</th>
                                  <th>Component Parts</th>
                                  <th className="text-center">Status</th>
                                </tr>
                              </thead>
                              <tbody>
                                {requests.slice(0, 10).map((r) => (
                                  <tr key={r.id}>
                                    <td className="font-monospace text-muted">{new Date(r.request_date).toLocaleString()}</td>
                                    <td>
                                      {r.pcb_sr_no ? (
                                        <div className="d-flex flex-column gap-0.5 small">
                                          <div><span className="text-muted">S/N:</span> <code className="text-dark bg-light px-1.5 py-0.5 border rounded font-monospace" style={{ fontSize: '0.74rem' }}>{r.pcb_sr_no}</code></div>
                                          <div><span className="text-muted">Lot:</span> <code className="text-dark bg-light px-1.5 py-0.5 border rounded font-monospace" style={{ fontSize: '0.74rem' }}>{r.client_lot_no || 'NA'}</code></div>
                                          <div><span className="text-muted">Model:</span> <span className="badge bg-secondary font-monospace" style={{ fontSize: '0.7rem' }}>{r.pcb_part_code}</span></div>
                                        </div>
                                      ) : (
                                        <code className="text-dark bg-light px-1.5 py-0.5 border rounded font-monospace">{r.pcb_part_code || 'N/A'}</code>
                                      )}
                                    </td>
                                    <td>
                                      <div className="d-flex flex-column gap-1">
                                        {r.items?.map((item, idx) => (
                                          <span key={idx} className="small text-secondary">
                                            • {item.part_name} (Allocated: {item.allocated_quantity} | Used: {item.used_quantity || 0})
                                          </span>
                                        ))}
                                      </div>
                                    </td>
                                    <td className="text-center">
                                      <span className={`badge text-uppercase rounded-1 px-2.5 py-1.5 ${
                                        r.status === 'Approved' ? 'bg-info text-dark' : 
                                        r.status === 'Rejected' ? 'bg-danger text-white' : 
                                        r.status === 'Completed' ? 'bg-success text-white' :
                                        'bg-warning text-dark'
                                      }`} style={{ fontSize: '0.7rem' }}>
                                        {r.status}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
              
            </div>
          </div>
        </div>

      </div>
    </div>
  </div>
</div>
  );
};

export default PCBFrontend;