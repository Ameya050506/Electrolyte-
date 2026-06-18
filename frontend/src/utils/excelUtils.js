export const convertExcelDate = (excelSerialDate) => {
  if (excelSerialDate == null || excelSerialDate === '') return excelSerialDate;
  if (typeof excelSerialDate !== 'number') return excelSerialDate;

  const excelEpoch = new Date(1899, 11, 30);
  const millisecondsPerDay = 24 * 60 * 60 * 1000;
  const actualDate = new Date(excelEpoch.getTime() + excelSerialDate * millisecondsPerDay);
  const day = String(actualDate.getDate()).padStart(2, '0');
  const monthShort = actualDate.toLocaleDateString('en-US', { month: 'short' });
  const year = String(actualDate.getFullYear()).slice(-2);
  return `${day}-${monthShort}-${year}`;
};
