import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import API from "@/utils/api";

/** One code from the South African ICD-10 Master Industry Table (MIT). */
export type Icd10Entry = {
  code: string;
  description: string;
  /** Block range, for example "J00-J06". */
  group: string;
  groupDescription: string;
  /** Roman numeral, for example "X". */
  chapter: string;
  /** Schemes accept it as the main (first) diagnosis. */
  primary: boolean;
  asterisk: boolean;
  dagger: boolean;
  /** Admin list only: the code records the late effects of an earlier condition. */
  sequelae?: boolean;
  gender: "M" | "F" | null;
  ageRange: string | null;
  specialties: string[];
};

export type Icd10Specialty = { key: string; label: string };

export const icd10Service = {
  async search(
    params: { q?: string; specialty?: string; only?: boolean; limit?: number },
    signal?: AbortSignal,
  ) {
    const { data } = await API.get<{ edition: string; items: Icd10Entry[] }>(
      "/icd10",
      { params, signal, suppressErrorToast: true },
    );
    return data.items;
  },
  /** The valid entries among these codes; codes schemes would reject are left out. */
  async lookup(codes: string[]) {
    const { data } = await API.post<{ items: Icd10Entry[] }>(
      "/icd10/lookup",
      { codes },
      { suppressErrorToast: true },
    );
    return data.items;
  },
  async specialties() {
    const { data } = await API.get<Icd10Specialty[]>("/icd10/specialties");
    return data;
  },
};

export type Icd10Kind =
  | "primary"
  | "secondary"
  | "asterisk"
  | "dagger"
  | "sequelae"
  | "gender"
  | "age";

export type Icd10Summary = {
  source: string;
  edition: string;
  file: string;
  total: number;
  kinds: Record<Icd10Kind, number>;
  chapters: Array<{ chapter: string; description: string; count: number }>;
  groups: Array<{
    group: string;
    description: string;
    chapter: string;
    count: number;
  }>;
  specialties: Array<{ key: string; label: string; count: number }>;
};

export type Icd10Filters = {
  q?: string;
  chapter?: string;
  group?: string;
  specialty?: string;
  kind?: string;
};

/** Super-admin view of the whole code list. */
export const icd10Admin = {
  async summary() {
    const { data } = await API.get<Icd10Summary>("/admin/icd10/summary");
    return data;
  },
  async browse(filters: Icd10Filters & { page: number; pageSize: number }) {
    const { data } = await API.get<{
      total: number;
      page: number;
      pageSize: number;
      items: Icd10Entry[];
    }>("/admin/icd10", { params: filters });
    return data;
  },
  async exportCsv(filters: Icd10Filters) {
    const response = await API.get("/admin/icd10/export", {
      params: filters,
      responseType: "blob",
    });
    return response.data as Blob;
  },
};

/** Codes matching what the user typed, fetched 200 ms after they stop typing. */
export function useIcd10Search(
  query: string,
  /** only: leave out codes outside the specialty. */
  options: { specialty?: string; only?: boolean; limit?: number } = {},
) {
  const [debounced, setDebounced] = useState(query.trim());
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);
  const { specialty, limit = 20 } = options;
  const only = Boolean(specialty && options.only);
  const result = useQuery({
    queryKey: ["icd10", debounced, specialty ?? "", only, limit],
    queryFn: ({ signal }) =>
      icd10Service.search(
        { q: debounced, specialty, limit, ...(only ? { only } : {}) },
        signal,
      ),
    enabled: debounced.length > 0,
    staleTime: Infinity, // the code list only changes with a backend release
    placeholderData: keepPreviousData,
  });
  const typed = query.trim();
  return {
    items: typed && debounced ? (result.data ?? []) : [],
    isLoading: typed.length > 0 && (result.isFetching || debounced !== typed),
    isError: result.isError,
  };
}
