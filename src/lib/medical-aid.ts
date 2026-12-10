export type BillingType = "private" | "medical_aid";
export type MedicalAidSchemeType = "open" | "restricted";

export interface MedicalAidScheme {
  id: string;
  tenantId: string | null;
  name: string;
  type?: MedicalAidSchemeType | null;
  administrator: string;
  isActive: boolean;
  plans: string[];
  /** Medilink Option code from the Scheme List. Absent for practice-created schemes and public lists. */
  medilinkCode?: string | null;
  /** False when Medilink cannot answer membership checks for this scheme. */
  patientQuery?: boolean | null;
  claimRoute?: string;
  comment?: string;
  createdAt?: string;
}

export interface Icd10Code {
  code: string;
  description: string;
  category: string;
}

export interface TariffCode {
  code: string;
  description: string;
  rate: number;
}

export const TARIFF_CODES: TariffCode[] = [
  { code: "0190", description: "Initial consultation (new patient)", rate: 650 },
  { code: "0191", description: "Follow-up consultation (established patient)", rate: 520 },
  { code: "0192", description: "Emergency consultation", rate: 850 },
  { code: "0193", description: "Consultation after hours", rate: 920 },
  { code: "0194", description: "Telephonic consultation", rate: 350 },
  { code: "0195", description: "Home visit", rate: 1100 },
  { code: "0196", description: "Consultation for a procedure only", rate: 430 },
  { code: "0198", description: "Prolonged consultation (add-on)", rate: 260 },
  { code: "2630", description: "Minor surgical procedure", rate: 780 },
  { code: "2680", description: "Wound treatment / dressing", rate: 280 },
  { code: "2688", description: "Suturing of wound (per cm)", rate: 220 },
  { code: "3504", description: "Injection (intramuscular/subcutaneous)", rate: 160 },
  { code: "3512", description: "Intravenous infusion setup", rate: 420 },
  { code: "5000", description: "ECG with interpretation", rate: 520 },
  { code: "5009", description: "Spirometry / peak flow", rate: 410 },
  { code: "6161", description: "Pregnancy confirmation", rate: 260 },
  { code: "8505", description: "Pap smear", rate: 390 },
  { code: "2110", description: "Removal of foreign body", rate: 580 },
];
