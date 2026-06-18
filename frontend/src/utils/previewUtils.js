import * as XLSX from 'xlsx';
import { convertExcelDate } from './excelUtils';

// Build a lightweight preview (first N rows) from an Excel file
export const buildPreviewFromFile = async (file, options = {}) => {
  if (!file) throw new Error('File is required');

  const {
    rows = 5,
    sheetOrder = [0, 1], // try first sheet, then second
  } = options;

  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });

  const pickSheet = () => {
    for (const pref of sheetOrder) {
      if (typeof pref === 'number' && workbook.SheetNames[pref]) {
        return workbook.SheetNames[pref];
      }
      if (typeof pref === 'string') {
        const idx = workbook.SheetNames.indexOf(pref);
        if (idx !== -1) return workbook.SheetNames[idx];
      }
    }
    return workbook.SheetNames[0];
  };

  const sheetName = pickSheet();
  const worksheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
  const sliced = data.slice(0, rows);

  const convertedRows = sliced.map((row) => {
    const next = { ...row };
    Object.keys(next).forEach((key) => {
      if (key.toLowerCase().includes('date')) {
        next[key] = convertExcelDate(next[key]);
      }
      if (key.toLowerCase().includes('month')) {
        next[key] = convertExcelDate(next[key]);
      }
      if (key.toLowerCase().includes('sent to electrolyte')) {
        next[key] = convertExcelDate(next[key]);
      }
    });
    return next;
  });

  const columns = convertedRows.length > 0 ? Object.keys(convertedRows[0]) : [];

  return {
    fileName: file.name,
    columns,
    rows: convertedRows,
  };
};
