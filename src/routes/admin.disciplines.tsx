import { SearchSelect } from "@/components/ui/search-select";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Search, X } from "lucide-react";
import { createFileRoute, Link } from "@/lib/router-compat";
import { AdminShell } from "@/components/admin-shell";
import {
  disciplineAdmin,
  type DisciplineOverview,
  type DisciplineUsage,
} from "@/services/tariff";

export const Route = createFileRoute("/admin/disciplines")({
  component: DisciplinesAdminPage,
});

type Show = "" | "tariffs" | "no_tariffs" | "practices" | "not_bhf";

const SHOW_LABELS: Record<Exclude<Show, "">, string> = {
  tariffs: "With tariff codes",
  no_tariffs: "Without tariff codes",
  practices: "Used by practices",
  not_bhf: "Not in Medilink's list",
};

const selectClass =
  "h-9 rounded-md border border-border bg-white px-3 text-[13px]";

/** Practices counted for a discipline, including those on the default because they set none. */
function practicesOf(row: DisciplineUsage, info: DisciplineOverview) {
  return (
    row.practices +
    (row.code === info.defaultDiscipline ? info.practicesWithoutDiscipline : 0)
  );
}

function matches(row: DisciplineUsage, show: Show, info: DisciplineOverview) {
  switch (show) {
    case "tariffs":
      return row.tariffCodes > 0;
    case "no_tariffs":
      return row.tariffCodes === 0;
    case "practices":
      return practicesOf(row, info) > 0;
    case "not_bhf":
      return !row.inBhfList;
    default:
      return true;
  }
}

function DisciplinesAdminPage() {
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<Show>("");
  const [open, setOpen] = useState<DisciplineUsage | null>(null);

  const list = useQuery({
    queryKey: ["admin-disciplines"],
    queryFn: disciplineAdmin.list,
  });
  const info = list.data;

  const rows = useMemo(() => {
    if (!info) return [];
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return info.items.filter(
      (row) =>
        matches(row, show, info) &&
        words.every((word) =>
          `${row.code} ${Number(row.code)} ${row.description} ${row.specialtyLabel ?? ""}`
            .toLowerCase()
            .includes(word),
        ),
    );
  }, [info, query, show]);

  const filtered = Boolean(query.trim() || show);
  const withTariffs = info?.items.filter((r) => r.tariffCodes > 0).length;
  const inUse = info?.items.filter((r) => practicesOf(r, info) > 0).length;

  return (
    <AdminShell title="Disciplines">
      <p className="max-w-2xl text-[12.5px] text-muted-foreground">
        The BHF practice disciplines, from the "Doctor types" list in
        Medilink's specification. A practice sets its discipline in its profile:
        it decides which tariff codes the practice bills from and which
        diagnoses are suggested first. Practices with none set are treated as{" "}
        {info?.defaultDiscipline ?? "014"} General Medical Practice. The list
        is read only: it changes when the backend's copy is rebuilt.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Disciplines" value={info?.items.length} />
        <Stat label="With tariff codes" value={withTariffs} />
        <Stat label="Used by practices" value={inUse} />
        <Stat
          label="Practices with no discipline set"
          value={info?.practicesWithoutDiscipline}
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by code or name, e.g. 14 or physiotherapy"
            aria-label="Search disciplines"
            className="h-9 w-full rounded-md border border-border bg-white pl-9 pr-3 text-[13px] outline-none focus:border-blue"
          />
        </div>
        <SearchSelect
          value={show}
          onChange={(e) => setShow(e.target.value as Show)}
          aria-label="Filter disciplines"
          className={`${selectClass} w-56`}
        >
          <option value="">All disciplines</option>
          {(Object.keys(SHOW_LABELS) as Array<keyof typeof SHOW_LABELS>).map(
            (key) => (
              <option key={key} value={key}>
                {SHOW_LABELS[key]}
              </option>
            ),
          )}
        </SearchSelect>
        {filtered && (
          <button
            type="button"
            className="gp-button border"
            onClick={() => {
              setQuery("");
              setShow("");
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
              {["Code", "Discipline", "ICD-10 specialty", "Tariff codes", "Practices"].map(
                (h) => (
                  <th key={h} className="px-4 py-2.5 label-caps font-semibold">
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {list.isPending && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-muted-foreground">
                  Loading disciplines...
                </td>
              </tr>
            )}
            {list.isError && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-red-700">
                  The disciplines could not be loaded. Reload the page.
                </td>
              </tr>
            )}
            {info &&
              rows.map((row) => (
                <tr
                  key={row.code}
                  className="cursor-pointer border-t border-border hover:bg-surface"
                  onClick={() => setOpen(row)}
                >
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold">
                    <button
                      type="button"
                      className="hover:underline"
                      aria-label={`Show details for discipline ${row.code}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpen(row);
                      }}
                    >
                      {row.code}
                    </button>
                  </td>
                  <td className="px-4 py-2.5">
                    <DisciplineName row={row} />
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {row.specialtyLabel ?? "General"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    {row.tariffCodes ? row.tariffCodes.toLocaleString() : "None"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    {practicesOf(row, info).toLocaleString()}
                    {row.code === info.defaultDiscipline &&
                      info.practicesWithoutDiscipline > 0 && (
                        <span className="text-muted-foreground">
                          {" "}
                          ({info.practicesWithoutDiscipline} by default)
                        </span>
                      )}
                  </td>
                </tr>
              ))}
            {list.isSuccess && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-muted-foreground">
                  No disciplines match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {info && info.tariffCodesForAll > 0 && (
        <p className="mt-2 text-[12.5px] text-muted-foreground">
          A further {info.tariffCodesForAll.toLocaleString()} tariff codes apply
          to every discipline.
        </p>
      )}

      {open && info && (
        <DisciplineDialog
          row={open}
          info={info}
          onClose={() => setOpen(null)}
        />
      )}
    </AdminShell>
  );
}

function DisciplineName({ row }: { row: DisciplineUsage }) {
  if (row.inBhfList) return <>{row.description}</>;
  return (
    <span className="text-muted-foreground">
      {row.description || "Unnamed"}{" "}
      <span className="rounded bg-surface px-1.5 py-0.5 text-[11px]">
        Not in Medilink's list
      </span>
    </span>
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

function DisciplineDialog({
  row,
  info,
  onClose,
}: {
  row: DisciplineUsage;
  info: DisciplineOverview;
  onClose: () => void;
}) {
  const practices = useQuery({
    queryKey: ["admin-discipline-practices", row.code],
    queryFn: () => disciplineAdmin.practices(row.code),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const items = practices.data?.items ?? [];
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Discipline ${row.code}`}
      onClick={onClose}
    >
      <div
        className="mt-10 w-full max-w-2xl rounded-lg bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[20px] font-semibold text-navy">
              {row.code}
            </div>
            <h2 className="text-[15px] font-semibold">
              <DisciplineName row={row} />
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="rounded p-1 hover:bg-surface"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <dl className="grid grid-cols-[160px_1fr] gap-x-4 gap-y-2 text-[13px]">
          <dt className="text-muted-foreground">ICD-10 specialty</dt>
          <dd>
            {row.specialtyLabel
              ? `${row.specialtyLabel}: its diagnoses are suggested first`
              : "General: no specialty is ranked first"}
          </dd>
          <dt className="text-muted-foreground">Tariff codes</dt>
          <dd>
            {row.tariffCodes
              ? `${row.tariffCodes.toLocaleString()} (${row.activeTariffCodes.toLocaleString()} active, ${row.tariffCodesWithoutRate.toLocaleString()} without a default rate)`
              : "None: practices with this discipline only see codes for every discipline"}
            {row.tariffCodes > 0 && (
              <Link
                to={`/admin/tariff-codes?discipline=${row.code}`}
                className="ml-2 inline-flex items-center gap-0.5 text-blue hover:underline"
              >
                View <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </dd>
          <dt className="text-muted-foreground">In Medilink's list</dt>
          <dd>
            {row.inBhfList
              ? "Yes"
              : "No: a tariff file or practice names it, but Medilink's list does not"}
          </dd>
        </dl>

        <h3 className="mt-5 text-[13px] font-semibold">Practices</h3>
        {practices.isPending && (
          <p className="mt-1 text-[12.5px] text-muted-foreground">Loading...</p>
        )}
        {practices.isError && (
          <p className="mt-1 text-[12.5px] text-red-700">
            The practices could not be loaded.
          </p>
        )}
        {practices.isSuccess && items.length === 0 && (
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            No practice has this discipline.
          </p>
        )}
        {items.length > 0 && (
          <ul className="mt-1 max-h-64 overflow-y-auto rounded-md border border-border text-[12.5px]">
            {items.map((practice) => (
              <li
                key={practice.id}
                className="border-t border-border first:border-t-0"
              >
                <Link
                  to={`/admin/practices/${practice.id}`}
                  className="flex w-full items-center gap-3 px-3 py-1.5 hover:bg-surface"
                >
                  <span className="flex-1">{practice.name}</span>
                  {practice.bhf && (
                    <span className="font-mono text-muted-foreground">
                      BHF {practice.bhf}
                    </span>
                  )}
                  {practice.byDefault && (
                    <span className="rounded bg-surface px-1.5 py-0.5 text-[11px] text-muted-foreground">
                      No discipline set
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {practices.data?.more && (
          <p className="mt-1 text-[12px] text-muted-foreground">
            Showing the first {items.length} practices.
          </p>
        )}
        {row.code === info.defaultDiscipline && (
          <p className="mt-2 text-[12px] text-muted-foreground">
            Practices with no discipline set are treated as this one.
          </p>
        )}
      </div>
    </div>
  );
}
