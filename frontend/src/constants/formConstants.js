export const FIELD_LIST = [
  // { key: "Repair Date", label: "Repair Date" },
  // { key : "date" , label : "Date" },
  // { key : "month" , label : "Month" },
  { key: "Part Code", label: "Part Code" },
  { key: "Version", label: "Version" },
  { key: "Model Type", label: "Model Type" },
  // { key: "Ticket No   ", label: "Ticket No" },
  // { key : "wolin" , label : "Wolin" },
  // { key : "Barcode" , label : "Barcode" },
  // { key : "asp" , label : "ASP" },
  // { key: "Customer Complaint", label: "Customer Complaint" },
  // { key: "Symptom", label: "Symptom" },
  // { key: "Defect Description", label: "Defect Description" },
  // { key: "RF Observation", label: "RF Observation" },
];

export const FIRMWARE_RULES = {
  "STM8s_DRV10983": {},
  "STM8s_DRV10987S/DRV10983Q1": {},
  "Nuvoton_DRV10983": {}
};

export function resolveFirmwareCode(partCode, drvMcType) {
  const normalize = (s) => String(s || '').trim();
  const d = normalize(drvMcType);
  const p = normalize(partCode);
  if (!d || !p) return '';
  const rules = FIRMWARE_RULES[d];
  if (rules && rules[p]) return rules[p];
  if (d == "STM8s_DRV10983" && p == "SA0019") return "Ceiling Fan GV2.5.1 Remote Consolidated 1200 35W RevA_F_17_8_22.s19";
  else if (d == "STM8s_DRV10987S/DRV10983Q1" && p == "SA0019") return "AT_C_GV2_5_DRV10983Q1_Rc_D_1200SKU_B35W_22_F_10_Rev5";
  else if (d == "STM8s_DRV10983" && p == "SA0021") return "AT_C_GV2_5_SR_1200_D_28W_22A29_Rev4.s19";
  else if (d == "Nuvoton_DRV10983" && p == "SA0019") return "AT_C_GV2_5_2_Nuvoton_Efficio_Rc_consolidated_B35W_1200_22_F_06_Rev4_3";
  else if (d == "STM8s_DRV10983" && p == "SA0011") return "AT_C_GV3_Rc_SKU1200_A35_22J22-Rev 12.2";
  else if (d == "STM8s_DRV10987S/DRV10983Q1" && p == "SA0011") return "AT_C_GV3_Renesa_Consolidated_DRV10983Q1_1200SKU_Rc_22_F_08_Rev3_0";
  else if (d == "STM8s_DRV10983" && p == "SA0039") return "AT_C_GV4_Studio_Plus_Rc_1200SKU_B35W_22F20_Rev10_0.s19";
  else if (d == "STM8s_DRV10983" && p == "SA0087") return "AT_C_GV4_ozeo_Rc_B35W_1200SKU_22F24_Rev7_S19 ";
  else if (d == "STM8s_DRV10983" && p == "SA0038") return "AT_CF_GV4_STM8S003F3_LV_SR_1200_35W_06_12_22_Rev5.s19";

  return 'Firmware Not Available';
}
