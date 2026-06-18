import React, { useEffect, useState } from 'react';

const DummySrNoEntry = () => {
  const [dummySrNoData, setDummySrNoData] = useState({ partCode: '', dummyNo: '', pcbSrNo: '', clientLotNo: '' });
  const [dummySrNoMatches, setDummySrNoMatches] = useState([]);
  const [dummySrNoMsg, setDummySrNoMsg] = useState('');
  const [bulkFile, setBulkFile] = useState(null);
  const [bulkUploadLoading, setBulkUploadLoading] = useState(false);
  const [bulkUploadMsg, setBulkUploadMsg] = useState('');
  const [bulkUploadResult, setBulkUploadResult] = useState(null);
  const [dummyCounts, setDummyCounts] = useState([]);
  const [dummyCountsLoading, setDummyCountsLoading] = useState(false);
  const [dummyCountsError, setDummyCountsError] = useState(null);

  const fetchDummyCounts = async () => {
    setDummyCountsLoading(true);
    setDummyCountsError(null);
    try {
      const response = await fetch((import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000') + '/api/dummy/remaining');
      if (!response.ok) throw new Error('Failed to fetch dummy counts');
      const result = await response.json();
      setDummyCounts(result.data || []);
    } catch (err) {
      setDummyCountsError(err.message || 'Unknown error');
    } finally {
      setDummyCountsLoading(false);
    }
  };

  useEffect(() => {
    fetchDummyCounts();
  }, []);

  const submitDummySrNoToDB = async (data) => {
    try {
      setDummySrNoMsg('⏳ Updating database...');

      const response = await fetch((import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000') + '/api/dummy/update-pcb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partCode: data.partCode,
          dummyNo: data.dummyNo,
          pcbSrNo: data.pcbSrNo,
          clientLotNo: data.clientLotNo
        })
      });

      const result = await response.json();

      if (!response.ok) {
        setDummySrNoMsg(`❌ ${result.message || 'Failed to update database'}`);
        return;
      }

      const newMatch = {
        partCode: data.partCode,
        dummyNo: data.dummyNo,
        pcbSrNo: data.pcbSrNo,
        clientLotNo: data.clientLotNo,
        timestamp: new Date().toLocaleString()
      };

      setDummySrNoMatches(prev => [newMatch, ...prev]);
      setDummySrNoMsg('✅ Database updated successfully!');

      setDummySrNoData({ partCode: '', dummyNo: '', pcbSrNo: '', clientLotNo: '' });
      fetchDummyCounts();
    } catch (error) {
      console.error('Error submitting to database:', error);
      setDummySrNoMsg(`❌ Error: ${error.message}`);
    }
  };

  const handleDummySrNoChange = (e) => {
    const { name, value } = e.target;
    const updatedData = { ...dummySrNoData, [name]: value };
    setDummySrNoData(updatedData);
    setDummySrNoMsg('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      if (dummySrNoData.partCode && dummySrNoData.dummyNo && dummySrNoData.pcbSrNo && dummySrNoData.clientLotNo) {
        submitDummySrNoToDB(dummySrNoData);
      } else {
        setDummySrNoMsg('❌ Please fill in all fields before submitting.');
      }
    }
  };

  const handleDummySrNoMatch = () => {
    if (!dummySrNoData.dummyNo || !dummySrNoData.pcbSrNo || !dummySrNoData.clientLotNo) {
      setDummySrNoMsg('❌ Please fill Dummy No., Pcb_sr_no and Lot no. fields');
      return;
    }
    if (!dummySrNoData.partCode) {
      setDummySrNoMsg('❌ Please select a Part Code');
      return;
    }
    submitDummySrNoToDB(dummySrNoData);
  };

  const handleClearDummySrNoMatch = (index) => {
    setDummySrNoMatches(prev => prev.filter((_, i) => i !== index));
  };

  const handleClearAllDummySrNo = () => {
    setDummySrNoMatches([]);
    setDummySrNoData({ partCode: '', dummyNo: '', pcbSrNo: '', clientLotNo: '' });
    setDummySrNoMsg('');
  };

  const handleBulkFileChange = (e) => {
    const selectedFile = e.target.files?.[0] || null;
    setBulkFile(selectedFile);
    setBulkUploadMsg('');
    setBulkUploadResult(null);
  };

  const handleBulkUpload = async () => {
    if (!bulkFile) {
      setBulkUploadMsg('❌ Please select an Excel file first.');
      return;
    }

    try {
      setBulkUploadLoading(true);
      setBulkUploadMsg('⏳ Uploading and processing file...');
      setBulkUploadResult(null);

      const formData = new FormData();
      formData.append('file', bulkFile);

      const response = await fetch((import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000') + '/api/dummy/bulk-upload', {
        method: 'POST',
        body: formData
      });

      const result = await response.json();

      if (!response.ok) {
        setBulkUploadMsg(`❌ ${result.message || 'Bulk upload failed'}`);
        return;
      }

      setBulkUploadResult(result);
      setBulkUploadMsg(
        result.summary?.failed > 0
          ? `⚠️ Processed with some errors: ${result.summary.successful} successful, ${result.summary.failed} failed.`
          : `✅ Bulk upload completed successfully: ${result.summary.successful} rows updated.`
      );

      setBulkFile(null);
      const fileInput = document.getElementById('dummy-bulk-file-input');
      if (fileInput) fileInput.value = '';
      fetchDummyCounts();
    } catch (error) {
      console.error('Bulk upload error:', error);
      setBulkUploadMsg(`❌ Error: ${error.message}`);
    } finally {
      setBulkUploadLoading(false);
    }
  };

  return (
    <div className="row g-3">
      <div className="col-12">
        <h5 className="card-title mb-4">
          <i className="bi bi-hash me-2"></i>
          Dummy Sr No. Entry
        </h5>
      </div>

      <div className="col-12">
        <div className="d-flex justify-content-between align-items-center mb-2">
          <h6 className="mb-0">Live Tracker</h6>
          <button
            type="button"
            className="btn btn-sm btn-outline-primary"
            onClick={fetchDummyCounts}
            disabled={dummyCountsLoading}
          >
            <i className="bi bi-arrow-clockwise me-1"></i>
            Refresh
          </button>
        </div>

        {dummyCountsLoading && (
          <div className="alert alert-info d-flex align-items-center mb-3" role="alert">
            <div className="spinner-border spinner-border-sm me-2" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
            Fetching remaining Dummy Serial Numbers...
          </div>
        )}

        {dummyCountsError && (
          <div className="alert alert-danger mb-3" role="alert">
            <i className="bi bi-exclamation-triangle me-2"></i>
            {dummyCountsError}
          </div>
        )}

        {!dummyCountsLoading && !dummyCountsError && dummyCounts.length === 0 && (
          <div className="alert alert-warning mb-3" role="alert">
            <i className="bi bi-info-circle me-2"></i>
            No Dummy Serial Numbers available (length ≤ 12) in manufacturing_data.
          </div>
        )}

        {!dummyCountsLoading && !dummyCountsError && dummyCounts.length > 0 && (
          <div className="row g-3">
            {dummyCounts.map((item, idx) => (
              <div className="col-md-4 col-lg-3" key={`${item.part_code}-${idx}`}>
                <div className="card h-100 border-primary">
                  <div className="card-body d-flex flex-column">
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <span className="badge bg-primary">{item.part_code || 'N/A'}</span>
                      <i className="bi bi-stack" aria-hidden="true"></i>
                    </div>
                    <h4 className="fw-bold mb-1">{item.remaining}</h4>
                    <p className="text-muted mb-0">Dummy Sr No. ≤ 12 chars</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="col-12">
        <div className="card border-info">
          <div className="card-header bg-info text-white">
            <h6 className="mb-0">Bulk Upload (Excel)</h6>
          </div>
          <div className="card-body">
            <div className="row g-3 align-items-end">
              <div className="col-md-8">
                <label className="form-label fw-bold">Upload Excel File</label>
                <input
                  id="dummy-bulk-file-input"
                  type="file"
                  className="form-control"
                  accept=".xlsx,.xls"
                  onChange={handleBulkFileChange}
                  disabled={bulkUploadLoading}
                />
                <small className="text-muted">
                  Required columns: Lot no., Part Code, Dummy no., Pcb_sr_no
                </small>
              </div>
              <div className="col-md-4 d-grid">
                <button
                  type="button"
                  className="btn btn-info text-white"
                  onClick={handleBulkUpload}
                  disabled={bulkUploadLoading}
                >
                  {bulkUploadLoading ? 'Processing...' : 'Upload & Process'}
                </button>
              </div>
            </div>

            {bulkUploadMsg && (
              <div className={`alert mt-3 mb-0 ${bulkUploadMsg.includes('✅') ? 'alert-success' : bulkUploadMsg.includes('⚠️') ? 'alert-warning' : 'alert-danger'}`}>
                {bulkUploadMsg}
              </div>
            )}
          </div>
        </div>
      </div>

      {bulkUploadResult && (
        <div className="col-12">
          <div className="card border-warning">
            <div className="card-header bg-warning">
              <h6 className="mb-0">Bulk Upload Result</h6>
            </div>
            <div className="card-body">
              <p className="mb-2">
                <strong>Total:</strong> {bulkUploadResult.summary?.totalRows || 0} |
                <strong className="ms-2 text-success">Success:</strong> {bulkUploadResult.summary?.successful || 0} |
                <strong className="ms-2 text-danger">Failed:</strong> {bulkUploadResult.summary?.failed || 0}
              </p>

              {Array.isArray(bulkUploadResult.failed) && bulkUploadResult.failed.length > 0 && (
                <div className="table-responsive">
                  <table className="table table-sm table-striped table-bordered align-middle">
                    <thead className="table-light">
                      <tr>
                        <th>Row</th>
                        <th>Part Code</th>
                        <th>Dummy no.</th>
                        <th>Pcb_sr_no</th>
                        <th>Lot no.</th>
                        <th>Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bulkUploadResult.failed.map((row, index) => (
                        <tr key={`${row.rowNumber}-${index}`}>
                          <td>{row.rowNumber}</td>
                          <td>{row.partCode || '-'}</td>
                          <td>{row.dummyNo || '-'}</td>
                          <td>{row.pcbSrNo || '-'}</td>
                          <td>{row.clientLotNo || '-'}</td>
                          <td className="text-danger">{row.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="col-12">
        <div className="card border-primary">
          <div className="card-header bg-primary text-white">
            <h6 className="mb-0">Add New Entry</h6>
          </div>
          <div className="card-body">
            <div className="row g-3">
              <div className="col-md-3">
                <label className="form-label fw-bold">Part Code <span className="text-danger">*</span></label>
                <select
                  className="form-select form-select-lg"
                  name="partCode"
                  value={dummySrNoData.partCode}
                  onChange={handleDummySrNoChange}
                >
                  <option value="">-- Select Part Code --</option>
                  {dummyCounts
                    .filter(item => item.remaining > 0)
                    .map(item => (
                      <option key={item.part_code} value={item.part_code}>
                        {item.part_code} ({item.remaining})
                      </option>
                    ))}
                </select>
              </div>

              <div className="col-md-3">
                <label className="form-label fw-bold">Dummy No. <span className="text-danger">*</span></label>
                <input
                  type="text"
                  className="form-control form-control-lg"
                  name="dummyNo"
                  placeholder="Enter Dummy Number"
                  value={dummySrNoData.dummyNo}
                  onChange={handleDummySrNoChange}
                />
              </div>

              <div className="col-md-3">
                <label className="form-label fw-bold">Pcb_sr_no <span className="text-danger">*</span></label>
                <input
                  type="text"
                  className="form-control form-control-lg"
                  name="pcbSrNo"
                  placeholder="Enter PCB Serial Number"
                  value={dummySrNoData.pcbSrNo}
                  onChange={handleDummySrNoChange}
                  onKeyDown={handleKeyDown}
                />
              </div>

              <div className="col-md-3">
                <label className="form-label fw-bold">Lot no. <span className="text-danger">*</span></label>
                <input
                  type="text"
                  className="form-control form-control-lg"
                  name="clientLotNo"
                  placeholder="Enter Client Lot No"
                  value={dummySrNoData.clientLotNo}
                  onChange={handleDummySrNoChange}
                  onKeyDown={handleKeyDown}
                />
              </div>

              {dummySrNoMsg && (
                <div className="col-12">
                  <div className={`alert ${dummySrNoMsg.includes('✅') ? 'alert-success' : 'alert-danger'} mb-0`}>
                    {dummySrNoMsg}
                  </div>
                </div>
              )}

              <div className="col-12 d-flex gap-2">
                <button type="button" className="btn btn-success btn-lg" onClick={handleDummySrNoMatch}>
                  <i className="bi bi-check-circle me-2"></i>
                  Add Match
                </button>
                <button
                  type="button"
                  className="btn btn-outline-danger btn-lg"
                  onClick={handleClearAllDummySrNo}
                  disabled={dummySrNoMatches.length === 0 && !dummySrNoData.partCode && !dummySrNoData.dummyNo && !dummySrNoData.pcbSrNo && !dummySrNoData.clientLotNo}
                >
                  <i className="bi bi-trash me-2"></i>
                  Clear All
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {dummySrNoMatches.length > 0 && (
        <div className="col-12">
          <div className="card border-success">
            <div className="card-header bg-success text-white">
              <h6 className="mb-0">
                <i className="bi bi-eye me-2"></i>
                Preview of Matches ({dummySrNoMatches.length})
              </h6>
            </div>
            <div className="card-body">
              <div className="table-responsive">
                <table className="table table-hover table-striped">
                  <thead className="table-light">
                    <tr>
                      <th>S.No</th>
                      <th>Part Code</th>
                      <th>Dummy No.</th>
                      <th>PCB Sr No.</th>
                      <th>Lot no.</th>
                      <th>Timestamp</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dummySrNoMatches.map((match, index) => (
                      <tr key={index}>
                        <td className="fw-bold">#{index + 1}</td>
                        <td><span className="badge bg-info">{match.partCode}</span></td>
                        <td><code>{match.dummyNo}</code></td>
                        <td><code>{match.pcbSrNo}</code></td>
                        <td><code>{match.clientLotNo}</code></td>
                        <td><small className="text-muted">{match.timestamp}</small></td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => handleClearDummySrNoMatch(index)}
                          >
                            <i className="bi bi-trash"></i>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {dummySrNoMatches.length === 0 && (
        <div className="col-12">
          <div className="alert alert-info text-center py-5">
            <i className="bi bi-inbox" style={{ fontSize: '2rem' }}></i>
            <p className="mb-0 mt-3">No matches added yet. Fill in the form and click "Add Match" to get started.</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default DummySrNoEntry;
