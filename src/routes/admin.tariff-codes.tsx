import { SearchSelect } from "@/components/ui/search-select";
import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Pencil, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { createFileRoute, useRouterState } from "@/lib/router-compat";
import { AdminShell } from "@/components/admin-shell";
import { AdminPagination } from "@/components/admin-pagination";
import { ActionButton } from "@/components/action-feedback";
import { formatZAR } from "@/lib/pricing";
import { getApiErrorMessage } from "@/utils/api";
import {
  tariffAdmin,
  useDisciplines,
  type TariffEntry,
  type TariffImportPreview,
  type TariffInput,
  type TariffStatus,
} from "@/services/tariff";

export const Route = createFileRoute("/admin/tariff-codes")({
  component: TariffAdminPage,
});

const PAGE_SIZE = 50;
const ANY = "any"; // discipline filter: every discipline
const EMPTY: TariffInput = {
  discipline: "014",
  code: "",
  description: "",
  defaultRate: null,
  isActive: true,
  note: "",
};
const SOURCES: Record<string, string> = {
  starter: "Starter list",
  admin: "Added here",
  import: "Imported",
};

/** Server messages that are safe and useful to show as written (the shared helper hides 422 text). */
function messageOf(error: unknown): string {
  const detail = (error as { response?: { data?: { detail?: unknown } } })
    ?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  return getApiErrorMessage(error);
}

function disciplineLabel(code: string, name: string) {
  return code ? `${code} ${name}`.trim() : "All disciplines";
}

function TariffAdminPage() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  // ?discipline=014 opens the list filtered, e.g. from the Disciplines page.
  const linked = useRouterState({
    select: (s) => new URLSearchParams(s.location.search).get("discipline"),
  });
  const [discipline, setDiscipline] = useState(linked ?? ANY);
  const [status, setStatus] = useState<TariffStatus>("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<TariffEntry | "new" | null>(null);
  const [deleting, setDeleting] = useState<TariffEntry | null>(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const summary = useQuery({
    queryKey: ["admin-tariff-summary"],
    queryFn: tariffAdmin.summary,
  });
  const filters = {
    q: search,
    discipline: discipline === ANY ? undefined : discipline,
    status,
  };
  const list = useQuery({
    queryKey: ["admin-tariff-codes", filters, page],
    queryFn: () => tariffAdmin.page({ ...filters, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-tariff-codes"] });
    queryClient.invalidateQueries({ queryKey: ["admin-tariff-summary"] });
    queryClient.invalidateQueries({ queryKey: ["tariff-search"] });
    queryClient.invalidateQueries({ queryKey: ["tariff-rates"] });
  };

  const info = summary.data;
  const rows = list.data?.items ?? [];
  const filtered = Boolean(search || discipline !== ANY || status);

  const exportList = async () => {
    try {
      const blob = await tariffAdmin.exportCsv(filters.discipline);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download =
        filters.discipline === undefined
          ? "tariff-codes.csv"
          : `tariff-codes-${filters.discipline || "all-disciplines"}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(messageOf(error));
    }
  };

  return (
    <AdminShell title="Tariff codes">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-[12.5px] text-muted-foreground">
          The codes practices bill from, per BHF discipline: the same code can
          mean different things in different disciplines, and each discipline
          has its own rate. A practice sees the codes of the discipline in its
          profile, and claims are checked against them. Practices set their own
          rates; the default rate is used where a practice has none. Update the
          list each year by importing the GEMS tariff files as downloaded.
        </p>
        <div className="flex flex-wrap gap-2">
          <ActionButton type="button" className="gp-button border" onClick={exportList}>
            <Download className="h-4 w-4" /> Export
            {filters.discipline !== undefined ? " discipline" : ""}
          </ActionButton>
          <button type="button" className="gp-button border" onClick={() => setImporting(true)}>
            <Upload className="h-4 w-4" /> Import file
          </button>
          <button type="button" className="gp-button gp-button-yellow" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Add code
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Entries" value={info?.total} />
        <Stat label="Disciplines" value={info?.disciplines.length} />
        <Stat label="Active" value={info?.active} />
        <Stat label="No default rate" value={info?.noRate} />
      </div>
      {info && info.starter > 0 && (
        <p className="mt-2 text-[12.5px] text-muted-foreground">
          {info.starter.toLocaleString()} entries come from the starter list:
          the GEMS 2026 non-contracted tariff files for every discipline, with
          the GEMS rate as the default rate.
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by code or description"
            aria-label="Search tariff codes"
            className="h-9 w-full rounded-md border border-border bg-white pl-9 pr-3 text-[13px] outline-none focus:border-blue"
          />
        </div>
        <SearchSelect
          value={discipline}
          onChange={(e) => {
            setDiscipline(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by discipline"
          searchPlaceholder="Search disciplines..."
          className="h-9 w-64 rounded-md border border-border bg-white px-3 text-[13px]"
        >
          <option value={ANY}>Every discipline</option>
          {(info?.disciplines ?? []).map((d) => (
            <option key={d.discipline || "all"} value={d.discipline}>
              {disciplineLabel(d.discipline, d.name)} ({d.count.toLocaleString()})
            </option>
          ))}
        </SearchSelect>
        <SearchSelect
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as TariffStatus);
            setPage(1);
          }}
          aria-label="Filter tariff codes"
          className="h-9 rounded-md border border-border bg-white px-3 text-[13px]"
        >
          <option value="">All entries</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="no_rate">No default rate</option>
          <option value="starter">From the starter list</option>
        </SearchSelect>
        {filtered && (
          <button
            type="button"
            className="gp-button border"
            onClick={() => {
              setQuery("");
              setSearch("");
              setDiscipline(ANY);
              setStatus("");
              setPage(1);
            }}
          >
            <X className="h-4 w-4" /> Clear
          </button>
        )}
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-border">
        <table className="min-w-full text-[13px]">
          <thead className="bg-surface text-left">
            <tr>
              {["Code", "Discipline", "Description", "Default rate", "Source", "Status", ""].map((h) => (
                <th key={h} className="px-4 py-2.5 label-caps font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={list.isPlaceholderData ? "opacity-60" : ""}>
            {list.isPending && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-muted-foreground">
                  Loading tariff codes...
                </td>
              </tr>
            )}
            {list.isError && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-red-700">
                  The tariff list could not be loaded. Reload the page.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={row.id ?? `${row.discipline}-${row.code}`} className="border-t border-border">
                <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold">{row.code}</td>
                <td className="px-4 py-2.5 text-muted-foreground">
                  {disciplineLabel(row.discipline, row.disciplineName)}
                </td>
                <td className="max-w-xl px-4 py-2.5">
                  <span className="line-clamp-3" title={row.description}>
                    {row.description}
                  </span>
                  {row.note && (
                    <div className="text-[11.5px] text-muted-foreground">{row.note}</div>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5">
                  {row.defaultRate !== null ? formatZAR(row.defaultRate) : "None"}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5">
                  {SOURCES[row.source ?? ""] ?? "Unknown"}
                </td>
                <td className="px-4 py-2.5">{row.isActive ? "Active" : "Inactive"}</td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right">
                  <button
                    type="button"
                    aria-label={`Edit ${row.code}`}
                    className="rounded p-1.5 hover:bg-surface"
                    onClick={() => setEditing(row)}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${row.code}`}
                    className="rounded p-1.5 text-red-700 hover:bg-red-50"
                    onClick={() => setDeleting(row)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
            {list.isSuccess && rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-muted-foreground">
                  No tariff codes match.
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

      {editing && (
        <EditDialog
          entry={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}
      {deleting && (
        <DeleteDialog
          entry={deleting}
          onClose={() => setDeleting(null)}
          onChanged={() => {
            setDeleting(null);
            refresh();
          }}
        />
      )}
      {importing && <ImportDialog onClose={() => setImporting(false)} onApplied={refresh} />}
    </AdminShell>
  );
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

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="mt-10 w-full max-w-2xl rounded-lg bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded p-1 hover:bg-surface">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-[12.5px]">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
    </label>
  );
}

const inputClass = "h-9 w-full rounded-md border border-border bg-white px-3 text-[13px] outline-none focus:border-blue";

/** A searchable pick of a BHF discipline, with an optional "all disciplines" choice. */
function DisciplineSelect({
  value,
  onChange,
  allLabel,
  disabled,
}: {
  value: string;
  onChange: (code: string) => void;
  allLabel?: string;
  disabled?: boolean;
}) {
  const disciplines = useDisciplines();
  const options = useMemo(() => disciplines.data ?? [], [disciplines.data]);
  return (
    <SearchSelect
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      aria-label="Discipline"
      searchPlaceholder="Search disciplines..."
      className={inputClass}
    >
      {allLabel !== undefined && <option value="">{allLabel}</option>}
      {options.map((d) => (
        <option key={d.code} value={d.code}>
          {d.code} {d.description}
        </option>
      ))}
      {value && !options.some((d) => d.code === value) && <option value={value}>{value}</option>}
    </SearchSelect>
  );
}

function EditDialog({ entry, onClose, onSaved }: { entry: TariffEntry | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<TariffInput>(
    entry
      ? {
          discipline: entry.discipline,
          code: entry.code,
          description: entry.description,
          defaultRate: entry.defaultRate,
          isActive: entry.isActive,
          note: entry.note ?? "",
        }
      : EMPTY,
  );
  const [rate, setRate] = useState(entry?.defaultRate != null ? String(entry.defaultRate) : "");
  const [error, setError] = useState("");
  const set = <K extends keyof TariffInput>(key: K, value: TariffInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const rateValue = rate.trim() === "" ? null : Number(rate);
  const valid =
    /^[A-Za-z0-9]{1,8}$/.test(form.code.trim()) &&
    form.description.trim().length > 0 &&
    (rateValue === null || rateValue >= 0);

  const save = async () => {
    setError("");
    try {
      const input = { ...form, defaultRate: rateValue };
      if (entry?.id) {
        const { code: _code, discipline: _discipline, ...changes } = input;
        await tariffAdmin.update(entry.id, changes);
      } else await tariffAdmin.create(input);
      toast.success(entry ? "Tariff code saved." : "Tariff code added.");
      onSaved();
    } catch (e) {
      setError(messageOf(e));
    }
  };

  return (
    <Modal title={entry ? `Edit ${entry.code}` : "Add tariff code"} onClose={onClose}>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label="Discipline (the code and its rate belong to this discipline)">
            <DisciplineSelect
              value={form.discipline}
              onChange={(code) => set("discipline", code)}
              allLabel="All disciplines"
              disabled={Boolean(entry)}
            />
          </Field>
        </div>
        <Field label="Code (for example 0190)">
          <input
            className={`${inputClass} font-mono uppercase`}
            value={form.code}
            maxLength={8}
            disabled={Boolean(entry)}
            onChange={(e) => set("code", e.target.value)}
          />
        </Field>
        <Field label="Default rate (R, optional)">
          <input className={inputClass} type="number" min={0} step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} />
        </Field>
        <div className="md:col-span-2">
          <Field label="Description">
            <textarea
              className="min-h-24 w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
              value={form.description}
              maxLength={2500}
              onChange={(e) => set("description", e.target.value)}
            />
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field label="Note (optional, for example the source)">
            <input className={inputClass} value={form.note} maxLength={500} onChange={(e) => set("note", e.target.value)} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={form.isActive} onChange={(e) => set("isActive", e.target.checked)} />
          Active (can be billed and claimed)
        </label>
      </div>
      {error && <p role="alert" className="mt-3 text-[13px] text-red-700">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="gp-button border" onClick={onClose}>Cancel</button>
        <ActionButton type="button" className="gp-button gp-button-yellow" disabled={!valid} onClick={save}>Save</ActionButton>
      </div>
    </Modal>
  );
}

function DeleteDialog({ entry, onClose, onChanged }: { entry: TariffEntry; onClose: () => void; onChanged: () => void }) {
  const usage = useQuery({
    queryKey: ["admin-tariff-usage", entry.id],
    queryFn: () => tariffAdmin.usage(entry.id as string),
    enabled: Boolean(entry.id),
  });
  const [error, setError] = useState("");
  const used = (usage.data ?? 0) > 0;

  const run = async (action: () => Promise<unknown>, message: string) => {
    setError("");
    try {
      await action();
      toast.success(message);
      onChanged();
    } catch (e) {
      setError(messageOf(e));
    }
  };

  return (
    <Modal title={`Delete ${entry.code} (${disciplineLabel(entry.discipline, entry.disciplineName)})?`} onClose={onClose}>
      {usage.isPending && <p className="text-[13px] text-muted-foreground">Checking where this code is used...</p>}
      {usage.isError && <p className="text-[13px] text-red-700">Usage could not be checked, so deleting is unavailable.</p>}
      {usage.isSuccess && (
        <p className="text-[13px]">
          Code {entry.code} is on {usage.data} invoices (any discipline).{" "}
          {used
            ? "It cannot be deleted while invoices use it. Deactivating stops new billing and claims for this discipline and keeps old invoices readable."
            : "Nothing uses it, so it can be deleted."}
        </p>
      )}
      {error && <p role="alert" className="mt-3 text-[13px] text-red-700">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="gp-button border" onClick={onClose}>Cancel</button>
        {used && entry.isActive && entry.id && (
          <ActionButton
            type="button"
            className="gp-button gp-button-yellow"
            onClick={() => run(() => tariffAdmin.update(entry.id as string, { isActive: false }), "Tariff code deactivated.")}
          >
            Deactivate instead
          </ActionButton>
        )}
        <ActionButton
          type="button"
          className="gp-button border border-red-300 text-red-700"
          disabled={!usage.isSuccess || used}
          onClick={() => run(() => tariffAdmin.remove(entry.id as string), "Tariff code deleted.")}
        >
          Delete
        </ActionButton>
      </div>
    </Modal>
  );
}

function ImportDialog({ onClose, onApplied }: { onClose: () => void; onApplied: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [discipline, setDiscipline] = useState("");
  const [preview, setPreview] = useState<TariffImportPreview | null>(null);
  const [result, setResult] = useState<{ added: number; updated: number; deactivated: number } | null>(null);
  const [deactivateMissing, setDeactivateMissing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setPreview(null);
    setBusy(true);
    try {
      setPreview(await tariffAdmin.preview(file, discipline));
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const apply = async () => {
    if (!preview) return;
    setError("");
    try {
      setResult(await tariffAdmin.apply(preview.token, deactivateMissing));
      setPreview(null);
      onApplied();
    } catch (e) {
      setError(messageOf(e));
    }
  };
  const changes = preview
    ? preview.counts.new + preview.counts.changed + (deactivateMissing ? preview.counts.missing : 0)
    : 0;

  return (
    <Modal title="Import a tariff file" onClose={onClose}>
      {!result && (
        <>
          <p className="text-[13px] text-muted-foreground">
            Upload an Excel (.xlsx) or CSV file. GEMS tariff files work as
            downloaded: each rate column&apos;s label says which disciplines it
            is for (for example &quot;081 - Registered Councellors&quot;), and
            each discipline gets its own entries. For other files, a header row
            must name a <strong>Code</strong> (or Tariff Code) column and a{" "}
            <strong>Description</strong> column; Rate, Disciplines (such as
            014 015), Active and Note are optional. Headings and rule text
            between codes are skipped. Nothing changes until you review the
            differences and apply them.
          </p>
          <div className="mt-3">
            <Field label="Discipline, only for files that do not say which discipline they are for">
              <DisciplineSelect value={discipline} onChange={setDiscipline} allLabel="Read it from the file" />
            </Field>
          </div>
          <input
            ref={input}
            type="file"
            accept=".xlsx,.csv"
            disabled={busy}
            className="mt-3 block text-[13px]"
            onChange={(e) => choose(e.target.files?.[0])}
          />
          {busy && <p className="mt-2 text-[13px] text-muted-foreground">Reading the file...</p>}
        </>
      )}
      {preview && (
        <div className="mt-4 space-y-3 text-[13px]">
          <p>
            <strong>{preview.fileName}</strong> has rates for{" "}
            {preview.disciplines.map((d) => disciplineLabel(d.discipline, d.name)).join(", ")}.
          </p>
          <p>
            {preview.counts.new.toLocaleString()} new, {preview.counts.changed.toLocaleString()} changed,{" "}
            {preview.counts.unchanged.toLocaleString()} unchanged, {preview.counts.errors} rows with
            problems. {preview.counts.missing.toLocaleString()} entries of these disciplines are not in the file.
          </p>
          {preview.skippedColumns.length > 0 && (
            <p className="rounded-md border border-amber-200 bg-amber-50 p-2 text-[12.5px] text-amber-900">
              Not imported: the rate columns{" "}
              {preview.skippedColumns.map((c) => `"${c.label || c.column}"`).join(", ")} do not name a BHF
              discipline.
            </p>
          )}
          {preview.errors.length > 0 && (
            <div className="max-h-40 overflow-y-auto rounded-md border border-red-200 bg-red-50 p-2 text-[12.5px] text-red-800">
              {preview.errors.map((e, i) => (
                <div key={`${e.row}-${i}`}>
                  Row {e.row} ({e.code}): {e.problems.join(" ")}
                </div>
              ))}
            </div>
          )}
          {preview.new.length > 0 && (
            <details>
              <summary className="cursor-pointer font-medium">New entries ({preview.counts.new.toLocaleString()})</summary>
              <ul className="mt-1 max-h-40 overflow-y-auto">
                {preview.new.map((e) => (
                  <li key={`${e.discipline}-${e.code}`} className="line-clamp-1">
                    <span className="font-mono">{e.code}</span> ({e.discipline}) {e.description}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {preview.changed.length > 0 && (
            <details>
              <summary className="cursor-pointer font-medium">Changed entries ({preview.counts.changed.toLocaleString()})</summary>
              <ul className="mt-1 max-h-40 overflow-y-auto">
                {preview.changed.map((c) => (
                  <li key={`${c.discipline}-${c.code}`}>
                    <span className="font-mono">{c.code}</span> ({c.discipline}): {c.fields.join(", ")}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {preview.counts.missing > 0 && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={deactivateMissing} onChange={(e) => setDeactivateMissing(e.target.checked)} />
              Deactivate the {preview.counts.missing.toLocaleString()} entries of these disciplines that are not in this file
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="gp-button border" onClick={onClose}>Cancel</button>
            <ActionButton type="button" className="gp-button gp-button-yellow" disabled={changes === 0} onClick={apply}>
              Apply {changes.toLocaleString()} changes
            </ActionButton>
          </div>
        </div>
      )}
      {result && (
        <div className="space-y-3 text-[13px]">
          <p>
            Import applied: {result.added.toLocaleString()} added, {result.updated.toLocaleString()} updated,{" "}
            {result.deactivated.toLocaleString()} deactivated.
          </p>
          <div className="flex justify-end">
            <button type="button" className="gp-button border" onClick={onClose}>Close</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-[13px] text-red-700">{error}</p>}
    </Modal>
  );
}
