import React, { useMemo, useRef, useState } from 'react';
import SingleBarcodeSearch from '../SingleBarcodeSearch';

import { buildPreviewFromFile } from '../../utils/previewUtils';



const FinalTestTab = () => {

  const previewTimerRef = useRef(null);
  const uploadResultTimerRef = useRef(null);

  const [singleBarcodeInput, setSingleBarcodeInput] = useState('');
  const [singleBarcodeLoading, setSingleBarcodeLoading] = useState(false);
  const [singleBarcodeResult, setSingleBarcodeResult] = useState(null);

  const [testUploadedFile, setTestUploadedFile] = useState(null);
  const [testFilePreview, setTestFilePreview] = useState(null);
  const [testPreviewLoading, setTestPreviewLoading] = useState(false);
  const [testSessionId, setTestSessionId] = useState(null);
  const [testUploading, setTestUploading] = useState(false);
  const [testUploadResult, setTestUploadResult] = useState(null);





  const loadTestPreview = async (file) => {
    setTestPreviewLoading(true);
    try {
      const preview = await buildPreviewFromFile(file, { sheetOrder: [0, 1], rows: 5 });
      setTestFilePreview(preview);
    } catch (err) {
      console.error('Preview error:', err);
      setTestFilePreview({ fileName: file?.name || 'file', error: 'Unable to preview this file.' });
    } finally {
      setTestPreviewLoading(false);
    }
  };

  const handleTestFileInputChange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setTestUploadedFile(file);
    setTestFilePreview(null);
    loadTestPreview(file);
  };

  const handleProcessAndDownload = async (uploadId) => {
    try {
      const processResp = await fetch((import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000') + '/api/test/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uploadId })
      });

      if (!processResp.ok) {
        const json = await processResp.json();
        throw new Error(json.error || 'Process failed');
      }

      const blob = await processResp.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `test_results_${uploadId}.xlsx`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      alert('✅ Results downloaded! Check red-highlighted rows for "Not Found" entries.');

      // Clear file preview and upload result after 3 seconds
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
      if (uploadResultTimerRef.current) clearTimeout(uploadResultTimerRef.current);

      previewTimerRef.current = setTimeout(() => {
        setTestFilePreview(null);
        previewTimerRef.current = null;
      }, 3000);

      uploadResultTimerRef.current = setTimeout(() => {
        setTestUploadResult(null);
        uploadResultTimerRef.current = null;
      }, 3000);
    } catch (err) {
      console.error('Process error', err);
      alert(`❌ Processing failed: ${err.message}`);
    }
  };

  const handleTestUpload = async () => {
    if (!testUploadedFile) {
      alert('Please select an Excel file');
      return;
    }

    setTestUploading(true);
    setTestUploadResult(null);
    setTestSessionId(null);

    try {
      const formData = new FormData();
      formData.append('file', testUploadedFile);

      const uploadResp = await fetch((import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000') + '/api/test/upload', {
        method: 'POST',
        body: formData
      });

      const uploadJson = await uploadResp.json();
      if (!uploadResp.ok) {
        setTestUploadResult({ success: false, message: uploadJson.error || uploadJson.message || 'Upload failed' });
        setTestSessionId(null);
      } else {
        const uploadId = uploadJson.uploadId;
        setTestUploadResult({ success: true, ...uploadJson });
        setTestSessionId(uploadId);
        alert('✅ Upload successful! Processing and downloading results...');
        await handleProcessAndDownload(uploadId);
      }
    } catch (err) {
      console.error('Test upload error', err);
      setTestUploadResult({ success: false, message: err.message });
    } finally {
      setTestUploading(false);
    }
  };

  const handleClearSession = () => {
    setTestSessionId(null);
    setTestUploadResult(null);
    setTestUploadedFile(null);
    setTestFilePreview(null);
  };

  const handleSingleBarcodeSearch = async () => {
    const barcode = singleBarcodeInput.trim();
    if (!barcode) {
      alert('Please enter a PCB barcode');
      return;
    }

    setSingleBarcodeLoading(true);
    setSingleBarcodeResult(null);

    try {
      const response = await fetch((import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000') + '/api/test/search-single', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pcbBarcode: barcode })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setSingleBarcodeResult({ found: data.found, data: data.data });
      } else {
        setSingleBarcodeResult({ found: false, data: null });
      }
    } catch (err) {
      console.error('Search error:', err);
      setSingleBarcodeResult({ found: false, error: err.message });
    } finally {
      setSingleBarcodeLoading(false);
    }
  };





  const clearUploadResult = useMemo(() => () => setTestUploadResult(null), []);

  React.useEffect(() => {
    return () => {
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
      if (uploadResultTimerRef.current) clearTimeout(uploadResultTimerRef.current);
    };
  }, []);

  return (
    <div className="row g-4">
      <div className="col-12">
        <h5 className="card-title">📊 Bulk Test Processing (Optimized)</h5>
      </div>


      <div className="col-12">
        <SingleBarcodeSearch
          singleBarcodeInput={singleBarcodeInput}
          setSingleBarcodeInput={setSingleBarcodeInput}
          singleBarcodeLoading={singleBarcodeLoading}
          singleBarcodeResult={singleBarcodeResult}
          onSearch={handleSingleBarcodeSearch}
        />
      </div>




      <div className="col-12">
        <div className="card mb-3">
          <div className="card-header d-flex justify-content-between align-items-center">
            <strong>📤 Upload & Process Excel</strong>
            <div>
              {testSessionId && <span className="badge bg-success me-2">Upload ID: {testSessionId.slice(0, 8)}...</span>}
              <button className="btn btn-sm btn-outline-secondary" onClick={handleClearSession}>Clear</button>
            </div>
          </div>
          <div className="card-body">
            <div
              className="border-2 border-dashed rounded p-4 text-center mb-3"
              style={{ borderColor: '#0d6efd', backgroundColor: '#f8f9fa', cursor: 'pointer' }}
            >
              <input type="file" id="testFileInput" onChange={handleTestFileInputChange} style={{ display: 'none' }} accept=".xlsx,.xls" />
              <label htmlFor="testFileInput" style={{ cursor: 'pointer', marginBottom: 0 }}>
                <div className="mb-2">
                  <i className="bi bi-file-earmark-spreadsheet" style={{ fontSize: '2rem', color: '#0d6efd' }}></i>
                </div>
                <p className="mb-1"><strong>Click to select an Excel file</strong></p>
                <small className="text-muted">Required Columns ("PCB_sr_no. ", "Final Testing Eng", "Final Testing QC", "packing_date" , "Electrolyte_Lot_no.")</small>
              </label>
            </div>

            <div className="row g-3 align-items-end">
              <div className="col-12 d-grid">
                <button className="btn btn-primary btn-lg" onClick={handleTestUpload} disabled={testUploading || !testUploadedFile}>
                  {testUploading ? '⏳ Processing...' : '🚀 Upload & Download Results'}
                </button>
              </div>
            </div>

            {testFilePreview && (
              <div className="mt-3">
                <h6>📋 File Preview (first 5 rows)</h6>
                {testPreviewLoading ? (
                  <div className="text-center py-3">
                    <div className="spinner-border text-info" role="status"></div>
                  </div>
                ) : testFilePreview.error ? (
                  <div className="alert alert-warning">{testFilePreview.error}</div>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-sm table-striped table-hover">
                      <thead className="table-light">
                        <tr>{testFilePreview.columns.map((c, i) => <th key={i}>{c}</th>)}</tr>
                      </thead>
                      <tbody>
                        {testFilePreview.rows.map((r, ri) => (
                          <tr key={ri}>{testFilePreview.columns.map((c, ci) => <td key={ci}>{r[c] ?? '-'}</td>)}</tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {testUploadResult && (
              <div className={`mt-3 alert ${testUploadResult.success ? 'alert-success' : 'alert-danger'}`}>
                <strong>{testUploadResult.success ? '✅ Success!' : '❌ Failed'}</strong>
                <br />
                {testUploadResult.success
                  ? `Processed ${testUploadResult.rowsInserted} barcodes. Excel file will shortly be downloaded to your computer.`
                  : `Error: ${testUploadResult.message}`}
                {!testUploadResult.success && (
                  <button className="btn btn-sm btn-link ps-2" onClick={clearUploadResult}>Dismiss</button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FinalTestTab;
