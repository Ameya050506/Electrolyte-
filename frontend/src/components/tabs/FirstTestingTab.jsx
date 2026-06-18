import React, { useEffect, useMemo, useRef, useState } from 'react';
import FirstTestingForm from '../FirstTestingForm';
import { FIELD_LIST, resolveFirmwareCode } from '../../constants/formConstants';

const FIRST_ENTRY_FIELD_ORDER = [
  'testing_field',
  'drv_mc_type',
  'failure_reason',
  'analysis',
  'component_change',
  'status',
  'ecn',
  'firmware_code',
  'repair_date',
  'first_testing_engineer',
  'remark'
];

const FirstTestingTab = ({ pcbData, serialNumber, clientLotNo, isLoading, serialNumberInputRef }) => {
  const fieldRefs = useRef({});
  const messageTimerRef = useRef(null);
  const [firstEntryData, setFirstEntryData] = useState(() => ({
    testing_field: '',
    drv_mc_type: '',
    failure_reason: '',
    analysis: 'NFF',
    component_change: '-',
    status: '',
    ecn: '',
    firmware_code: '',
    repair_date: new Date().toISOString().split('T')[0],
    remark: '',
    first_testing_engineer: ''
  }));
  const [message, setMessage] = useState('');
  const [savedPreview, setSavedPreview] = useState([]);

  const applyEntryMutations = (next, name, value) => {
    // if (name === 'analysis') {
    //   next.component_change = value.split(' ')[0];
    // }
    if (name === 'drv_mc_type') {
      next.firmware_code = resolveFirmwareCode(pcbData['Part Code'], value);
    }
    return next;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFirstEntryData((prev) => applyEntryMutations({ ...prev, [name]: value }, name, value));
  };

  const handleSave = async () => {
    if (!serialNumber || !clientLotNo) {
      alert('Serial Number and Lot no. are required');
      return;
    }
    try {
      const response = await fetch((import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000') + `/api/consumption/${serialNumber}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serial_no: serialNumber, client_lot_no: clientLotNo, ...firstEntryData })
      });
      if (!response.ok) throw new Error('Save failed');
      setMessage('✅ Saved successfully');
      if (messageTimerRef.current) {
        clearTimeout(messageTimerRef.current);
      }
      messageTimerRef.current = setTimeout(() => {
        setMessage('');
        messageTimerRef.current = null;
      }, 3000);

      setSavedPreview((prev) => [
        { ...firstEntryData, serial_no: serialNumber, client_lot_no: clientLotNo, savedAt: new Date().toLocaleString() },
        ...prev
      ]);
      setFirstEntryData((prev) => ({ ...prev, analysis: 'NFF', component_change: '-' }));

      // Focus on serial number input after successful save
      if (serialNumberInputRef?.current) {
        serialNumberInputRef.current.focus();
        serialNumberInputRef.current.select();
      }
    } catch {
      setMessage('❌ Save failed');
      if (messageTimerRef.current) {
        clearTimeout(messageTimerRef.current);
      }
      messageTimerRef.current = setTimeout(() => {
        setMessage('');
        messageTimerRef.current = null;
      }, 3000);
    }
  };

  const handleKeyDown = (e, fieldName) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const idx = FIRST_ENTRY_FIELD_ORDER.indexOf(fieldName);
    if (fieldName === 'remark' || fieldName === 'packing_date') {
      handleSave();
      return;
    }
    if (idx !== -1 && idx < FIRST_ENTRY_FIELD_ORDER.length - 1) {
      const nextName = FIRST_ENTRY_FIELD_ORDER[idx + 1];
      fieldRefs.current[nextName]?.focus();
    }
  };

  useEffect(() => {
    if (firstEntryData.drv_mc_type) {
      setFirstEntryData((prev) => ({
        ...prev,
        firmware_code: resolveFirmwareCode(pcbData['Part Code'], prev.drv_mc_type)
      }));
    }
  }, [pcbData['Part Code']]);

  useEffect(() => {
    setFirstEntryData((prev) => ({
      ...prev,
      analysis: pcbData['Analysis'] || 'NFF',
      component_change: pcbData['Component Change'] || '-'
    }));
  }, [pcbData['Analysis'], pcbData['Component Change']]);

  useEffect(() => {
    return () => {
      if (messageTimerRef.current) {
        clearTimeout(messageTimerRef.current);
      }
    };
  }, []);

  const clearSaved = useMemo(() => () => setSavedPreview([]), []);

  return (
    <FirstTestingForm
      pcbData={pcbData}
      fieldList={FIELD_LIST}
      isLoading={isLoading}
      data={firstEntryData}
      onChange={handleChange}
      onSave={handleSave}
      message={message}
      savedPreview={savedPreview}
      clearSaved={clearSaved}
      fieldRefs={fieldRefs}
      fieldOrder={FIRST_ENTRY_FIELD_ORDER}
      handleKeyDown={handleKeyDown}
    />
  );
};

export default FirstTestingTab;
