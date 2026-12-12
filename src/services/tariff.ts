import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import API from "@/utils/api";
import { useCurrentTenant } from "@/hooks/use-current-tenant";

/** A tariff code from the platform list, for one BHF discipline. */
export type TariffEntry = {
  id: string | null;
  /** BHF discipline such as "014"; "" means every discipline. */
  discipline: string;
  disciplineName: string;
  code: string;
  description: string;
  /** Fallback rate in rand when a practice has not set its own. */
  defaultRate: number | null;
  isActive: boolean;
  note: string;
  source: "starter" | "admin" | "import" | null;
  updatedAt?: string | null;
};

/** A tariff code as a practice bills it. */
export type PracticeTariff = TariffEntry & {
  practiceRate: number | null;
  /** The rate to charge: the practice's own, else the default, else none. */
  rate: number | null;
};

export type Discipline = {
  code: string;
  description: string;
  specialty: string | null;
  specialtyLabel: string | null;
};

export const tariffService = {
  async search(params: { q?: string; limit?: number }, signal?: AbortSignal) {
    const { data } = await API.get<{ items: PracticeTariff[] }>(
      "/tariff-codes",
      { params, signal, suppressErrorToast: true },
    );
    return data.items;
  },
  /** Which of these codes the practice's discipline has, with the rate to charge. */
  async lookup(codes: string[]) {
    const { data } = await API.post<{ items: PracticeTariff[] }>(
      "/tariff-codes/lookup",
      { codes },
      { suppressErrorToast: true },
    );
    return data.items;
  },
  async rates() {
    const { data } = await API.get<{ items: PracticeTariff[] }>(
      "/tariff-codes/rates",
    );
    return data.items;
  },
  async setRate(code: string, rate: number) {
    const { data } = await API.put<PracticeTariff>(
      `/tariff-codes/${encodeURIComponent(code)}/rate`,
      { rate },
    );
    return data;
  },
  async clearRate(code: string) {
    await API.delete(`/tariff-codes/${encodeURIComponent(code)}/rate`);
  },
};

export type TariffInput = {
  discipline: string;
  code: string;
  description: string;
  defaultRate: number | null;
  isActive: boolean;
  note: string;
};

export type TariffStatus = "" | "active" | "inactive" | "no_rate" | "starter";

export type TariffSummary = {
  total: number;
  active: number;
  noRate: number;
  starter: number;
  disciplines: Array<{ discipline: string; name: string; count: number }>;
};

type ImportedEntry = {
  discipline: string;
  code: string;
  description: string;
  defaultRate: number | null;
  isActive: boolean;
  note?: string;
};

export type TariffImportPreview = {
  token: string;
  fileName: string;
  expiresAt: string;
  /** The disciplines the file has rates for, read from its column labels. */
  disciplines: Array<{ discipline: string; name: string; count: number }>;
  /** Rate columns whose label names no discipline; their rates were not read. */
  skippedColumns: Array<{ column: string; label: string }>;
  errors: Array<{ row: number; code: string; problems: string[] }>;
  counts: {
    new: number;
    changed: number;
    unchanged: number;
    missing: number;
    errors: number;
  };
  new: ImportedEntry[];
  changed: Array<{
    discipline: string;
    code: string;
    fields: string[];
    before: TariffEntry;
    after: ImportedEntry;
  }>;
};

const adminBase = "/admin/tariff-codes";

/** Super-admin management of the platform tariff list. */
export const tariffAdmin = {
  async page(params: {
    q?: string;
    /** undefined: every discipline; "": entries for all disciplines. */
    discipline?: string;
    status?: TariffStatus;
    page: number;
    pageSize: number;
  }) {
    const { data } = await API.get<{
      total: number;
      page: number;
      pageSize: number;
      items: TariffEntry[];
    }>(adminBase, { params });
    return data;
  },
  async summary() {
    const { data } = await API.get<TariffSummary>(`${adminBase}/summary`);
    return data;
  },
  async create(input: TariffInput) {
    const { data } = await API.post<TariffEntry>(adminBase, input);
    return data;
  },
  async update(
    id: string,
    input: Partial<Omit<TariffInput, "code" | "discipline">>,
  ) {
    const { data } = await API.patch<TariffEntry>(`${adminBase}/${id}`, input);
    return data;
  },
  async remove(id: string) {
    await API.delete(`${adminBase}/${id}`);
  },
  async usage(id: string) {
    const { data } = await API.get<{ invoices: number }>(
      `${adminBase}/${id}/usage`,
    );
    return data.invoices;
  },
  /** discipline: for files that do not say which discipline their rates are for. */
  async preview(file: File, discipline = "") {
    const body = new FormData();
    body.append("file", file);
    body.append("discipline", discipline);
    const { data } = await API.post<TariffImportPreview>(
      `${adminBase}/import/preview`,
      body,
    );
    return data;
  },
  async apply(token: string, deactivateMissing: boolean) {
    const { data } = await API.post<{
      added: number;
      updated: number;
      deactivated: number;
      disciplines: string[];
    }>(`${adminBase}/import/apply`, { token, deactivateMissing });
    return data;
  },
  async exportCsv(discipline?: string) {
    const response = await API.get(`${adminBase}/export`, {
      params: discipline === undefined ? {} : { discipline },
      responseType: "blob",
    });
    return response.data as Blob;
  },
};

/** A BHF discipline as the admin Disciplines page shows it. */
export type DisciplineUsage = {
  code: string;
  description: string;
  /** False for disciplines that tariff files or practices name but Medilink's list lacks. */
  inBhfList: boolean;
  specialty: string | null;
  specialtyLabel: string | null;
  tariffCodes: number;
  activeTariffCodes: number;
  tariffCodesWithoutRate: number;
  practices: number;
};

export type DisciplineOverview = {
  defaultDiscipline: string;
  practicesWithoutDiscipline: number;
  tariffCodesForAll: number;
  items: DisciplineUsage[];
};

export type DisciplinePractice = {
  id: string;
  name: string;
  slug: string;
  bhf: string;
  /** True when the practice has no discipline set and is treated as the default. */
  byDefault: boolean;
};

/** Super-admin view of the BHF disciplines. Read only. */
export const disciplineAdmin = {
  async list() {
    const { data } = await API.get<DisciplineOverview>("/admin/disciplines");
    return data;
  },
  async practices(code: string) {
    const { data } = await API.get<{ items: DisciplinePractice[]; more: boolean }>(
      `/admin/disciplines/${encodeURIComponent(code)}/practices`,
    );
    return data;
  },
};

/** Tariff codes matching what the user typed, fetched 200 ms after they stop typing. */
export function useTariffSearch(query: string, limit = 20) {
  const [debounced, setDebounced] = useState(query.trim());
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);
  const result = useQuery({
    queryKey: ["tariff-search", debounced, limit],
    queryFn: ({ signal }) =>
      tariffService.search({ q: debounced, limit }, signal),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  return {
    items: result.data ?? [],
    isLoading: result.isFetching || debounced !== query.trim(),
    isError: result.isError,
  };
}

/** The BHF discipline list (from Medilink's specification). */
export function useDisciplines() {
  return useQuery({
    queryKey: ["bhf-disciplines"],
    queryFn: async () => (await API.get<Discipline[]>("/disciplines")).data,
    staleTime: Infinity,
  });
}

/** The signed-in practice's BHF discipline, if it has set one. */
export function usePracticeDiscipline(): Discipline | undefined {
  const tenant = useCurrentTenant();
  const disciplines = useDisciplines();
  const code = tenant?.bhfDiscipline;
  if (!code) return undefined;
  return disciplines.data?.find((d) => d.code === code);
}

/** The ICD-10 specialty that matches the signed-in practice's BHF discipline, if any. */
export function usePracticeSpecialty(): string | undefined {
  return usePracticeDiscipline()?.specialty ?? undefined;
}
