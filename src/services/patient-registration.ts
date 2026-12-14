import API from "@/utils/api";

export interface RegistrationLink {
  enabled: boolean;
  token: string | null;
}

export interface RegistrationForm {
  practiceName: string;
  logoDataUrl?: string | null;
  schemes: { id: string; name: string; plans?: string[] }[];
}

export interface SelfRegistration {
  title: string;
  firstName: string;
  lastName: string;
  dob: string;
  gender: "M" | "F";
  idNumber: string;
  phone: string;
  email: string;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  billingType: "private" | "medical_aid";
  medicalAidSchemeId?: string;
  medicalAidPlan: string;
  medicalAidNumber: string;
  dependantCode: string;
  isMainMember: boolean;
  mainMemberName: string;
  relationshipToMain: "self" | "spouse" | "child" | "parent" | "other";
  consent: boolean;
}

export const registrationLinkUrl = (token: string) => `${window.location.origin}/register-patient/${token}`;

export const patientRegistration = {
  getLink: async () => (await API.get<RegistrationLink>("/patients/registration-link")).data,
  setEnabled: async (enabled: boolean) =>
    (await API.put<RegistrationLink>("/patients/registration-link", { enabled })).data,
  resetLink: async () => (await API.post<RegistrationLink>("/patients/registration-link/reset")).data,

  getForm: async (token: string) =>
    (
      await API.get<RegistrationForm>(`/public/patient-registration/${encodeURIComponent(token)}`, {
        suppressErrorToast: true,
      })
    ).data,
  submit: async (token: string, payload: SelfRegistration) => {
    await API.post(`/public/patient-registration/${encodeURIComponent(token)}`, payload, {
      suppressErrorToast: true,
    });
  },
};
