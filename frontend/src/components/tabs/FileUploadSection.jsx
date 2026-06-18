import React, { useState } from 'react';
import { buildPreviewFromFile } from '../../utils/previewUtils';

const FileUploadSection = () => {
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [uploadStatus, setUploadStatus] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [filePreview, setFilePreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const generateFilePreview = async (file) => {
    setPreviewLoading(true);
    try {
      const preview = await buildPreviewFromFile(file, { sheetOrder: [1, 0], rows: 5 });
      setFilePreview(preview);
    } catch (error) {
      console.error('Error reading file:', error);
      setFilePreview({ fileName: file?.name || 'file', error: 'Unable to preview this file. It may not be a valid Excel file.' });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleFileInputChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadedFiles(prev => [...prev, ...files]);
    setUploadStatus(null);
    setUploadProgress(0);
    setFilePreview(null);
    generateFilePreview(files[0]);
  };

  const removeFile = (index) => {
    setUploadedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleFileUpload = async () => {
    if (uploadedFiles.length === 0) return;
    setUploadStatus('uploading');
    setUploadProgress(5);
    try {
      const formData = new FormData();
      uploadedFiles.forEach(f => formData.append('files', f));
      const resp = await fetch((import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000' ) + '/api/data/upload', {
        method: 'POST',
        body: formData
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setUploadStatus('error');
        setUploadProgress(0);
        console.error('Upload error', json);
      } else {
        setUploadStatus('success');
        setUploadProgress(100);
      }
    } catch (err) {
      console.error('Upload failed', err);
      setUploadStatus('error');
      setUploadProgress(0);
    }
  };

  return (
    <div className="row g-3">
      <div className="col-12">
        <h5 className="card-title mb-4">Upload Files</h5>
      </div>

      <div className="col-12">
        <div
          className="border-2 border-dashed rounded p-5 text-center"
          style={{
            borderColor: '#007bff',
            backgroundColor: '#f8f9fa',
            cursor: 'pointer',
            transition: 'all 0.3s ease'
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.currentTarget.style.backgroundColor = '#e7f3ff';
          }}
          onDragLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#f8f9fa';
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.currentTarget.style.backgroundColor = '#f8f9fa';
            const files = Array.from(e.dataTransfer.files);
            setUploadedFiles(prev => [...prev, ...files]);
            setUploadStatus(null);
            setUploadProgress(0);
            setFilePreview(null);
            if (files.length > 0) {
              generateFilePreview(files[0]);
            }
          }}
        >
          <input
            type="file"
            id="fileInput"
            multiple
            onChange={handleFileInputChange}
            style={{ display: 'none' }}
            accept="*/*"
          />
          <label htmlFor="fileInput" style={{ cursor: 'pointer', marginBottom: 0 }}>
            <div className="mb-3">
              <i className="bi bi-cloud-arrow-up" style={{ fontSize: '2.5rem', color: '#007bff' }}></i>
            </div>
            <p className="mb-2 fw-bold" style={{ fontSize: '1.1rem' }}>
              Click to browse or drag and drop files here
            </p>
            <p className="text-muted mb-0">
              You can upload single or multiple files
            </p>
          </label>
        </div>
      </div>

      {uploadedFiles.length > 0 && (
        <div className="col-12">
          <div className="card bg-light">
            <div className="card-body">
              <h6 className="card-title mb-3">
                Files Selected: <span className="badge bg-primary">{uploadedFiles.length}</span>
              </h6>
              <div className="list-group">
                {uploadedFiles.map((file, index) => (
                  <div key={index} className="list-group-item d-flex justify-content-between align-items-center">
                    <div className="d-flex align-items-center flex-grow-1">
                      <i className="bi bi-file-earmark me-2" style={{ color: '#6c757d' }}></i>
                      <div>
                        <div className="fw-bold">{file.name}</div>
                        <small className="text-muted">{(file.size / 1024).toFixed(2)} KB</small>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => {
                        removeFile(index);
                        setFilePreview(null);
                      }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {filePreview && (
        <div className="col-12">
          <div className="card border-info">
            <div className="card-header bg-info text-white">
              <h6 className="mb-0">
                <i className="bi bi-eye me-2"></i>
                Preview: {filePreview.fileName}
              </h6>
            </div>
            <div className="card-body">
              {previewLoading ? (
                <div className="text-center py-4">
                  <div className="spinner-border text-info" role="status">
                    <span className="visually-hidden">Loading preview...</span>
                  </div>
                  <p className="mt-2 text-muted">Loading preview...</p>
                </div>
              ) : filePreview.error ? (
                <div className="alert alert-warning mb-0">
                  <i className="bi bi-exclamation-triangle me-2"></i>
                  {filePreview.error}
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm table-striped table-hover">
                    <thead className="table-light">
                      <tr>
                        {filePreview.columns.map((col, idx) => (
                          <th key={idx} style={{ maxWidth: '150px' }}>
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filePreview.rows.map((row, rowIdx) => (
                        <tr key={rowIdx}>
                          {filePreview.columns.map((col, colIdx) => (
                            <td
                              key={colIdx}
                              style={{ maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                            >
                              {row[col] || '-'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="text-muted text-center mt-3 mb-0">
                    <small>
                      <i className="bi bi-info-circle me-2"></i>Showing first 5 rows of the file
                    </small>
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {uploadStatus === 'uploading' && (
        <div className="col-12">
          <div className="progress" style={{ height: '25px' }}>
            <div
              className="progress-bar bg-success"
              role="progressbar"
              style={{ width: `${uploadProgress}%` }}
              aria-valuenow={uploadProgress}
              aria-valuemin="0"
              aria-valuemax="100"
            >
              {uploadProgress}%
            </div>
          </div>
          <p className="text-center text-muted mt-2 mb-0">Uploading files...</p>
        </div>
      )}

      {uploadStatus === 'success' && (
        <div className="col-12">
          <div className="alert alert-success alert-dismissible fade show" role="alert">
            <i className="bi bi-check-circle me-2"></i>
            <strong>Success!</strong> Files uploaded successfully.
            <button type="button" className="btn-close" onClick={() => setUploadStatus(null)}></button>
          </div>
        </div>
      )}

      {uploadStatus === 'error' && (
        <div className="col-12">
          <div className="alert alert-danger alert-dismissible fade show" role="alert">
            <i className="bi bi-exclamation-circle me-2"></i>
            <strong>Error!</strong> Failed to upload files. Please try again.
            <button type="button" className="btn-close" onClick={() => setUploadStatus(null)}></button>
          </div>
        </div>
      )}

      <div className="col-12 d-flex gap-2">
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleFileUpload}
          disabled={uploadedFiles.length === 0 || uploadStatus === 'uploading'}
        >
          <i className="bi bi-cloud-arrow-up me-2"></i>
          Upload Files
        </button>
        <button
          type="button"
          className="btn btn-outline-secondary"
          onClick={() => {
            setUploadedFiles([]);
            setUploadStatus(null);
            setUploadProgress(0);
          }}
          disabled={uploadedFiles.length === 0}
        >
          Clear All
        </button>
      </div>
    </div>
  );
};

export default FileUploadSection;
