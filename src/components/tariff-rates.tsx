import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ActionButton } from "@/components/action-feedback";
import { TariffPicker } from "@/components/tariff-picker";
import { formatZAR } from "@/lib/pricing";
import { getApiErrorMessage } from "@/utils/api";
import { tariffService, type PracticeTariff } from "@/services/tariff";

/**
 * The practice's own rate for each tariff code it bills. Billing fills these in
 * when a code is added to an invoice. Codes without a practice rate fall back to
 * the platform list's default rate, if it has one.
 */
export function TariffRatesPanel({ canEdit }: { canEdit: boolean }) {
  const cache = useQueryClient();
  const rates = useQuery({
    queryKey: ["tariff-rates"],
    queryFn: tariffService.rates,
  });
  const [adding, setAdding] = useState<PracticeTariff | null>(null);
  const rows = rates.data ?? [];

  const refresh = async () => {
    await cache.invalidateQueries({ queryKey: ["tariff-rates"] });
    await cache.invalidateQueries({ queryKey: ["tariff-search"] });
  };

  return (
    <div className="space-y-4 md:col-span-2">
      <p className="text-[13px] text-muted-foreground">
        Set what your practice charges for each tariff code. When a code is
        added to an invoice, its rate fills in from here. Scheme rates differ,
        so check each scheme&apos;s schedule.
      </p>
      {canEdit && (
        <TariffPicker
          label="Set a rate for a code"
          exclude={rows.map((r) => r.code)}
          onSelect={setAdding}
        />
      )}
      {adding && (
        <RateRow
          entry={adding}
          canEdit={canEdit}
          onDone={async () => {
            setAdding(null);
            await refresh();
          }}
          onCancel={() => setAdding(null)}
        />
      )}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="min-w-full text-[13px]">
          <thead className="bg-surface text-left">
            <tr>
              {["Code", "Description", "Your rate", "List default", ""].map((h) => (
                <th key={h} className="px-4 py-2.5 label-caps font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rates.isPending && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-muted-foreground">
                  Loading rates...
                </td>
              </tr>
            )}
            {rates.isError && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-red-700">
                  Rates could not be loaded. Reload the page.
                </td>
              </tr>
            )}
            {rates.isSuccess && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-muted-foreground">
                  No rates set yet.
                  {canEdit ? " Use Set a rate for a code to add your first." : ""}
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <RateTableRow key={row.code} row={row} canEdit={canEdit} onChanged={refresh} />
            ))}
          </tbody>
        </table>
      </div>
      {!canEdit && (
        <p className="text-[12.5px] text-muted-foreground">
          Only the practice owner or a manager can change rates.
        </p>
      )}
    </div>
  );
}

function RateTableRow({
  row,
  canEdit,
  onChanged,
}: {
  row: PracticeTariff;
  canEdit: boolean;
  onChanged: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <tr className="border-t border-border">
        <td colSpan={5} className="px-4 py-2.5">
          <RateRow
            entry={row}
            canEdit={canEdit}
            onDone={async () => {
              setEditing(false);
              await onChanged();
            }}
            onCancel={() => setEditing(false)}
          />
        </td>
      </tr>
    );
  }
  return (
    <tr className="border-t border-border">
      <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold">{row.code}</td>
      <td className="max-w-xl px-4 py-2.5">
        <span className="line-clamp-2" title={row.description}>
          {row.description}
        </span>
        {!row.isActive && (
          <div className="text-[11.5px] text-amber-800">
            No longer in the tariff list: it cannot be billed.
          </div>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-2.5 font-semibold">
        {row.practiceRate !== null ? formatZAR(row.practiceRate) : "None"}
      </td>
      <td className="whitespace-nowrap px-4 py-2.5 text-muted-foreground">
        {row.defaultRate !== null ? formatZAR(row.defaultRate) : "None"}
      </td>
      <td className="whitespace-nowrap px-4 py-2.5 text-right">
        {canEdit && (
          <>
            <button type="button" className="gp-button border" onClick={() => setEditing(true)}>
              Change
            </button>{" "}
            <ActionButton
              type="button"
              className="gp-button border text-red-700"
              onClick={async () => {
                try {
                  await tariffService.clearRate(row.code);
                  toast.success(`Rate for ${row.code} removed.`);
                  await onChanged();
                } catch (error) {
                  toast.error(getApiErrorMessage(error));
                }
              }}
            >
              Remove
            </ActionButton>
          </>
        )}
      </td>
    </tr>
  );
}

function RateRow({
  entry,
  canEdit,
  onDone,
  onCancel,
}: {
  entry: PracticeTariff;
  canEdit: boolean;
  onDone: () => Promise<void>;
  onCancel: () => void;
}) {
  const [rate, setRate] = useState(
    entry.practiceRate !== null ? String(entry.practiceRate) : "",
  );
  const value = Number(rate);
  const valid = rate.trim() !== "" && value > 0;
  return (
    <form
      className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface p-3 text-[13px]"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!canEdit || !valid) return;
        try {
          await tariffService.setRate(entry.code, value);
          toast.success(`Rate for ${entry.code} saved.`);
          await onDone();
        } catch (error) {
          toast.error(getApiErrorMessage(error));
        }
      }}
    >
      <span className="font-mono font-semibold">{entry.code}</span>
      <span className="min-w-0 flex-1 line-clamp-2" title={entry.description}>
        {entry.description}
      </span>
      <label className="flex items-center gap-2">
        Rate (R)
        <input
          type="number"
          min={0}
          step="0.01"
          autoFocus
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          aria-label={`Rate for ${entry.code}`}
          className="h-9 w-28 rounded-md border border-border bg-white px-3"
        />
      </label>
      <ActionButton type="submit" disabled={!valid} className="gp-button gp-button-yellow">
        Save
      </ActionButton>
      <button type="button" className="gp-button border" onClick={onCancel}>
        Cancel
      </button>
    </form>
  );
}
