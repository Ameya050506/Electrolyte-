import React, { useState } from 'react';
import { FIELD_LIST } from '../../constants/formConstants';

const getTodayDate = () => new Date().toISOString().split('T')[0];

const QcFailTab = ({ pcbData, serialNumber, clientLotNo, isLoading, serialNumberInputRef }) => {
  const [formData, setFormData] = useState({
    debug_by: '',
    qc_by: '',
    qc_fail_date: getTodayDate()
  });
  const [message, setMessage] = useState('');
  const [bulkFile, setBulkFile] = useState(null);
  const [bulkUploadLoading, setBulkUploadLoading] = useState(false);
  const [bulkUploadMsg, setBulkUploadMsg] = useState('');
  const [bulkUploadResult, setBulkUploadResult] = useState(null);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async () => {
    if (!serialNumber || !clientLotNo) {
      alert('Serial Number and Lot no. are required');
      return;
    }

    try {
      const response = await fetch((import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000') + `/api/qc-fail/${encodeURIComponent(serialNumber)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serial_no: serialNumber, client_lot_no: clientLotNo, ...formData })
      });

      if (!response.ok) throw new Error('Save failed');

      setMessage('✅ Saved successfully');
      setTimeout(() => setMessage(''), 3000);
      setFormData({
        debug_by: '',
        qc_by: '',
        qc_fail_date: getTodayDate()
      });

      if (serialNumberInputRef?.current) {
        serialNumberInputRef.current.focus();
        serialNumberInputRef.current.select();
      }
    } catch {
      setMessage('❌ Save failed');
      setTimeout(() => setMessage(''), 3000);
    }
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

      const response = await fetch((import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000') + '/api/qc-fail/bulk-upload', {
        method: 'POST',
        body: formData
      });

      const result = await response.json();

      if (!response.ok) {
        setBulkUploadMsg(`❌ ${result.message || result.error || 'Bulk upload failed'}`);
        return;
      }

      setBulkUploadResult(result);
      setBulkUploadMsg(
        result.summary?.failed > 0
          ? `⚠️ Processed with some errors: ${result.summary.successful} successful, ${result.summary.failed} failed.`
          : `✅ Bulk upload completed successfully: ${result.summary.successful} rows updated.`
      );

      setBulkFile(null);
      const fileInput = document.getElementById('qcfail-bulk-file-input');
      if (fileInput) fileInput.value = '';
    } catch (error) {
      console.error('QC Fail bulk upload error:', error);
      setBulkUploadMsg(`❌ Error: ${error.message}`);
    } finally {
      setBulkUploadLoading(false);
    }
  };

  return (
    <div className="row g-3">
      <div className="col-12">
        <h5 className="card-title mb-3">QC Fail Entry</h5>
      </div>

      <div className="col-12">
        <div className="card border-secondary mb-2">
          <div className="card-header bg-light fw-semibold">PCB Tag Information</div>
          <div className="card-body">
            {isLoading ? (
              <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '120px' }}>
                <div className="spinner-border text-primary" role="status">
                  <span className="visually-hidden">Loading...</span>
                </div>
              </div>
            ) : (
              <div className="row g-3">
                {FIELD_LIST.map(({ key, label }) => (
                  <div key={key} className="col-md-6 col-lg-4">
                    <div className="form-floating">
                      <input
                        className="form-control"
                        value={pcbData?.[key] || ''}
                        disabled
                        id={`qcfail-${key}`}
                        type="text"
                      />
                      <label htmlFor={`qcfail-${key}`}>{label}</label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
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
                  id="qcfail-bulk-file-input"
                  type="file"
                  className="form-control"
                  accept=".xlsx,.xls"
                  onChange={handleBulkFileChange}
                  disabled={bulkUploadLoading}
                />
                <small className="text-muted">
                  Required columns: Lot no, PCB_sr_no, Debug_By, QC_By, QC_fail_date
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
                        <th>Lot no</th>
                        <th>PCB_sr_no</th>
                        <th>Debug_By</th>
                        <th>QC_By</th>
                        <th>QC_fail_date</th>
                        <th>Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bulkUploadResult.failed.map((row, index) => (
                        <tr key={`${row.rowNumber}-${index}`}>
                          <td>{row.rowNumber}</td>
                          <td>{row.lot_no || '-'}</td>
                          <td>{row.pcb_sr_no || '-'}</td>
                          <td>{row.debug_by || '-'}</td>
                          <td>{row.qc_by || '-'}</td>
                          <td>{row.qc_fail_date || '-'}</td>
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

      <div className="col-md-4">
        <label className="form-label fw-bold">Debug_By</label>
        <input
          type="text"
          className="form-control"
          name="debug_by"
          value={formData.debug_by}
          onChange={handleChange}
          placeholder="Enter Debug By"
        />
      </div>

      <div className="col-md-4">
        <label className="form-label fw-bold">QC_By</label>
        <input
          type="text"
          className="form-control"
          name="qc_by"
          value={formData.qc_by}
          onChange={handleChange}
          placeholder="Enter QC By"
        />
      </div>

      <div className="col-md-4">
        <label className="form-label fw-bold">QC Fail_date</label>
        <input
          type="date"
          className="form-control"
          name="qc_fail_date"
          value={formData.qc_fail_date}
          onChange={handleChange}
        />
      </div>

      <div className="col-12 d-flex align-items-center gap-3">
        <button className="btn btn-primary" onClick={handleSave}>Save QC Fail</button>
        {message && <span>{message}</span>}
      </div>
    </div>
  );
};

export default QcFailTab;
