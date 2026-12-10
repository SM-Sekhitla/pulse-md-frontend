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

