import React from 'react';

function FinalTestingForm({
  data,
  onChange,
  onSave,
  fieldRefs,
  fieldOrder,
  handleKeyDown,
  message
}) {
  return (
    <div className="col-12 mt-2">
      <div className="card border-slate-200 bg-light-subtle shadow-none">
        <div className="card-header bg-transparent border-bottom-0 pb-0">
          <p className="eyebrow text-slate-500 mb-0">Phase Form View</p>
          <h6 className="fw-bold text-slate-900 m-0">Final Testing Assessment Matrix</h6>
        </div>
        <div className="card-body">
          <div className="row g-3">
            <div className="col-md-4">
              <label className="form-label mb-1">Final Testing Engineer</label>
              <input
                type="text"
                name="final_testing_engineer"
                className="form-control"
                placeholder="Enter signoff ID"
                value={data.final_testing_engineer}
                onChange={(e) => onChange('final_testing_engineer', e.target.value)}
                ref={(el) => { fieldRefs.current['final_testing_engineer'] = el; }}
                onKeyDown={(e) => handleKeyDown(e, 'final_testing_engineer')}
              />
            </div>

            <div className="col-md-4">
              <label className="form-label mb-1">Final Testing QC Sign</label>
              <input
                type="text"
                name="final_testing_qc"
                className="form-control"
                placeholder="Enter Inspector verification sign"
                value={data.final_testing_qc}
                onChange={(e) => onChange('final_testing_qc', e.target.value)}
                ref={(el) => { fieldRefs.current['final_testing_qc'] = el; }}
                onKeyDown={(e) => handleKeyDown(e, 'final_testing_qc')}
              />
            </div>

            <div className="col-md-4">
              <label className="form-label mb-1">Packing & Delivery Date</label>
              <input
                type="date"
                name="packing_date"
                className="form-control"
                value={data.packing_date}
                onChange={(e) => onChange('packing_date', e.target.value)}
                ref={(el) => { fieldRefs.current['packing_date'] = el; }}
                onKeyDown={(e) => handleKeyDown(e, 'packing_date')}
              />
            </div>

            <div className="col-12 d-flex align-items-center gap-3 mt-3.5">
              <button className="btn btn-dark bg-slate-900 border-0 px-4 fw-bold" onClick={onSave}>
                Save System Metrics
              </button>
              {message && (
                <span className="text-success small fw-semibold font-monospace">{message}</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default FinalTestingForm;