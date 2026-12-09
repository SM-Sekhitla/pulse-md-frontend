import API from "@/utils/api";

export type CatalogueScheme = {
  id: string;
  name: string;
  medilinkCode: string | null;
  administrator: string;
  patientQuery: boolean | null;
  claimRoute: string;
  comment: string;
  isActive: boolean;
  source: string | null;
};

export type CatalogueInput = {
  name: string;
  medilinkCode: string;
  administrator: string;
  patientQuery: boolean;
  claimRoute: string;
  comment: string;
  isActive: boolean;
};

export type ImportEntry = {
  name: string;
  medilinkCode: string;
  administrator: string;
  patientQuery: boolean;
  claimRoute: string;
  comment: string;
};

export type ImportPreview = {
  token: string;
  fileName: string;
  expiresAt: string;
  counts: {
    new: number;
    changed: number;
    unchanged: number;
    missing: number;
    errors: number;
  };
  errors: Array<{ row: number; name: string; problems: string[] }>;
  new: ImportEntry[];
  changed: Array<{
    id: string;
    name: string;
    fields: string[];
    before: Record<string, unknown>;
    after: Record<string, unknown>;
  }>;
  missing: Array<{
    id: string;
    name: string;
    medilinkCode: string | null;
    isActive: boolean;
  }>;
};

export type ImportResult = {
  added: number;
  updated: number;
  deactivated: number;
  skipped: number;
  unchanged: number;
  missingKept: number;
};

export type SchemeUsage = {
  patients: number;
  invoices: number;
  claims: number;
  practiceRouting: number;
};

const base = "/admin/medical-aid-schemes";

export const medicalAidAdmin = {
  list: async () => (await API.get<CatalogueScheme[]>(base)).data,
  create: async (values: CatalogueInput) =>
    (await API.post<CatalogueScheme>(base, values)).data,
  update: async (id: string, values: Partial<CatalogueInput>) =>
    (await API.patch<CatalogueScheme>(`${base}/${id}`, values)).data,
  remove: async (id: string) => {
    await API.delete(`${base}/${id}`, { suppressErrorToast: true });
  },
  usage: async (id: string) =>
    (await API.get<SchemeUsage>(`${base}/${id}/usage`)).data,
  preview: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return (
      await API.post<ImportPreview>(`${base}/import/preview`, form, {
        suppressErrorToast: true,
      })
    ).data;
  },
  apply: async (token: string, deactivateMissing: boolean) =>
    (
      await API.post<ImportResult>(`${base}/import/apply`, {
        token,
        deactivateMissing,
      })
    ).data,
  exportCsv: async () => {
    const response = await API.get(`${base}/export`, { responseType: "blob" });
    return response.data as Blob;
  },
};
