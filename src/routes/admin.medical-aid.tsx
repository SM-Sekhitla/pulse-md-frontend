import { SearchSelect } from "@/components/ui/search-select";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Pencil, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { createFileRoute } from "@/lib/router-compat";
import { AdminShell } from "@/components/admin-shell";
import { AdminPagination } from "@/components/admin-pagination";
import { ActionButton } from "@/components/action-feedback";
import { getApiErrorMessage } from "@/utils/api";
import {
  medicalAidAdmin,
  type CatalogueInput,
  type CatalogueScheme,
  type ImportPreview,
  type ImportResult,
  type SchemeUsage,
} from "@/services/medical-aid-admin";

export const Route = createFileRoute("/admin/medical-aid")({
  component: MedicalAidAdminPage,
});

const PAGE_SIZE = 25;
const EMPTY: CatalogueInput = {
  name: "",
  medilinkCode: "",
  administrator: "",
  patientQuery: true,
  claimRoute: "",
  comment: "",
  isActive: true,
};

/** Server messages that are safe and useful to show as written (the shared helper hides 422 text). */
function messageOf(error: unknown): string {
  const detail = (error as { response?: { data?: { detail?: unknown } } })
    ?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && "message" in detail) {
    return String((detail as { message: unknown }).message);
  }
  return getApiErrorMessage(error);
}

function MedicalAidAdminPage() {
  const queryClient = useQueryClient();
  const schemes = useQuery({
    queryKey: ["admin-medical-aid-schemes"],
    queryFn: medicalAidAdmin.list,
  });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<CatalogueScheme | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const [deleting, setDeleting] = useState<CatalogueScheme | null>(null);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-medical-aid-schemes"] });
    queryClient.invalidateQueries({ queryKey: ["medical-aid-schemes"] });
    queryClient.invalidateQueries({ queryKey: ["admin-medilink-schemes"] });
  };

  const rows = schemes.data ?? [];
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      const matches =
        !needle ||
        row.name.toLowerCase().includes(needle) ||
        (row.medilinkCode ?? "").toLowerCase().includes(needle) ||
        row.administrator.toLowerCase().includes(needle);
      const state =
        filter === "all" ||
        (filter === "active" && row.isActive) ||
        (filter === "inactive" && !row.isActive) ||
        (filter === "no_query" && row.patientQuery === false) ||
        (filter === "no_code" && !row.medilinkCode);
      return matches && state;
    });
  }, [filter, query, rows]);
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const noCode = rows.filter((row) => !row.medilinkCode).length;

  const exportList = async () => {
    try {
      const blob = await medicalAidAdmin.exportCsv();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "medilink-scheme-list.csv";
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(messageOf(error));
    }
  };

  return (
    <AdminShell title="Medical aids">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-[12.5px] text-muted-foreground">
          This is the list every practice picks from. The code is sent to
          Medilink as the Option for membership checks and claims. Changing a
          code here applies to every practice straight away.
        </p>
        <div className="flex flex-wrap gap-2">
          <ActionButton type="button" className="gp-button border" onClick={exportList}>
            <Download className="h-4 w-4" /> Export
          </ActionButton>
          <button type="button" className="gp-button border" onClick={() => setImporting(true)}>
            <Upload className="h-4 w-4" /> Import list
          </button>
          <button type="button" className="gp-button gp-button-yellow" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Add scheme
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Entries" value={rows.length} />
        <Stat label="Active" value={rows.filter((r) => r.isActive).length} />
        <Stat label="No membership check" value={rows.filter((r) => r.patientQuery === false).length} />
        <Stat label="Without a code" value={noCode} warn={noCode > 0} />
      </div>
      {noCode > 0 && (
        <p className="mt-2 text-[12.5px] text-amber-800">
          {noCode} entries have no Medilink code and cannot be checked or
          claimed until a code is added or a practice sets its own.
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => { setQuery(e.target.value); setPage(1); }}
            placeholder="Search by name, code or administrator"
            aria-label="Search schemes"
            className="h-9 w-full rounded-md border border-border bg-white pl-9 pr-3 text-[13px] outline-none focus:border-blue"
          />
        </div>
        <SearchSelect
          value={filter}
          onChange={(e) => { setFilter(e.target.value); setPage(1); }}
          aria-label="Filter schemes"
          className="h-9 rounded-md border border-border bg-white px-3 text-[13px]"
        >
          <option value="all">All entries</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="no_query">No membership check</option>
          <option value="no_code">Without a code</option>
        </SearchSelect>
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-border">
        <table className="min-w-full text-[13px]">
          <thead className="bg-surface text-left">
            <tr>
              {["Code", "Scheme name", "Administrator", "Membership check", "Claim route", "Status", ""].map((h) => (
                <th key={h} className="px-4 py-2.5 label-caps font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {schemes.isPending && (
              <tr><td colSpan={7} className="px-4 py-6 text-muted-foreground">Loading the scheme list...</td></tr>
            )}
            {schemes.isError && (
              <tr><td colSpan={7} className="px-4 py-6 text-red-700">The scheme list could not be loaded. Reload the page.</td></tr>
            )}
            {pageRows.map((row) => (
              <tr key={row.id} className="border-t border-border">
                <td className="px-4 py-2.5 font-mono">{row.medilinkCode ?? "None"}</td>
                <td className="px-4 py-2.5 font-medium">
                  {row.name}
                  {row.comment && <div className="text-[11.5px] font-normal text-muted-foreground">{row.comment}</div>}
                </td>
                <td className="px-4 py-2.5">{row.administrator || "None"}</td>
                <td className="px-4 py-2.5">{row.patientQuery === false ? "Not supported" : "Supported"}</td>
                <td className="px-4 py-2.5">{row.claimRoute || "None"}</td>
                <td className="px-4 py-2.5">{row.isActive ? "Active" : "Inactive"}</td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right">
                  <button type="button" aria-label={`Edit ${row.name}`} className="rounded p-1.5 hover:bg-surface" onClick={() => setEditing(row)}>
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" aria-label={`Delete ${row.name}`} className="rounded p-1.5 text-red-700 hover:bg-red-50" onClick={() => setDeleting(row)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
            {!schemes.isPending && !schemes.isError && pageRows.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-6 text-muted-foreground">No schemes match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <AdminPagination page={page} pageSize={PAGE_SIZE} totalItems={filtered.length} onPageChange={setPage} className="mt-3" />

      {editing && (
        <EditDialog
          scheme={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); refresh(); }}
        />
      )}
      {importing && (
        <ImportDialog
          onClose={() => setImporting(false)}
          onApplied={() => { refresh(); }}
        />
      )}
      {deleting && (
        <DeleteDialog
          scheme={deleting}
          onClose={() => setDeleting(null)}
          onChanged={() => { setDeleting(null); refresh(); }}
        />
      )}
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
          <button type="button" aria-label="Close" onClick={onClose} className="rounded p-1 hover:bg-surface"><X className="h-4 w-4" /></button>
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

function EditDialog({ scheme, onClose, onSaved }: { scheme: CatalogueScheme | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<CatalogueInput>(
    scheme
      ? {
          name: scheme.name,
          medilinkCode: scheme.medilinkCode ?? "",
          administrator: scheme.administrator,
          patientQuery: scheme.patientQuery !== false,
          claimRoute: scheme.claimRoute,
          comment: scheme.comment,
          isActive: scheme.isActive,
        }
      : EMPTY,
  );
  const [error, setError] = useState("");
  const set = <K extends keyof CatalogueInput>(key: K, value: CatalogueInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const valid = form.name.trim().length > 0 && /^[A-Za-z0-9]{1,4}$/.test(form.medilinkCode.trim());

  const save = async () => {
    setError("");
    try {
      if (scheme) await medicalAidAdmin.update(scheme.id, form);
      else await medicalAidAdmin.create(form);
      toast.success(scheme ? "Scheme saved." : "Scheme added.");
      onSaved();
    } catch (e) {
      setError(messageOf(e));
    }
  };

  return (
    <Modal title={scheme ? "Edit scheme" : "Add scheme"} onClose={onClose}>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label="Scheme name">
            <input className={inputClass} value={form.name} maxLength={200} onChange={(e) => set("name", e.target.value)} />
          </Field>
        </div>
        <Field label="Medilink code (1 to 4 letters or digits)">
          <input className={`${inputClass} font-mono uppercase`} value={form.medilinkCode} maxLength={4} onChange={(e) => set("medilinkCode", e.target.value)} />
        </Field>
        <Field label="Administrator">
          <input className={inputClass} value={form.administrator} maxLength={200} onChange={(e) => set("administrator", e.target.value)} />
        </Field>
        <Field label="Claim route">
          <input className={inputClass} value={form.claimRoute} maxLength={40} onChange={(e) => set("claimRoute", e.target.value)} />
        </Field>
        <Field label="Comment">
          <input className={inputClass} value={form.comment} maxLength={500} onChange={(e) => set("comment", e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={form.patientQuery} onChange={(e) => set("patientQuery", e.target.checked)} />
          Medilink can check membership for this scheme
        </label>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={form.isActive} onChange={(e) => set("isActive", e.target.checked)} />
          Active (shown in scheme pickers)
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

function DeleteDialog({ scheme, onClose, onChanged }: { scheme: CatalogueScheme; onClose: () => void; onChanged: () => void }) {
  const usage = useQuery<SchemeUsage>({
    queryKey: ["admin-medical-aid-usage", scheme.id],
    queryFn: () => medicalAidAdmin.usage(scheme.id),
  });
  const [error, setError] = useState("");
  const used = usage.data && Object.values(usage.data).some((n) => n > 0);

  const remove = async () => {
    setError("");
    try {
      await medicalAidAdmin.remove(scheme.id);
      toast.success("Scheme deleted.");
      onChanged();
    } catch (e) {
      setError(messageOf(e));
    }
  };
  const deactivate = async () => {
    try {
      await medicalAidAdmin.update(scheme.id, { isActive: false });
      toast.success("Scheme deactivated.");
      onChanged();
    } catch (e) {
      setError(messageOf(e));
    }
  };

  return (
    <Modal title={`Delete ${scheme.name}?`} onClose={onClose}>
      {usage.isPending && <p className="text-[13px] text-muted-foreground">Checking where this scheme is used...</p>}
      {usage.isError && <p className="text-[13px] text-red-700">Usage could not be checked, so deleting is unavailable.</p>}
      {usage.data && (
        <p className="text-[13px]">
          Used by {usage.data.patients} patients, {usage.data.invoices} invoices, {usage.data.claims} claims and{" "}
          {usage.data.practiceRouting} practice routing settings.{" "}
          {used
            ? "It cannot be deleted while it is in use. Deactivating hides it from pickers and keeps the history."
            : "Nothing uses it, so it can be deleted."}
        </p>
      )}
      {error && <p role="alert" className="mt-3 text-[13px] text-red-700">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="gp-button border" onClick={onClose}>Cancel</button>
        {used && scheme.isActive && (
          <ActionButton type="button" className="gp-button gp-button-yellow" onClick={deactivate}>Deactivate instead</ActionButton>
        )}
        <ActionButton type="button" className="gp-button border border-red-300 text-red-700" disabled={!usage.data || Boolean(used)} onClick={remove}>
          Delete
        </ActionButton>
      </div>
    </Modal>
  );
}

function ImportDialog({ onClose, onApplied }: { onClose: () => void; onApplied: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [deactivateMissing, setDeactivateMissing] = useState(false);
  const [error, setError] = useState("");

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setPreview(null);
    try {
      setPreview(await medicalAidAdmin.preview(file));
    } catch (e) {
      setError(messageOf(e));
    }
  };
  const apply = async () => {
    if (!preview) return;
    setError("");
    try {
      setResult(await medicalAidAdmin.apply(preview.token, deactivateMissing));
      setPreview(null);
      onApplied();
    } catch (e) {
      setError(messageOf(e));
    }
  };
  const changes = preview ? preview.counts.new + preview.counts.changed + (deactivateMissing ? preview.counts.missing : 0) : 0;

  return (
    <Modal title="Import a Medilink scheme list" onClose={onClose}>
      {!result && (
        <>
          <p className="text-[13px] text-muted-foreground">
            Upload the Excel (.xlsx) or CSV list from Medilink. Nothing changes until you review the differences and
            confirm. Existing entries are matched by exact scheme name. Practice settings are never changed.
          </p>
          <input ref={input} type="file" accept=".xlsx,.csv" aria-label="Scheme list file" className="mt-3 block text-[13px]" onChange={(e) => choose(e.target.files?.[0])} />
        </>
      )}
      {error && <p role="alert" className="mt-3 text-[13px] text-red-700">{error}</p>}

      {preview && (
        <div className="mt-4 space-y-3 text-[13px]">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            <Stat label="New" value={preview.counts.new} />
            <Stat label="Changed" value={preview.counts.changed} />
            <Stat label="Unchanged" value={preview.counts.unchanged} />
            <Stat label="Not in file" value={preview.counts.missing} warn={preview.counts.missing > 0} />
            <Stat label="Row errors" value={preview.counts.errors} warn={preview.counts.errors > 0} />
          </div>
          {preview.errors.length > 0 && (
            <Section title="Rows that will be skipped">
              {preview.errors.slice(0, 50).map((e) => (
                <li key={e.row}>Row {e.row}{e.name ? ` (${e.name})` : ""}: {e.problems.join(" ")}</li>
              ))}
            </Section>
          )}
          {preview.new.length > 0 && (
            <Section title={`New entries (${preview.new.length})`}>
              {preview.new.slice(0, 50).map((n) => <li key={n.name}><span className="font-mono">{n.medilinkCode}</span> {n.name}</li>)}
            </Section>
          )}
          {preview.changed.length > 0 && (
            <Section title={`Changed entries (${preview.changed.length})`}>
              {preview.changed.slice(0, 50).map((c) => (
                <li key={c.id}>
                  {c.name}: {c.fields.map((f) => `${f} ${String(c.before[f] ?? "none")} to ${String(c.after[f] ?? "none")}`).join(", ")}
                </li>
              ))}
            </Section>
          )}
          {preview.missing.length > 0 && (
            <>
              <Section title={`In the database but not in this file (${preview.missing.length})`}>
                {preview.missing.slice(0, 50).map((m) => <li key={m.id}><span className="font-mono">{m.medilinkCode}</span> {m.name}</li>)}
              </Section>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={deactivateMissing} onChange={(e) => setDeactivateMissing(e.target.checked)} />
                Deactivate these entries (they are hidden from pickers, never deleted)
              </label>
            </>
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
        <div className="mt-2 space-y-2 text-[13px]">
          <p className="font-medium">Import complete.</p>
          <ul className="list-disc pl-5">
            <li>{result.added} added</li>
            <li>{result.updated} updated</li>
            <li>{result.deactivated} deactivated</li>
            <li>{result.unchanged} unchanged</li>
            {result.missingKept > 0 && <li>{result.missingKept} not in the file were left as they were</li>}
            {result.skipped > 0 && <li>{result.skipped} skipped because the name already existed</li>}
          </ul>
          <div className="flex justify-end"><button type="button" className="gp-button gp-button-yellow" onClick={onClose}>Done</button></div>
        </div>
      )}
    </Modal>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 font-medium">{title}</div>
      <ul className="max-h-40 list-disc space-y-0.5 overflow-y-auto rounded border border-border bg-surface/50 py-2 pl-7 pr-3 text-[12.5px]">{children}</ul>
    </div>
  );
}
