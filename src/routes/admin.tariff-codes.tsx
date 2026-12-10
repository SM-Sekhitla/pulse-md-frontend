import { SearchSelect } from "@/components/ui/search-select";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Pencil, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { createFileRoute } from "@/lib/router-compat";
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
} from "@/services/tariff";

export const Route = createFileRoute("/admin/tariff-codes")({
  component: TariffAdminPage,
});

const PAGE_SIZE = 50;
const EMPTY: TariffInput = {
  code: "",
  description: "",
  defaultRate: null,
  disciplines: [],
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

function TariffAdminPage() {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ["admin-tariff-codes"], queryFn: tariffAdmin.list });
  const disciplines = useDisciplines();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<TariffEntry | "new" | null>(null);
  const [deleting, setDeleting] = useState<TariffEntry | null>(null);
  const [importing, setImporting] = useState(false);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-tariff-codes"] });
    queryClient.invalidateQueries({ queryKey: ["tariff-search"] });
    queryClient.invalidateQueries({ queryKey: ["tariff-rates"] });
  };

  const disciplineText = useMemo(
    () => new Map((disciplines.data ?? []).map((d) => [d.code, d.description])),
    [disciplines.data],
  );
  const rows = list.data ?? [];
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      const matches =
        !needle ||
        row.code.toLowerCase().includes(needle) ||
        row.description.toLowerCase().includes(needle);
      const state =
        filter === "all" ||
        (filter === "active" && row.isActive) ||
        (filter === "inactive" && !row.isActive) ||
        (filter === "no_rate" && row.defaultRate === null) ||
        (filter === "starter" && row.source === "starter");
      return matches && state;
    });
  }, [filter, query, rows]);
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const starter = rows.filter((r) => r.source === "starter").length;

  const exportList = async () => {
    try {
      const blob = await tariffAdmin.exportCsv();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "tariff-codes.csv";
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
          The procedure and consultation codes every practice bills from.
          Claims are checked against this list: a code that is missing or
          inactive here cannot be claimed. Practices set their own rates; the
          default rate is only used where a practice has none. Update it each
          year by importing the GEMS medical practitioner tariff files (or
          another scheme&apos;s schedule) as downloaded.
        </p>
        <div className="flex flex-wrap gap-2">
          <ActionButton type="button" className="gp-button border" onClick={exportList}>
            <Download className="h-4 w-4" /> Export
          </ActionButton>
          <button type="button" className="gp-button border" onClick={() => setImporting(true)}>
            <Upload className="h-4 w-4" /> Import list
          </button>
          <button type="button" className="gp-button gp-button-yellow" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Add code
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Codes" value={rows.length} />
        <Stat label="Active" value={rows.filter((r) => r.isActive).length} />
        <Stat label="No default rate" value={rows.filter((r) => r.defaultRate === null).length} />
        <Stat label="From the starter list" value={starter} />
      </div>
      {starter > 0 && (
        <p className="mt-2 text-[12.5px] text-muted-foreground">
          {starter} codes come from the starter list: every code in the GEMS
          2026 non-contracted medical practitioner tariff files, with the GEMS
          general practice (014) rate as the default rate.
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by code or description"
            aria-label="Search tariff codes"
            className="h-9 w-full rounded-md border border-border bg-white pl-9 pr-3 text-[13px] outline-none focus:border-blue"
          />
        </div>
        <SearchSelect
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter tariff codes"
          className="h-9 rounded-md border border-border bg-white px-3 text-[13px]"
        >
          <option value="all">All codes</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="no_rate">No default rate</option>
          <option value="starter">From the starter list</option>
        </SearchSelect>
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-border">
        <table className="min-w-full text-[13px]">
          <thead className="bg-surface text-left">
            <tr>
              {["Code", "Description", "Default rate", "Disciplines", "Source", "Status", ""].map((h) => (
                <th key={h} className="px-4 py-2.5 label-caps font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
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
            {pageRows.map((row) => (
              <tr key={row.code} className="border-t border-border">
                <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold">{row.code}</td>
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
                <td className="px-4 py-2.5 text-muted-foreground">
                  {row.disciplines.length
                    ? row.disciplines
                        .map((code) => `${code} ${disciplineText.get(code) ?? ""}`.trim())
                        .join(", ")
                    : "All"}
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
            {list.isSuccess && pageRows.length === 0 && (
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
        totalItems={filtered.length}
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

function Stat({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div className="pulse-card px-4 py-3">
      <div className="label-caps text-muted-foreground">{label}</div>
      <div className={`mt-1 text-xl font-semibold ${warn ? "text-amber-700" : ""}`}>{value}</div>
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

function EditDialog({ entry, onClose, onSaved }: { entry: TariffEntry | null; onClose: () => void; onSaved: () => void }) {
  const disciplines = useDisciplines();
  const [form, setForm] = useState<TariffInput>(
    entry
      ? {
          code: entry.code,
          description: entry.description,
          defaultRate: entry.defaultRate,
          disciplines: entry.disciplines,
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
      if (entry) {
        const { code: _code, ...changes } = input;
        await tariffAdmin.update(entry.code, changes);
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
          <input
            className={inputClass}
            type="number"
            min={0}
            step="0.01"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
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
          <Field label="Disciplines (optional: codes for these practice types are shown first)">
            <div className="flex flex-wrap gap-2">
              {form.disciplines.map((code) => (
                <span key={code} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-[12px]">
                  {code} {disciplines.data?.find((d) => d.code === code)?.description}
                  <button
                    type="button"
                    aria-label={`Remove discipline ${code}`}
                    onClick={() => set("disciplines", form.disciplines.filter((c) => c !== code))}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <SearchSelect
              value=""
              onChange={(e) => {
                const code = e.target.value;
                if (code && !form.disciplines.includes(code))
                  set("disciplines", [...form.disciplines, code].sort());
              }}
              aria-label="Add a discipline"
              searchPlaceholder="Search disciplines..."
              className={`${inputClass} mt-2`}
            >
              <option value="">Add a discipline...</option>
              {(disciplines.data ?? [])
                .filter((d) => !form.disciplines.includes(d.code))
                .map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} {d.description}
                  </option>
                ))}
            </SearchSelect>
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
    queryKey: ["admin-tariff-usage", entry.code],
    queryFn: () => tariffAdmin.usage(entry.code),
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
    <Modal title={`Delete ${entry.code}?`} onClose={onClose}>
      {usage.isPending && <p className="text-[13px] text-muted-foreground">Checking where this code is used...</p>}
      {usage.isError && <p className="text-[13px] text-red-700">Usage could not be checked, so deleting is unavailable.</p>}
      {usage.isSuccess && (
        <p className="text-[13px]">
          Used on {usage.data} invoices.{" "}
          {used
            ? "It cannot be deleted while invoices use it. Deactivating stops new billing and claims, and keeps old invoices readable."
            : "Nothing uses it, so it can be deleted. Practice rates for it are removed too."}
        </p>
      )}
      {error && <p role="alert" className="mt-3 text-[13px] text-red-700">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="gp-button border" onClick={onClose}>Cancel</button>
        {used && entry.isActive && (
          <ActionButton
            type="button"
            className="gp-button gp-button-yellow"
            onClick={() => run(() => tariffAdmin.update(entry.code, { isActive: false }), "Tariff code deactivated.")}
          >
            Deactivate instead
          </ActionButton>
        )}
        <ActionButton
          type="button"
          className="gp-button border border-red-300 text-red-700"
          disabled={!usage.isSuccess || used}
          onClick={() => run(() => tariffAdmin.remove(entry.code), "Tariff code deleted.")}
        >
          Delete
        </ActionButton>
      </div>
    </Modal>
  );
}

function ImportDialog({ onClose, onApplied }: { onClose: () => void; onApplied: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<TariffImportPreview | null>(null);
  const [result, setResult] = useState<{ added: number; updated: number; deactivated: number } | null>(null);
  const [deactivateMissing, setDeactivateMissing] = useState(false);
  const [error, setError] = useState("");

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setPreview(null);
    try {
      setPreview(await tariffAdmin.preview(file));
    } catch (e) {
      setError(messageOf(e));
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
    <Modal title="Import a tariff list" onClose={onClose}>
      {!result && (
        <>
          <p className="text-[13px] text-muted-foreground">
            Upload an Excel (.xlsx) or CSV file. A GEMS tariff file works as
            downloaded: the general practice (014) rate column is used. For
            other files, a header row must name a <strong>Code</strong> (or
            Tariff Code) column and a <strong>Description</strong> column; Rate,
            Disciplines (BHF codes such as 014), Active (yes or no) and Note are
            optional. Codes are kept exactly as written, and headings or rule
            text between codes are skipped. A blank rate or discipline cell
            leaves the current value alone. Nothing changes until you review
            the differences and apply them.
          </p>
          <input
            ref={input}
            type="file"
            accept=".xlsx,.csv"
            className="mt-3 block text-[13px]"
            onChange={(e) => choose(e.target.files?.[0])}
          />
        </>
      )}
      {preview && (
        <div className="mt-4 space-y-3 text-[13px]">
          <p>
            <strong>{preview.fileName}</strong>: {preview.counts.new} new,{" "}
            {preview.counts.changed} changed, {preview.counts.unchanged} unchanged,{" "}
            {preview.counts.errors} rows with errors. {preview.counts.missing} codes in the
            list are not in the file.
          </p>
          {preview.errors.length > 0 && (
            <div className="max-h-40 overflow-y-auto rounded-md border border-red-200 bg-red-50 p-2 text-[12.5px] text-red-800">
              {preview.errors.map((e) => (
                <div key={e.row}>
                  Row {e.row} ({e.code}): {e.problems.join(" ")}
                </div>
              ))}
            </div>
          )}
          {preview.new.length > 0 && (
            <details>
              <summary className="cursor-pointer font-medium">New codes ({preview.counts.new})</summary>
              <ul className="mt-1 max-h-40 overflow-y-auto">
                {preview.new.map((e) => (
                  <li key={e.code}>
                    <span className="font-mono">{e.code}</span> {e.description}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {preview.changed.length > 0 && (
            <details>
              <summary className="cursor-pointer font-medium">Changed codes ({preview.counts.changed})</summary>
              <ul className="mt-1 max-h-40 overflow-y-auto">
                {preview.changed.map((c) => (
                  <li key={c.code}>
                    <span className="font-mono">{c.code}</span>: {c.fields.join(", ")}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {preview.counts.missing > 0 && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={deactivateMissing} onChange={(e) => setDeactivateMissing(e.target.checked)} />
              Deactivate the {preview.counts.missing} codes that are not in this file
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="gp-button border" onClick={onClose}>Cancel</button>
            <ActionButton type="button" className="gp-button gp-button-yellow" disabled={changes === 0} onClick={apply}>
              Apply {changes} changes
            </ActionButton>
          </div>
        </div>
      )}
      {result && (
        <div className="space-y-3 text-[13px]">
          <p>
            Import applied: {result.added} added, {result.updated} updated, {result.deactivated} deactivated.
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
