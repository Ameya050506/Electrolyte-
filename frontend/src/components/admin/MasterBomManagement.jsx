import React, { useState, useEffect } from 'react';

const MasterBomManagement = () => {
  const [file, setFile] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [dryRun, setDryRun] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  
  // Results states
  const [importResult, setImportResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // History states
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [lastImport, setLastImport] = useState(null);

  const auth = JSON.parse(localStorage.getItem('ae_auth') || '{}');
  const token = auth.token;
  const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  // Load history and last import on mount
  const fetchImportData = async () => {
    setLoadingHistory(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      
      const lastRes = await fetch(`${API_BASE}/api/master-bom/last-import`, { headers });
      if (lastRes.ok) {
        const lastData = await lastRes.json();
        setLastImport(lastData.lastImport);
      }

      const histRes = await fetch(`${API_BASE}/api/master-bom/imports`, { headers });
      if (histRes.ok) {
        const histData = await histRes.json();
        setHistory(histData.imports || []);
      }
    } catch (err) {
      console.error('Error loading Master BOM import logs:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchImportData();
    }
  }, [token]);

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (selected) {
      validateAndSetFile(selected);
    }
  };

  const validateAndSetFile = (selectedFile) => {
    setErrorMsg('');
    setImportResult(null);
    setSuccessMsg('');
    
    const ext = selectedFile.name.split('.').pop().toLowerCase();
    if (ext !== 'xlsx') {
      setErrorMsg('⚠️ Invalid file format. Only Excel files (.xlsx) are supported.');
      setFile(null);
      return;
    }
    setFile(selectedFile);
  };

  // Drag & Drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const handleImport = async (e) => {
    e.preventDefault();
    if (!file) {
      setErrorMsg('Please select or drop an .xlsx file first.');
      return;
    }

    setUploading(true);
    setProgress(15);
    setErrorMsg('');
    setSuccessMsg('');
    setImportResult(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      setProgress(40);
      const res = await fetch(`${API_BASE}/api/master-bom/upload?dryRun=${dryRun}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      });

      setProgress(80);
      const data = await res.json();
      setProgress(100);

      if (res.ok) {
        setImportResult(data);
        if (data.dryRun) {
          setSuccessMsg('✓ Master BOM validation completed (Dry Run). No database records were altered.');
        } else {
          setSuccessMsg('✓ Master BOM imported and synchronized successfully!');
          setFile(null); // Reset file on success
          fetchImportData(); // Refresh history log
        }
      } else {
        setErrorMsg(data.error || 'Failed to process Master BOM file.');
        if (data.details) {
          console.error(data.details);
        }
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Connection error contacting server.');
    } finally {
      setTimeout(() => {
        setUploading(false);
        setProgress(0);
      }, 500);
    }
  };

  const triggerReset = () => {
    setFile(null);
    setImportResult(null);
    setErrorMsg('');
    setSuccessMsg('');
  };

  return (
    <div className="container-fluid px-0">
      {/* HEADER SECTION */}
      <div className="row mb-3">
        <div className="col-12 border-bottom border-secondary pb-2 mb-3">
          <p className="eyebrow text-warning mb-0" style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Operations & Configuration
          </p>
          <h5 className="fw-bold text-white m-0">Master BOM Management</h5>
        </div>
      </div>

      <div className="row g-4">
        {/* LEFT COLUMN: UPLOAD PANEL */}
        <div className="col-12 col-xl-6">
          <div className="card bg-slate-900 border-secondary text-white shadow-none h-100" style={{ borderRadius: '12px' }}>
            <div className="card-header bg-transparent border-0 p-4 pb-1">
              <p className="eyebrow text-warning mb-1">Import Portal</p>
              <h5 className="fw-bold text-white m-0">Upload Excel BOM Master List</h5>
            </div>
            
            <div className="card-body p-4 d-flex flex-column justify-content-between">
              <div>
                <p className="text-white-50 small mb-4">
                  Upload the official company Master BOM sheet. The system will parse only the <strong>"Master List"</strong> sheet, validate its layout and rows, and run database synchronization. 
                </p>

                {errorMsg && <div className="alert alert-danger py-2.5 px-3 small rounded-3 mb-3">⚠️ {errorMsg}</div>}
                {successMsg && <div className="alert alert-success py-2.5 px-3 small rounded-3 mb-3">{successMsg}</div>}

                {/* DRAG AND DROP AREA */}
                <div 
                  className={`border-2 border-dashed rounded-3 p-5 text-center cursor-pointer transition-all mb-4 ${
                    isDragOver ? 'border-warning bg-slate-800' : file ? 'border-success bg-dark' : 'border-secondary bg-dark'
                  }`}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => document.getElementById('bomFileInput').click()}
                  style={{ minHeight: '180px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
                >
                  <input 
                    type="file" 
                    id="bomFileInput" 
                    className="d-none" 
                    accept=".xlsx" 
                    onChange={handleFileChange} 
                  />
                  {file ? (
                    <>
                      <i className="bi bi-file-earmark-excel text-success mb-2" style={{ fontSize: '2.5rem' }}></i>
                      <p className="m-0 fw-semibold text-white">{file.name}</p>
                      <small className="text-muted">{(file.size / 1024).toFixed(1)} KB</small>
                    </>
                  ) : (
                    <>
                      <i className="bi bi-cloud-arrow-up text-secondary mb-2" style={{ fontSize: '2.5rem' }}></i>
                      <p className="m-0 fw-semibold text-white">Drag & drop Master BOM Excel file here</p>
                      <small className="text-muted">Supports .xlsx format only</small>
                    </>
                  )}
                </div>

                {/* DRY RUN OPTION */}
                <div className="form-check form-switch mb-4">
                  <input 
                    className="form-check-input bg-dark border-secondary" 
                    type="checkbox" 
                    role="switch" 
                    id="dryRunSwitch"
                    checked={dryRun}
                    onChange={(e) => setDryRun(e.target.checked)}
                  />
                  <label className="form-check-label text-white-50 small" htmlFor="dryRunSwitch">
                    Dry Run Validation Only (Validate files without saving database changes)
                  </label>
                </div>

                {/* PROGRESS BAR */}
                {uploading && (
                  <div className="mb-4">
                    <div className="d-flex justify-content-between text-white-50 small mb-1">
                      <span>Analyzing & Parsing BOM...</span>
                      <span>{progress}%</span>
                    </div>
                    <div className="progress bg-dark border border-secondary" style={{ height: '8px' }}>
                      <div 
                        className="progress-bar bg-warning progress-bar-striped progress-bar-animated" 
                        role="progressbar" 
                        style={{ width: `${progress}%` }}
                      ></div>
                    </div>
                  </div>
                )}
              </div>

              <div className="d-flex gap-2.5 pt-3">
                <button 
                  className="btn btn-warning text-dark fw-bold px-4 py-2 w-100" 
                  onClick={handleImport}
                  disabled={!file || uploading}
                >
                  {uploading ? 'Processing...' : dryRun ? 'Validate File' : 'Import Master BOM'}
                </button>
                {file && (
                  <button className="btn btn-outline-light px-3 py-2" onClick={triggerReset} disabled={uploading}>
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: SUMMARY PANEL */}
        <div className="col-12 col-xl-6">
          <div className="card bg-slate-900 border-secondary text-white shadow-none h-100" style={{ borderRadius: '12px' }}>
            <div className="card-header bg-transparent border-0 p-4 pb-1 d-flex justify-content-between align-items-center">
              <div>
                <p className="eyebrow text-warning mb-1">Parsing Diagnostics</p>
                <h5 className="fw-bold text-white m-0">Import Summary & Logs</h5>
              </div>
              <button className="btn btn-sm btn-outline-light px-2" onClick={fetchImportData} disabled={loadingHistory}>
                <i className="bi bi-arrow-clockwise me-1"></i> Refresh
              </button>
            </div>

            <div className="card-body p-4 pt-3">
              {importResult ? (
                <div>
                  <div className="row g-3 mb-4">
                    <div className="col-6 col-md-3">
                      <div className="bg-dark border border-secondary rounded p-3 text-center">
                        <small className="text-white-50 d-block mb-1">Total Rows</small>
                        <h4 className="fw-bold m-0 font-monospace text-white">{importResult.summary.totalRows}</h4>
                      </div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div className="bg-dark border border-secondary rounded p-3 text-center">
                        <small className="text-white-50 d-block mb-1">{importResult.dryRun ? 'Valid Rows' : 'Imported'}</small>
                        <h4 className="fw-bold m-0 font-monospace text-success">
                          {importResult.dryRun ? importResult.summary.validRows : importResult.summary.imported}
                        </h4>
                      </div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div className="bg-dark border border-secondary rounded p-3 text-center">
                        <small className="text-white-50 d-block mb-1">Updated</small>
                        <h4 className="fw-bold m-0 font-monospace text-warning">{importResult.summary.updated ?? 0}</h4>
                      </div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div className="bg-dark border border-secondary rounded p-3 text-center">
                        <small className="text-white-50 d-block mb-1">Errors/Skips</small>
                        <h4 className={`fw-bold m-0 font-monospace ${importResult.summary.errorsCount > 0 ? 'text-danger' : 'text-white'}`}>
                          {importResult.summary.errorsCount}
                        </h4>
                      </div>
                    </div>
                  </div>

                  <h6 className="fw-semibold text-white mb-2" style={{ fontSize: '0.85rem' }}>
                    Row Level Logs ({importResult.summary.errorsCount} Warnings / Exclusions)
                  </h6>
                  
                  {importResult.errors && importResult.errors.length > 0 ? (
                    <div className="border border-secondary rounded bg-dark p-3 scrollbar" style={{ maxHeight: '180px', overflowY: 'auto' }}>
                      <ul className="list-unstyled mb-0 font-monospace text-danger small">
                        {importResult.errors.map((err, i) => (
                          <li key={i} className="mb-1">
                            <span className="text-warning">Row {err.rowNum}:</span> {err.error}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="border border-secondary rounded bg-dark p-3 text-center text-muted small">
                      No errors or warnings found. All rows are valid and parsed successfully!
                    </div>
                  )}

                  <button className="btn btn-sm btn-outline-warning w-100 mt-3" onClick={() => setImportResult(null)}>
                    Reset Summary Screen
                  </button>
                </div>
              ) : lastImport ? (
                <div>
                  <div className="alert alert-dark border-secondary bg-slate-800 p-3 rounded-3 mb-4">
                    <span className="eyebrow text-warning d-block mb-1" style={{ fontSize: '0.65rem' }}>Last Successful Import Info</span>
                    <div className="d-flex justify-content-between text-white-50 small mb-1">
                      <span>Filename:</span> <strong className="text-white">{lastImport.filename}</strong>
                    </div>
                    <div className="d-flex justify-content-between text-white-50 small mb-1">
                      <span>Import Date:</span> <strong className="text-white">{new Date(lastImport.import_date).toLocaleString()}</strong>
                    </div>
                    <div className="d-flex justify-content-between text-white-50 small">
                      <span>Rows Processed:</span> <strong className="text-white">{lastImport.total_rows} rows</strong>
                    </div>
                  </div>

                  <div className="row g-2 mb-3">
                    <div className="col-4">
                      <div className="bg-dark border border-secondary rounded p-2 text-center">
                        <small className="text-white-50 small-text d-block mb-0.5" style={{ fontSize: '0.7rem' }}>New items</small>
                        <h5 className="fw-bold m-0 font-monospace text-success">{lastImport.imported}</h5>
                      </div>
                    </div>
                    <div className="col-4">
                      <div className="bg-dark border border-secondary rounded p-2 text-center">
                        <small className="text-white-50 small-text d-block mb-0.5" style={{ fontSize: '0.7rem' }}>Updated</small>
                        <h5 className="fw-bold m-0 font-monospace text-warning">{lastImport.updated}</h5>
                      </div>
                    </div>
                    <div className="col-4">
                      <div className="bg-dark border border-secondary rounded p-2 text-center">
                        <small className="text-white-50 small-text d-block mb-0.5" style={{ fontSize: '0.7rem' }}>Skipped</small>
                        <h5 className="fw-bold m-0 font-monospace text-muted">{lastImport.skipped}</h5>
                      </div>
                    </div>
                  </div>

                  {lastImport.errors && (
                    <div className="mt-3">
                      <small className="text-muted d-block mb-1">Errors logged during last run:</small>
                      <div className="border border-secondary rounded bg-dark p-2 text-danger small font-monospace scrollbar" style={{ maxHeight: '80px', overflowY: 'auto' }}>
                        {lastImport.errors}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="d-flex align-items-center justify-content-center border border-secondary rounded-3 text-muted small" style={{ minHeight: '260px' }}>
                  No import diagnostic records available. Upload a Master BOM file to view.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM SECTION: IMPORT HISTORY LIST */}
      <div className="row mt-4">
        <div className="col-12">
          <div className="card bg-slate-900 border-secondary text-white shadow-none" style={{ borderRadius: '12px' }}>
            <div className="card-header bg-transparent border-0 p-4 pb-1">
              <p className="eyebrow text-warning mb-1">Audit Trail</p>
              <h5 className="fw-bold text-white m-0">Import Logs & History</h5>
            </div>
            
            <div className="card-body p-4 pt-3">
              <div className="table-responsive border border-secondary rounded-3">
                <table className="table table-dark table-striped align-middle mb-0" style={{ fontSize: '0.82rem' }}>
                  <thead>
                    <tr>
                      <th className="ps-3">Import Timestamp</th>
                      <th>Source Excel Filename</th>
                      <th>Total Rows</th>
                      <th>New Parts</th>
                      <th>Updated</th>
                      <th>Skipped</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingHistory ? (
                      <tr>
                        <td colSpan="7" className="text-center py-4 text-muted">Synchronizing import logs...</td>
                      </tr>
                    ) : history.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="text-center py-4 text-muted">No historical imports recorded in the ledger.</td>
                      </tr>
                    ) : (
                      history.map((log) => (
                        <tr key={log.id}>
                          <td className="ps-3 font-monospace">{new Date(log.import_date).toLocaleString()}</td>
                          <td className="fw-bold text-white">{log.filename}</td>
                          <td className="font-monospace text-white-50">{log.total_rows}</td>
                          <td><span className="badge bg-success">{log.imported}</span></td>
                          <td><span className="badge bg-warning text-dark">{log.updated}</span></td>
                          <td><span className="badge bg-secondary">{log.skipped}</span></td>
                          <td>
                            <span className="badge bg-dark border border-success text-success fw-bold">
                              {log.status}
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
    </div>
  );
};

export default MasterBomManagement;
