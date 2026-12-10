import { SearchSelect } from "@/components/ui/search-select";
import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download, Search, X } from "lucide-react";
import { toast } from "sonner";
import { createFileRoute } from "@/lib/router-compat";
import { AdminShell } from "@/components/admin-shell";
import { AdminPagination } from "@/components/admin-pagination";
import { ActionButton } from "@/components/action-feedback";
import { getApiErrorMessage } from "@/utils/api";
import {
  icd10Admin,
  type Icd10Entry,
  type Icd10Filters,
  type Icd10Kind,
  type Icd10Summary,
} from "@/services/icd10";

export const Route = createFileRoute("/admin/icd10")({
  component: Icd10AdminPage,
});

const PAGE_SIZE = 50;

const KIND_LABELS: Record<Icd10Kind, string> = {
  primary: "Valid as main diagnosis",
  secondary: "Secondary only",
  asterisk: "Asterisk (manifestation)",
  dagger: "Dagger (underlying cause)",
  sequelae: "Sequelae (late effects)",
  gender: "Gender-specific",
  age: "Age-restricted",
};

const selectClass =
  "h-9 rounded-md border border-border bg-white px-3 text-[13px]";

function Icd10AdminPage() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [chapter, setChapter] = useState("");
  const [group, setGroup] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Icd10Entry | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const summary = useQuery({
    queryKey: ["admin-icd10-summary"],
    queryFn: icd10Admin.summary,
    staleTime: Infinity,
  });
  const filters: Icd10Filters = { q: search, chapter, group, specialty, kind };
  const list = useQuery({
    queryKey: ["admin-icd10", filters, page],
    queryFn: () => icd10Admin.browse({ ...filters, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });

  const info = summary.data;
  const chapterText = useMemo(
    () => new Map(info?.chapters.map((c) => [c.chapter, c.description]) ?? []),
    [info],
  );
  const specialtyText = useMemo(
    () => new Map(info?.specialties.map((s) => [s.key, s.label]) ?? []),
    [info],
  );
  const groups = (info?.groups ?? []).filter(
    (g) => !chapter || g.chapter === chapter,
  );
  const filtered = Boolean(search || chapter || group || specialty || kind);
  const change = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  const clear = () => {
    setQuery("");
    setSearch("");
    setChapter("");
    setGroup("");
    setSpecialty("");
    setKind("");
    setPage(1);
  };

  const exportList = async () => {
    try {
      const blob = await icd10Admin.exportCsv(filters);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `icd10-mit-${info?.edition || "list"}${filtered ? "-filtered" : ""}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };

  const rows = list.data?.items ?? [];
  return (
    <AdminShell title="ICD-10 codes">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-[12.5px] text-muted-foreground">
          The diagnosis codes every practice picks from, and that claims are
          checked against. Only codes schemes accept for clinical use are
          listed.
          {info && (
            <>
              {" "}
              Source: {info.source}, edition {info.edition}
              {info.file ? ` (${info.file})` : ""}. The list is read only: it
              changes when a new edition is built into the backend.
            </>
          )}
        </p>
        <ActionButton
          type="button"
          className="gp-button border"
          onClick={exportList}
        >
          <Download className="h-4 w-4" /> Export{filtered ? " filtered" : ""}
        </ActionButton>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Codes" value={info?.total} />
        <Stat label="Valid as main diagnosis" value={info?.kinds.primary} />
        <Stat label="Secondary only" value={info?.kinds.secondary} />
        <Stat
          label="Gender or age restricted"
          value={info ? info.kinds.gender + info.kinds.age : undefined}
        />
      </div>
      {summary.isError && (
        <p className="mt-2 text-[12.5px] text-red-700">
          The code list summary could not be loaded. Reload the page.
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by code or description, e.g. J06 or back pain"
            aria-label="Search ICD-10 codes"
            className="h-9 w-full rounded-md border border-border bg-white pl-9 pr-3 text-[13px] outline-none focus:border-blue"
          />
        </div>
        <SearchSelect
          value={chapter}
          onChange={(e) => {
            change(setChapter)(e.target.value);
            setGroup("");
          }}
          aria-label="Filter by chapter"
          className={`${selectClass} w-56`}
        >
          <option value="">All chapters</option>
          {info?.chapters.map((c) => (
            <option key={c.chapter} value={c.chapter}>
              {c.chapter}: {c.description} ({c.count})
            </option>
          ))}
        </SearchSelect>
        <SearchSelect
          value={group}
          onChange={(e) => change(setGroup)(e.target.value)}
          aria-label="Filter by group"
          className={`${selectClass} w-56`}
        >
          <option value="">All groups</option>
          {groups.map((g) => (
            <option key={g.group} value={g.group}>
              {g.group}: {g.description} ({g.count})
            </option>
          ))}
        </SearchSelect>
        <SearchSelect
          value={specialty}
          onChange={(e) => change(setSpecialty)(e.target.value)}
          aria-label="Filter by specialty"
          className={`${selectClass} w-48`}
        >
          <option value="">All specialties</option>
          {info?.specialties.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label} ({s.count})
            </option>
          ))}
        </SearchSelect>
        <SearchSelect
          value={kind}
          onChange={(e) => change(setKind)(e.target.value)}
          aria-label="Filter by code type"
          className={`${selectClass} w-52`}
        >
          <option value="">All code types</option>
          {(Object.keys(KIND_LABELS) as Icd10Kind[]).map((key) => (
            <option key={key} value={key}>
              {KIND_LABELS[key]}
              {info ? ` (${info.kinds[key]})` : ""}
            </option>
          ))}
        </SearchSelect>
        {filtered && (
          <button
            type="button"
            className="gp-button border"
            onClick={clear}
          >
            <X className="h-4 w-4" /> Clear
          </button>
        )}
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-border">
        <table className="min-w-full text-[13px]">
          <thead className="bg-surface text-left">
            <tr>
              {["Code", "Description", "Group", "Main diagnosis", "Restrictions", "Specialties"].map((h) => (
                <th key={h} className="px-4 py-2.5 label-caps font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={list.isPlaceholderData ? "opacity-60" : ""}>
            {list.isPending && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-muted-foreground">
                  Loading codes...
                </td>
              </tr>
            )}
            {list.isError && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-red-700">
                  The codes could not be loaded. Reload the page.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr
                key={row.code}
                className="cursor-pointer border-t border-border hover:bg-surface"
                onClick={() => setOpen(row)}
              >
                <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold">
                  <button
                    type="button"
                    className="hover:underline"
                    aria-label={`Show details for ${row.code}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpen(row);
                    }}
                  >
                    {row.code}
                  </button>
                </td>
                <td className="px-4 py-2.5">{row.description}</td>
                <td className="whitespace-nowrap px-4 py-2.5" title={row.groupDescription}>
                  {row.group}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5">
                  {row.primary ? "Yes" : "Secondary only"}
                </td>
                <td className="px-4 py-2.5">{restrictions(row) || "None"}</td>
                <td className="px-4 py-2.5 text-muted-foreground">
                  {row.specialties.map((key) => specialtyText.get(key) ?? key).join(", ") || "General"}
                </td>
              </tr>
            ))}
            {list.isSuccess && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-muted-foreground">
                  No codes match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <AdminPagination
        page={page}
        pageSize={PAGE_SIZE}
        totalItems={list.data?.total ?? 0}
        onPageChange={setPage}
        className="mt-3"
      />

      {open && (
        <CodeDialog
          entry={open}
          summary={info}
          chapterText={chapterText}
          specialtyText={specialtyText}
          onOpen={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </AdminShell>
  );
}

function restrictions(entry: Icd10Entry): string {
  const parts = [];
  if (entry.gender) parts.push(entry.gender === "F" ? "Female only" : "Male only");
  if (entry.ageRange) parts.push(`Age ${entry.ageRange}`);
  return parts.join(", ");
}

function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <div className="pulse-card px-4 py-3">
      <div className="label-caps text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold">
        {value === undefined ? "..." : value.toLocaleString()}
      </div>
    </div>
  );
}

function CodeDialog({
  entry,
  summary,
  chapterText,
  specialtyText,
  onOpen,
  onClose,
}: {
  entry: Icd10Entry;
  summary?: Icd10Summary;
  chapterText: Map<string, string>;
  specialtyText: Map<string, string>;
  onOpen: (entry: Icd10Entry) => void;
  onClose: () => void;
}) {
  const category = entry.code.slice(0, 3);
  const related = useQuery({
    queryKey: ["admin-icd10-related", category],
    queryFn: () => icd10Admin.browse({ q: category, page: 1, pageSize: 200 }),
    staleTime: Infinity,
  });
  const siblings = (related.data?.items ?? [])
    .filter((e) => e.code.startsWith(category))
    .sort((a, b) => a.code.localeCompare(b.code));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const flags: Array<[boolean, string, string]> = [
    [entry.primary, "Valid as main diagnosis", "Schemes accept this code as the first diagnosis on a claim."],
    [!entry.primary, "Secondary only", "Schemes reject this code as the first diagnosis. List the condition treated first."],
    [entry.asterisk, "Asterisk code", "Describes a manifestation. Pair it with the dagger code for the underlying disease."],
    [entry.dagger, "Dagger code", "Describes an underlying disease that has an asterisk manifestation code."],
    [Boolean(entry.sequelae), "Sequelae code", "Records the late effects of an earlier condition."],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`ICD-10 code ${entry.code}`}
      onClick={onClose}
    >
      <div
        className="mt-10 w-full max-w-2xl rounded-lg bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[20px] font-semibold text-navy">{entry.code}</div>
            <h2 className="text-[15px] font-semibold">{entry.description}</h2>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded p-1 hover:bg-surface">
            <X className="h-4 w-4" />
          </button>
        </div>

        <dl className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-2 text-[13px]">
          <dt className="text-muted-foreground">Chapter</dt>
          <dd>
            {entry.chapter}: {chapterText.get(entry.chapter) ?? ""}
          </dd>
          <dt className="text-muted-foreground">Group</dt>
          <dd>
            {entry.group}: {entry.groupDescription}
          </dd>
          <dt className="text-muted-foreground">Restrictions</dt>
          <dd>{restrictions(entry) || "None: any gender and age"}</dd>
          <dt className="text-muted-foreground">Specialties</dt>
          <dd>
            {entry.specialties.map((key) => specialtyText.get(key) ?? key).join(", ") ||
              "General (no specialty tag)"}
          </dd>
          <dt className="text-muted-foreground">Edition</dt>
          <dd>{summary ? `SA ICD-10 MIT ${summary.edition}` : "..."}</dd>
        </dl>

        <ul className="mt-4 space-y-2">
          {flags
            .filter(([on]) => on)
            .map(([, label, text]) => (
              <li key={label} className="rounded-md border border-border bg-surface px-3 py-2 text-[12.5px]">
                <span className="font-semibold">{label}.</span> {text}
              </li>
            ))}
        </ul>

        <h3 className="mt-5 text-[13px] font-semibold">Other codes in {category}</h3>
        {related.isPending && <p className="mt-1 text-[12.5px] text-muted-foreground">Loading...</p>}
        {related.isSuccess && siblings.length <= 1 && (
          <p className="mt-1 text-[12.5px] text-muted-foreground">This is the only code in its category.</p>
        )}
        {siblings.length > 1 && (
          <ul className="mt-1 max-h-56 overflow-y-auto rounded-md border border-border text-[12.5px]">
            {siblings.map((sibling) => (
              <li key={sibling.code} className="border-t border-border first:border-t-0">
                <button
                  type="button"
                  disabled={sibling.code === entry.code}
                  onClick={() => onOpen(sibling)}
                  className="flex w-full gap-3 px-3 py-1.5 text-left hover:bg-surface disabled:bg-blue-tint"
                >
                  <span className="w-16 shrink-0 font-mono font-semibold">{sibling.code}</span>
                  <span>{sibling.description}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
