import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ActionButton, ActionForm } from "@/components/action-feedback";
import API from "@/utils/api";
import { toast } from "sonner";
import type { TenantOut } from "@/types/tenant";
import { SearchSelect } from "@/components/ui/search-select";
import { useDisciplines } from "@/services/tariff";
export function PracticeSettings({
  tenant,
  hoursOnly = false,
}: {
  tenant: TenantOut;
  hoursOnly?: boolean;
}) {
  const cache = useQueryClient();
  const [form, setForm] = useState({
    name: tenant.name,
    address: tenant.address || "",
    province: tenant.province || "",
    hpcsa: tenant.hpcsa || "",
    bhf: tenant.bhf || "",
    vat: tenant.vat || "",
    companyProfile: tenant.companyProfile || "",
  });
  const [discipline, setDiscipline] = useState(tenant.bhfDiscipline || "");
  // null: never chosen, which the backend treats as on unless doctors already have their own profiles.
  const [doctorsShareBhf, setDoctorsShareBhf] = useState<boolean | null>(
    tenant.doctorsBillUnderPracticeBhf ?? null,
  );
  const disciplines = useDisciplines();
  const [hours, setHours] = useState(
    tenant.workingHours?.length === 7
      ? tenant.workingHours
      : [
          "monday",
          "tuesday",
          "wednesday",
          "thursday",
          "friday",
          "saturday",
          "sunday",
        ].map((key, i) => ({
          key,
          label: key[0].toUpperCase() + key.slice(1),
          short: key.slice(0, 3),
          enabled: i < 5,
          start: "08:00",
          end: "17:00",
        })),
  );
  return (
    <ActionForm
      className="portal-panel-enter md:col-span-2 space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!hoursOnly && !/^[0-9]{7}$/.test(form.bhf))
          throw new Error("BHF number must contain exactly 7 digits.");
        if (!hoursOnly && !discipline)
          throw new Error("Select the practice's BHF discipline.");
        if (hours.some((h) => h.enabled && h.start >= h.end))
          throw new Error("Closing time must be after opening time.");
        await API.patch(
          `/tenants/${tenant.id}/profile`,
          hoursOnly
            ? { workingHours: hours }
            : {
                ...form,
                bhfDiscipline: discipline,
                // Only sent once chosen, so an untouched setting stays as it is.
                ...(doctorsShareBhf === null
                  ? {}
                  : { doctorsBillUnderPracticeBhf: doctorsShareBhf }),
              },
        );
        await cache.invalidateQueries({ queryKey: ["tenants"] });
        toast.success("Practice settings saved.");
      }}
    >
      {hoursOnly ? (
        hours.map((h, index) => (
          <div className="flex flex-wrap items-center gap-3" key={h.key}>
            <label className="w-32 text-sm">
              <input
                type="checkbox"
                checked={h.enabled}
                onChange={(e) =>
                  setHours((v) =>
                    v.map((d, i) =>
                      i === index ? { ...d, enabled: e.target.checked } : d,
                    ),
                  )
                }
              />{" "}
              {h.label}
            </label>
            {(["start", "end"] as const).map((k) => (
              <input
                key={k}
                aria-label={`${h.label} ${k}`}
                type="time"
                value={h[k]}
                disabled={!h.enabled}
                onChange={(e) =>
                  setHours((v) =>
                    v.map((d, i) =>
                      i === index ? { ...d, [k]: e.target.value } : d,
                    ),
                  )
                }
                className="rounded border p-2"
              />
            ))}
          </div>
        ))
      ) : (
        <div className="space-y-6">
          <section>
            <SectionHeading
              title="Practice details"
              text="Used on sick notes and prescriptions, and for medical aid claims and membership checks."
            />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(Object.keys(form) as Array<keyof typeof form>).map((key) => (
                <label className="text-sm" key={key}>
                  {
                    {
                      name: "Practice name",
                      address: "Physical address",
                      province: "Province",
                      hpcsa: "HPCSA practice number",
                      bhf: "BHF number (required, 7 digits)",
                      vat: "VAT number",
                      companyProfile: "Practice description",
                    }[key]
                  }
                  <input
                    required={key === "name" || key === "bhf"}
                    pattern={key === "bhf" ? "[0-9]{7}" : undefined}
                    inputMode={key === "bhf" ? "numeric" : undefined}
                    maxLength={key === "bhf" ? 7 : undefined}
                    value={form[key]}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, [key]: e.target.value }))
                    }
                    className="mt-1 block w-full rounded-md border p-2"
                  />
                </label>
              ))}
            </div>
          </section>

          <section className="border-t border-border pt-6">
            <SectionHeading
              title="Discipline"
              text="As registered with the BHF, for example 014 General Medical Practice. Claims use this discipline's tariff codes, and diagnosis search shows its specialty's codes."
            />
            <label className="mt-3 block text-sm">
              BHF discipline (practice type)
              <SearchSelect
                value={discipline}
                onChange={(e) => setDiscipline(e.target.value)}
                aria-label="BHF discipline"
                searchPlaceholder="Search disciplines..."
                className="mt-1 block w-full rounded-md border p-2"
              >
                {!discipline && <option value="">Select a discipline</option>}
                {(disciplines.data ?? []).map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} {d.description}
                  </option>
                ))}
              </SearchSelect>
            </label>
          </section>

          <section className="border-t border-border pt-6">
            <SectionHeading
              title="Medical aid claims"
              text="Claims and membership checks always use the practice name, BHF and HPCSA numbers above."
            />
            <label className="mt-3 flex items-start gap-3 rounded-lg border border-border bg-surface p-3 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={doctorsShareBhf ?? true}
                onChange={(e) => setDoctorsShareBhf(e.target.checked)}
              />
              <span>
                <span className="font-medium">
                  Our doctors bill under the practice BHF number
                </span>
                <span className="mt-0.5 block text-[12px] text-muted-foreground">
                  Most practices do. Each doctor still uses their own HPCSA
                  number, from their profile. Untick this only if each doctor
                  has their own BHF number; Pulse support then adds those for
                  you.
                </span>
              </span>
            </label>
          </section>
        </div>
      )}
      <ActionButton type="submit" className="gp-button gp-button-yellow">
        Save changes
      </ActionButton>
    </ActionForm>
  );
}

function SectionHeading({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h3 className="text-[15px] font-semibold text-navy">{title}</h3>
      <p className="mt-0.5 text-[12.5px] text-muted-foreground">{text}</p>
    </div>
  );
}
