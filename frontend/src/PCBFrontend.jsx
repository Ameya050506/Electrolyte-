import React, { useState, useRef } from 'react';
import ComponentRequestTab from './components/tabs/ComponentRequestTab';
import ElectricianInventoryTab from './components/tabs/ElectricianInventoryTab';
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
  const [activeTab, setActiveTab] = useState('tagentry');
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

  const requiresTrackingBar = activeTab !== 'dummysrno' && activeTab !== 'test' && activeTab !== 'fileupload' && activeTab !== 'elect_inventory' && activeTab !== 'elect_allocations';

  return (
    <div className="container-fluid px-0 py-1">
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
              
<ul className="nav nav-pills card-header-pills gap-1">
  {[
    { id: 'dummysrno', label: 'Dummy Assignment' },
    { id: 'tagentry', label: 'First Testing' },
    { id: 'consumption', label: 'Debug Management' },
    { id: 'requisition', label: 'Request Parts' },
    { id: 'elect_inventory', label: 'Parts Stock' },
    { id: 'elect_allocations', label: 'Allocations & Usage' },
    { id: 'setting', label: 'Scrap Ledger' },
    { id: 'test', label: 'Final Run Processing' },
    { id: 'qcfail', label: 'QC Fail Ledger' },
    { id: 'fileupload', label: 'Batch Importer' }
  ].map((tab) => (
                  <li className="nav-item" key={tab.id}>
                    <button
                      className={`nav-link fw-semibold px-3 py-2 ${activeTab === tab.id ? 'active bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover-bg-light'}`}
                      style={{ fontSize: '0.84rem', borderRadius: '6px', transition: 'all 0.15s ease' }}
                      onClick={() => setActiveTab(tab.id)}
                    >
                      {tab.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="card-body p-4 pt-3" style={{ minHeight: '500px' }}>
              {fetchStatus === 'error' && requiresTrackingBar && (
                <div className="alert alert-warning p-3 rounded-3 small mb-4">
                  ℹ️ Actions on form components are locked until valid contextual keys are registered via the lookup sidebar.
                </div>
              )}
              {activeTab === 'tagentry' && (
                <FirstTestingTab pcbData={pcbData} serialNumber={serialNumber} clientLotNo={clientLotNo} isLoading={isLoading} serialNumberInputRef={serialNumberInputRef} />
              )}
              {activeTab === 'consumption' && (
                <DebugTab pcbData={pcbData} serialNumber={serialNumber} clientLotNo={clientLotNo} isLoading={isLoading} serialNumberInputRef={serialNumberInputRef} />
              )}
              {activeTab === 'requisition' && (
                <ComponentRequestTab serialNumber={serialNumber} clientLotNo={clientLotNo} />
              )}
              {activeTab === 'elect_inventory' && (
                <ElectricianInventoryTab />
              )}
              {activeTab === 'elect_allocations' && (
                <ElectricianAllocationsTab />
              )}
              {activeTab === 'setting' && (
                <ScrapTab pcbData={pcbData} serialNumber={serialNumber} clientLotNo={clientLotNo} isLoading={isLoading} serialNumberInputRef={serialNumberInputRef} />
              )}
              {activeTab === 'test' && (
                <FinalTestTab serialNumber={serialNumber} />
              )}
              {activeTab === 'qcfail' && (
                <QcFailTab pcbData={pcbData} serialNumber={serialNumber} clientLotNo={clientLotNo} isLoading={isLoading} serialNumberInputRef={serialNumberInputRef} />
              )}
              {activeTab === 'fileupload' && (
                <FileUploadSection />
              )}
              {activeTab === 'dummysrno' && (
                <DummySrNoEntry />
              )}
              
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default PCBFrontend;