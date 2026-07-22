import React, { useEffect, useMemo, useRef, useState } from 'react';
import DebugForm from '../DebugForm';
import { FIELD_LIST, resolveFirmwareCode } from '../../constants/formConstants';

const DEBUG_ENTRY_FIELD_ORDER = [
  'testing_field',
  'drv_mc_type',
  'failure_reason',
  'analysis',
  'component_change',
  'status',
  'ecn',
  'firmware_code',
  'repair_date',
  'debug_engineer',
  'remark'
];

const DebugTab = ({ pcbData, serialNumber, clientLotNo, isLoading, serialNumberInputRef }) => {
  const fieldRefs = useRef({});
  const [data, setData] = useState({
    testing_field: '',
    drv_mc_type: '',
    failure_reason: '',
    analysis: '',
    component_change: '',
    status: '',
    ecn: '',
    firmware_code: '',
    repair_date: new Date().toISOString().split('T')[0],
    remark: '',
    debug_engineer: ''
  });
  const [message, setMessage] = useState('');
  const [savedPreview, setSavedPreview] = useState([]);

  const applyEntryMutations = (next, name, value) => {
    if (name === 'analysis') {
      const match = value.match(/[a-zA-Z]+\d+(?:\/[a-zA-Z]+\d+)*/);
      next.component_change = match ? match[0].toUpperCase() : '';
    }
    if (name === 'drv_mc_type') next.firmware_code = resolveFirmwareCode(pcbData['Part Code'], value);
    return next;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setData((prev) => applyEntryMutations({ ...prev, [name]: value }, name, value));
  };

  const handleSave = async () => {
    if (!serialNumber || !clientLotNo) {
      alert('Serial Number and Lot no. are required');
      return;
    }

    // Client-side PCB rule validation
    const componentChange = data.component_change || "";
    const locations = componentChange.split('/').map(l => l.trim().toUpperCase()).filter(Boolean);
    
    const fuses = locations.filter(l => /^F\d+$/i.test(l));
    if (fuses.length > 1) {
      alert("PCB constraint violated: Each PCB can have only 1 fuse. Multiple fuses (e.g., F1 and F2) are not allowed.");
      return;
    }

    const bd = locations.filter(l => /^BD\d+$/i.test(l));
    if (bd.length > 1) {
      alert("PCB constraint violated: Each PCB can have only 1 bridge diode. Multiple bridge diodes (e.g., BD1 and BD2) are not allowed.");
      return;
    }

    try {
      const auth = JSON.parse(localStorage.getItem('ae_auth') || '{}');
      const token = auth.token;
      const response = await fetch((import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000') + `/api/debug/${encodeURIComponent(serialNumber)}`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ serial_no: serialNumber, client_lot_no: clientLotNo, ...data })
      });
      const resData = await response.json();
      if (!response.ok) throw new Error(resData.error || resData.message || 'Save failed');
      setMessage('✅ Saved successfully & parts deducted');
      setTimeout(() => setMessage(''), 3000);
      setSavedPreview((prev) => [
        { ...data, serial_no: serialNumber, client_lot_no: clientLotNo, savedAt: new Date().toLocaleString() },
        ...prev
      ]);
      setData((prev) => ({ ...prev, analysis: '', component_change: '' }));

      // Focus on serial number input after successful save
      if (serialNumberInputRef?.current) {
        serialNumberInputRef.current.focus();
        serialNumberInputRef.current.select();
      }
    } catch (err) {
      setMessage(`❌ ${err.message || 'Save failed'}`);
      setTimeout(() => setMessage(''), 5000);
    }
  };

  const handleKeyDown = (e, fieldName) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const idx = DEBUG_ENTRY_FIELD_ORDER.indexOf(fieldName);
    if (fieldName === 'remark') {
      handleSave();
      return;
    }
    if (idx !== -1 && idx < DEBUG_ENTRY_FIELD_ORDER.length - 1) {
      const nextName = DEBUG_ENTRY_FIELD_ORDER[idx + 1];
      fieldRefs.current[nextName]?.focus();
    }
  };

  useEffect(() => {
    if (data.drv_mc_type) {
      setData((prev) => ({
        ...prev,
        firmware_code: resolveFirmwareCode(pcbData['Part Code'], prev.drv_mc_type)
      }));
    }
  }, [pcbData['Part Code']]);

  useEffect(() => {
    setData((prev) => ({
      ...prev,
      analysis: pcbData['Analysis'],
      component_change: pcbData['Component Change']
    }));
  }, [pcbData['Analysis'], pcbData['Component Change']]);

  const clearSaved = useMemo(() => () => setSavedPreview([]), []);


  return (
    <DebugForm
      pcbData={pcbData}
      fieldList={FIELD_LIST}
      isLoading={isLoading}
      data={data}
      onChange={handleChange}
      onSave={handleSave}
      message={message}
      savedPreview={savedPreview}
      clearSaved={clearSaved}
      fieldRefs={fieldRefs}
      fieldOrder={DEBUG_ENTRY_FIELD_ORDER}
      handleKeyDown={handleKeyDown}
    />
  );
};

export default DebugTab;
