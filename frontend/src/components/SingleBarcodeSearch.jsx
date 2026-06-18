import React from 'react';

function SingleBarcodeSearch({
  singleBarcodeInput,
  setSingleBarcodeInput,
  singleBarcodeLoading,
  singleBarcodeResult,
  onSearch
}) {
  return (
    <div className="card mb-3">
      <div className="card-header">
        <strong>🔍 Search Single PCB Barcode</strong>
      </div>
      <div className="card-body">
        <div className="row g-3">
          <div className="col-md-8">
            <label className="form-label"><strong>Enter PCB Barcode</strong></label>
            <input
              type="text"
              className="form-control form-control-lg"
              placeholder="e.g., SN123456789"
              value={singleBarcodeInput || ''}
              onChange={(e) => setSingleBarcodeInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onSearch()}
            />
          </div>
          <div className="col-md-4">
            <label className="form-label">&nbsp;</label>
            <button
              className="btn btn-primary btn-lg w-100"
              onClick={onSearch}
              disabled={singleBarcodeLoading}
            >
              {singleBarcodeLoading ? '🔄 Searching...' : '🔎 Search'}
            </button>
          </div>
        </div>
        {singleBarcodeResult && (
          <div className={`mt-3 alert ${singleBarcodeResult.found ? 'alert-success' : 'alert-danger'}`}>
            {singleBarcodeResult.found ? (
              <div>
                <strong>✅ PCB Found!</strong>
                <div className="table-responsive mt-2">
                  <table className="table table-sm mb-0">
                    <tbody>
                      <tr><td><strong>PCB SR No:</strong></td><td>{singleBarcodeResult.data.pcb_sr_no}</td></tr>
                      <tr><td><strong>Dummy No:</strong></td><td>{singleBarcodeResult.data.dummy_no || '-'}</td></tr>
                      <tr><td><strong>Date:</strong></td><td>{singleBarcodeResult.data.date || '-'}</td></tr>
                      <tr><td><strong>Month:</strong></td><td>{singleBarcodeResult.data.month || '-'}</td></tr>
                      <tr><td><strong>Part Code:</strong></td><td>{singleBarcodeResult.data.part_code || '-'}</td></tr>
                      <tr><td><strong>Version:</strong></td><td>{singleBarcodeResult.data.version || '-'}</td></tr>
                      <tr><td><strong>Model:</strong></td><td>{singleBarcodeResult.data.model || '-'}</td></tr>
                      <tr><td><strong>Ticket No:</strong></td><td>{singleBarcodeResult.data.ticket_no || '-'}</td></tr>
                      <tr><td><strong>Wolin:</strong></td><td>{singleBarcodeResult.data.wolin || '-'}</td></tr>
                      <tr><td><strong>Barcode:</strong></td><td>{singleBarcodeResult.data.barcode || '-'}</td></tr>
                      <tr><td><strong>ASP:</strong></td><td>{singleBarcodeResult.data.asp || '-'}</td></tr>
                      <tr><td><strong>Customer Complaint:</strong></td><td>{singleBarcodeResult.data.customer_complaint || '-'}</td></tr>
                      <tr><td><strong>Symptom:</strong></td><td>{singleBarcodeResult.data.symptom || '-'}</td></tr>
                      <tr><td><strong>Defect Description:</strong></td><td>{singleBarcodeResult.data.defect || '-'}</td></tr>
                      <tr><td><strong>RF Observation:</strong></td><td>{singleBarcodeResult.data.rf_observation || '-'}</td></tr>
                      <tr><td><strong>Testing Field:</strong></td><td>{singleBarcodeResult.data.testing_field || '-'}</td></tr>
                      <tr><td><strong>DRV/MC Type:</strong></td><td>{singleBarcodeResult.data.drv_mc_type || '-'}</td></tr>
                      <tr><td><strong>Failure Reason:</strong></td><td>{singleBarcodeResult.data.failure_reason || '-'}</td></tr>
                      <tr><td><strong>Analysis:</strong></td><td>{singleBarcodeResult.data.analysis || '-'}</td></tr>
                      <tr><td><strong>Component Change:</strong></td><td>{singleBarcodeResult.data.component_change || '-'}</td></tr>
                      <tr><td><strong>Status:</strong></td><td>{singleBarcodeResult.data.status || '-'}</td></tr>
                      <tr><td><strong>ECN:</strong></td><td>{singleBarcodeResult.data.ecn || '-'}</td></tr>
                      <tr><td><strong>Firmware Code:</strong></td><td>{singleBarcodeResult.data.firmware_code || '-'}</td></tr>
                      <tr><td><strong>Repair Date:</strong></td><td>{singleBarcodeResult.data.repair_date || '-'}</td></tr>
                      <tr><td><strong>Remark:</strong></td><td>{singleBarcodeResult.data.remark || '-'}</td></tr>
                      <tr><td><strong>First Testing Engineer:</strong></td><td>{singleBarcodeResult.data.first_testing_eng || '-'}</td></tr>
                      <tr><td><strong>Debug Engineer:</strong></td><td>{singleBarcodeResult.data.debug_eng || '-'}</td></tr>
                      <tr><td><strong>Scrap Engineer:</strong></td><td>{singleBarcodeResult.data.scrap_eng || '-'}</td></tr>
                      <tr><td><strong>Final Testing Engineer:</strong></td><td>{singleBarcodeResult.data.final_testing_eng || '-'}</td></tr>
                      <tr><td><strong>Final Testing QC:</strong></td><td>{singleBarcodeResult.data.final_testing_qc || '-'}</td></tr>
                      <tr><td><strong>Packing Date:</strong></td><td>{singleBarcodeResult.data.packing_date || '-'}</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <strong>❌ PCB Not Found in Database</strong>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default SingleBarcodeSearch;
