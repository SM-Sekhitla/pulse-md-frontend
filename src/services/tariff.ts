import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import API from "@/utils/api";
import { useCurrentTenant } from "@/hooks/use-current-tenant";

/** A tariff code from the platform list. */
export type TariffEntry = {
  code: string;
  description: string;
  /** Fallback rate in rand when a practice has not set its own. */
  defaultRate: number | null;
  /** BHF discipline codes the code is meant for; empty means any. */
  disciplines: string[];
  isActive: boolean;
  note: string | null;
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
  code: string;
  description: string;
  defaultRate: number | null;
  disciplines: string[];
  isActive: boolean;
  note: string;
};

export type TariffImportPreview = {
  token: string;
  fileName: string;
  expiresAt: string;
  errors: Array<{ row: number; code: string; problems: string[] }>;
  counts: {
    new: number;
    changed: number;
    unchanged: number;
    missing: number;
    errors: number;
  };
  new: Array<Omit<TariffInput, "note"> & { note?: string }>;
  changed: Array<{
    code: string;
    fields: string[];
    before: TariffEntry;
    after: TariffInput;
  }>;
};

const adminBase = "/admin/tariff-codes";

/** Super-admin management of the platform tariff list. */
export const tariffAdmin = {
  async list() {
    const { data } = await API.get<TariffEntry[]>(adminBase);
    return data;
  },
  async create(input: TariffInput) {
    const { data } = await API.post<TariffEntry>(adminBase, input);
    return data;
  },
  async update(code: string, input: Partial<Omit<TariffInput, "code">>) {
    const { data } = await API.patch<TariffEntry>(
      `${adminBase}/${encodeURIComponent(code)}`,
      input,
    );
    return data;
  },
  async remove(code: string) {
    await API.delete(`${adminBase}/${encodeURIComponent(code)}`);
  },
  async usage(code: string) {
    const { data } = await API.get<{ invoices: number }>(
      `${adminBase}/${encodeURIComponent(code)}/usage`,
    );
    return data.invoices;
  },
  async preview(file: File) {
    const body = new FormData();
    body.append("file", file);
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
    }>(`${adminBase}/import/apply`, { token, deactivateMissing });
    return data;
  },
  async exportCsv() {
    const response = await API.get(`${adminBase}/export`, {
      responseType: "blob",
    });
    return response.data as Blob;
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

/** The ICD-10 specialty that matches the signed-in practice's BHF discipline, if any. */
export function usePracticeSpecialty(): string | undefined {
  const tenant = useCurrentTenant();
  const disciplines = useDisciplines();
  const code = tenant?.bhfDiscipline;
  if (!code) return undefined;
  return disciplines.data?.find((d) => d.code === code)?.specialty ?? undefined;
}
