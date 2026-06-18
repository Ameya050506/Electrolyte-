import React from 'react';

function FirstTestingForm({
  data,
  onChange,
  onSave,
  message,
  savedPreview,
  clearSaved,
  fieldRefs,
  fieldOrder,
  handleKeyDown
}) {
  return (
    <div className="row g-3">
      <div className="col-12 d-flex justify-content-between align-items-center mb-2">
        <div>
          <p className="eyebrow text-slate-500 mb-0">Phase Form View</p>
          <h5 className="fw-bold text-slate-900 m-0">First Testing Operational Entry</h5>
        </div>
        {message && (
          <span className={`badge ${message.includes('✅') ? 'bg-success' : 'bg-danger'} p-2 rounded-2`}>{message}</span>
        )}
      </div>

      <div className="col-12">
        <div className="row g-3">
          <div className="col-md-4">
            <label className="form-label mb-1">Testing Assessment</label>
            <select
              name="testing_field"
              className="form-select"
              value={data.testing_field}
              onChange={onChange}
              ref={(el) => { fieldRefs.current['testing_field'] = el; }}
              onKeyDown={(e) => handleKeyDown(e, 'testing_field')}
            >
              <option value="">Select Option</option>
              <option value="Pass">Pass</option>
              <option value="Fail">Fail</option>
            </select>
          </div>

          <div className="col-md-4">
            <label className="form-label mb-1">Driver / MC Architecture</label>
            <select
              name="drv_mc_type"
              className="form-select"
              value={data.drv_mc_type}
              onChange={onChange}
              ref={(el) => { fieldRefs.current['drv_mc_type'] = el; }}
              onKeyDown={(e) => handleKeyDown(e, 'drv_mc_type')}
            >
              <option value="">Select Architecture</option>
              <option value="STM8s_DRV10983">STM8s_DRV10983</option>
              <option value="STM8s_DRV10987S/DRV10983Q1">STM8s_DRV10987S/DRV10983Q1</option>
              <option value="Nuvoton_DRV10983">Nuvoton_DRV10983</option>
            </select>
          </div>

          <div className="col-md-4">
            <label className="form-label mb-1">Failure Reason Manifest</label>
            <select
              name="failure_reason"
              className="form-select"
              value={data.failure_reason}
              onChange={onChange}
              ref={(el) => { fieldRefs.current['failure_reason'] = el; }}
              onKeyDown={(e) => handleKeyDown(e, 'failure_reason')}
            >
              <option value="">Select Reason</option>
              <option value="FOUND OK">FOUND OK</option>
              <option value="NOT WORKING">NOT WORKING</option>
            </select>
          </div>

          <div className="col-12">
            <label className="form-label mb-1">Technical Deep Analysis</label>
            <textarea
              name="analysis"
              rows="2"
              className="form-control"
              placeholder="State precise engineering failure logs..."
              value={data.analysis}
              onChange={onChange}
              ref={(el) => { fieldRefs.current['analysis'] = el; }}
              onKeyDown={(e) => handleKeyDown(e, 'analysis')}
            />
          </div>

          <div className="col-md-6">
            <label className="form-label mb-1">Component Allocations / Changes</label>
            <input
              name="component_change"
              type="text"
              className="form-control"
              value={data.component_change}
              onChange={onChange}
              ref={(el) => { fieldRefs.current['component_change'] = el; }}
              onKeyDown={(e) => handleKeyDown(e, 'component_change')}
            />
          </div>

          <div className="col-md-3">
            <label className="form-label mb-1">Board Lifecycle Status</label>
            <select
              name="status"
              className="form-select"
              value={data.status}
              onChange={onChange}
              ref={(el) => { fieldRefs.current['status'] = el; }}
              onKeyDown={(e) => handleKeyDown(e, 'status')}
            >
              <option value="">Select Status</option>
              <option value="OK">OK</option>
              <option value="Scrap">Scrap</option>
              <option value="Critical">Critical</option>
            </select>
          </div>

          <div className="col-md-3">
            <label className="form-label mb-1">ECN Validation</label>
            <select
              name="ecn"
              className="form-select"
              value={data.ecn}
              onChange={onChange}
              ref={(el) => { fieldRefs.current['ecn'] = el; }}
              onKeyDown={(e) => handleKeyDown(e, 'ecn')}
            >
              <option value="">Select</option>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </div>

          <div className="col-md-4">
            <label className="form-label mb-1">Auto Firmwares Code</label>
            <input
              name="firmware_code"
              type="text"
              className="form-control font-monospace text-slate-600 bg-light"
              style={{ fontSize: '0.84rem' }}
              value={data.firmware_code}
              disabled
            />
          </div>

          <div className="col-md-4">
            <label className="form-label mb-1">Repair Execution Date</label>
            <input
              type="date"
              name="repair_date"
              className="form-control"
              value={data.repair_date}
              onChange={onChange}
              ref={(el) => { fieldRefs.current['repair_date'] = el; }}
              onKeyDown={(e) => handleKeyDown(e, 'repair_date')}
            />
          </div>

          <div className="col-md-4">
            <label className="form-label mb-1">Assigned Testing Engineer</label>
            <input
              type="text"
              name="first_testing_engineer"
              className="form-control"
              placeholder="Input full sign-off signature"
              value={data.first_testing_engineer}
              onChange={onChange}
              ref={(el) => { fieldRefs.current['first_testing_engineer'] = el; }}
              onKeyDown={(e) => handleKeyDown(e, 'first_testing_engineer')}
            />
          </div>

          <div className="col-12">
            <label className="form-label mb-1">General Remarks</label>
            <textarea
              name="remark"
              rows="2"
              className="form-control"
              placeholder="Add auxiliary observations..."
              value={data.remark}
              onChange={onChange}
              ref={(el) => { fieldRefs.current['remark'] = el; }}
              onKeyDown={(e) => handleKeyDown(e, 'remark')}
            />
          </div>

          <div className="col-12 mt-3 pt-2">
            <button className="btn btn-dark bg-slate-900 border-0 px-4 fw-bold" onClick={onSave}>
              Commit Records Log
            </button>
          </div>

          {savedPreview.length > 0 && (
            <div className="col-12 mt-4">
              <div className="card border-slate-200 shadow-sm">
                <div className="card-header bg-light border-bottom d-flex justify-content-between align-items-center px-3 py-2.5">
                  <span className="fw-bold small text-slate-700 font-monospace">Session Sync Vault ({savedPreview.length})</span>
                  <button className="btn btn-sm btn-outline-danger px-2.5 py-1" style={{ fontSize: '0.78rem', borderRadius: '4px' }} onClick={clearSaved}>
                    Flush Vault
                  </button>
                </div>
                <div className="card-body p-0">
                  <div className="table-responsive" style={{ maxHeight: '240px' }}>
                    <table className="table table-sm table-hover align-middle mb-0" style={{ fontSize: '0.82rem' }}>
                      <thead className="table-light">
                        <tr>
                          <th>Serial Key</th>
                          <th>Status</th>
                          <th>Engineer</th>
                          <th>Assessment</th>
                          <th>Changes Allocation</th>
                          <th>Timestamp</th>
                        </tr>
                      </thead>
                      <tbody>
                        {savedPreview.map((record, index) => (
                          <tr key={index}>
                            <td><code className="text-dark fw-bold">{record.serial_no}</code></td>
                            <td><span className="badge bg-dark-subtle text-dark rounded-1">{record.status || 'OK'}</span></td>
                            <td>{record.first_testing_engineer || '—'}</td>
                            <td>{record.testing_field}</td>
                            <td>{record.component_change}</td>
                            <td className="text-muted font-monospace" style={{ fontSize: '0.75rem' }}>{record.savedAt}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default FirstTestingForm;