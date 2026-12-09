import { SearchSelect } from "@/components/ui/search-select";
import { useSignaturePin } from "@/components/signature-pin";
import { SearchableSelect } from "@/components/searchable-select";
import { ICD10_CODES } from "@/lib/medical-aid";
import { ActionButton, ActionForm } from "@/components/action-feedback";
import { createFileRoute, useNavigate } from "@/lib/router-compat";
import { useMemo, useState } from "react";
import { differenceInCalendarDays, format } from "date-fns";
import {
  User as UserIcon,
  FileText,
  Stethoscope,
  ShieldCheck,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/AppDataProvider";
import { useCurrentTenant } from "@/hooks/use-current-tenant";

export const Route = createFileRoute("/sick-notes/new")({
  component: NewSickNote,
});

export function NewSickNote({
  patientId: fixedPatientId,
  appointmentId: fixedAppointmentId,
  embedded = false,
  onCreated,
  onCancel,
}: {
  patientId?: string;
  appointmentId?: string;
  embedded?: boolean;
  onCreated?: (document: { id: string }) => void;
  onCancel?: () => void;
} = {}) {
  const navigate = useNavigate();
  const sourcePatientId = new URLSearchParams(window.location.search).get(
    "patientId",
  );
  const cancelDestination = sourcePatientId
    ? `/patients/${encodeURIComponent(sourcePatientId)}`
    : "/sick-notes";
  const { user: me } = useAuth();
  const { appointment, user, patient, sicknote } = useData();
  const tenant = useCurrentTenant();

  const allUsers = user.users;
  const patients = useMemo(
    () =>
      patient.patients
        .slice()
        .sort((a, b) => a.lastName.localeCompare(b.lastName)),
    [patient.patients],
  );
  const owner = allUsers.find(
    (u) => u.role === "owner" && u.tenantId === tenant?.id,
  );
  const clinician = me?.role === "doctor" ? me : owner;
  const gpName = clinician
    ? `${clinician.title} ${clinician.firstName} ${clinician.lastName}`
    : me
      ? `${me.title} ${me.firstName} ${me.lastName}`
      : "Dr. M. Naidoo";
  const hpcsa = clinician?.hpcsa || tenant?.hpcsa || "";

  const today = format(new Date(), "yyyy-MM-dd");
  const [search, setSearch] = useState("");
  const [patientId, setPatientId] = useState(
    fixedPatientId ||
      new URLSearchParams(window.location.search).get("patientId") ||
      "",
  );
  const [appointmentId, setAppointmentId] = useState(fixedAppointmentId || "");
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [reason, setReason] = useState("");
  const [icd10, setIcd10] = useState("");
  const [recommendation, setRecommendation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const signing = useSignaturePin(setError);

  const filtered = patients
    .filter((p) =>
      `${p.firstName} ${p.lastName}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    )
    .filter((p, index) => index < 50 || p.id === patientId);
  const selectedPatient = patients.find((p) => p.id === patientId);
  const apptOptions = selectedPatient
    ? appointment.appointments.filter(
        (item) => item.patientId === selectedPatient.id,
      )
    : [];
  const days = (() => {
    try {
      return differenceInCalendarDays(new Date(toDate), new Date(fromDate)) + 1;
    } catch {
      return 0;
    }
  })();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (
      icd10.trim() &&
      !/^[A-Z][0-9][0-9A-Z](\.[0-9A-Z]{1,4})?$/.test(icd10.trim().toUpperCase())
    ) {
      setError(
        "Select an ICD-10 code or enter a code such as J02.9, without its description.",
      );
      return;
    }
    if (!selectedPatient) {
      setError("Please select a patient.");
      return;
    }
    if (!reason.trim()) {
      setError("Reason is required.");
      return;
    }
    if (new Date(toDate) < new Date(fromDate)) {
      setError("End date must be on or after start date.");
      return;
    }
    if (!tenant) {
      setError("Practice context is still loading. Please try again.");
      return;
    }
    await signing.authorize(async (signaturePin) => {
      const note = await sicknote.createSickNote({
        signaturePin,
        tenantId: tenant.id,
        patientId: selectedPatient.id,
        patientName: `${selectedPatient.firstName} ${selectedPatient.lastName}`,
        appointmentId: appointmentId || undefined,
        gpName,
        hpcsa,
        fromDate,
        toDate,
        reason: reason.trim(),
        icd10: icd10.trim() || undefined,
        recommendation: recommendation.trim() || undefined,
      });
      if (onCreated) onCreated(note);
      else navigate({ to: "/sick-notes/$id", params: { id: note.id } });
    });
  };

  const body = (
    <>
      <ActionForm onSubmit={submit} className="mx-auto max-w-[820px] space-y-5">
        <div className="pulse-card p-6">
          <h2 className="text-[16px] font-semibold text-navy">
            Issue a sick note
          </h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Select a patient, link an appointment if relevant, and capture the
            period of incapacity.
          </p>

          <div className="mt-5 space-y-5">
            <Section icon={<UserIcon className="h-4 w-4" />} title="Patient">
              <input
                disabled={!!fixedPatientId}
                placeholder="Search patients by name…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
              />
              <SearchSelect
                disabled={!!fixedPatientId}
                value={patientId}
                onChange={(e) => {
                  setPatientId(e.target.value);
                  setAppointmentId("");
                }}
                className="mt-2 block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
              >
                <option value="">Select a patient</option>
                {filtered.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.lastName}, {p.firstName} · {p.medicalAid}
                  </option>
                ))}
              </SearchSelect>
              {selectedPatient && (
                <div className="mt-2 rounded-md border border-border bg-surface px-3 py-1.5 text-[12px] text-muted-foreground">
                  Selected:{" "}
                  <span className="font-medium text-navy">
                    {selectedPatient.firstName} {selectedPatient.lastName}
                  </span>{" "}
                  · DOB {selectedPatient.dob}
                </div>
              )}
            </Section>

            {selectedPatient && (
              <Section
                icon={<Stethoscope className="h-4 w-4" />}
                title="Link to appointment (optional)"
              >
                <SearchSelect
                  disabled={!!fixedAppointmentId}
                  value={appointmentId}
                  onChange={(e) => setAppointmentId(e.target.value)}
                  className="block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
                >
                  <option value="">No linked appointment</option>
                  {apptOptions.map((a) => (
                    <option key={a.id} value={a.id}>
                      {format(new Date(a.start), "d MMM yyyy, HH:mm")} ·{" "}
                      {a.type} · {a.reason}
                    </option>
                  ))}
                </SearchSelect>
              </Section>
            )}

            <div className="grid grid-cols-3 gap-4">
              <Section title="From">
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
                />
              </Section>
              <Section title="To">
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
                />
              </Section>
              <Section title="Total days">
                <div className="rounded-md border border-border bg-surface px-3 py-2 text-[13px] text-navy">
                  {days > 0 ? `${days} day${days > 1 ? "s" : ""}` : "-"}
                </div>
              </Section>
            </div>

            <Section title="Reason / diagnosis">
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Acute viral illness"
                className="block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
              />
            </Section>

            <div className="grid grid-cols-2 gap-4">
              <Section title="ICD-10 code">
                <SearchableSelect
                  label="ICD-10 code"
                  value={icd10}
                  onChange={setIcd10}
                  allowCustom
                  className="w-full"
                  options={ICD10_CODES.map((item) => ({
                    value: item.code,
                    label: `${item.code} - ${item.description}`,
                  }))}
                />
              </Section>
              <Section title="Recommendation (optional)">
                <input
                  value={recommendation}
                  onChange={(e) => setRecommendation(e.target.value)}
                  placeholder="e.g. Bed rest, hydration"
                  className="block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
                />
              </Section>
            </div>

            <div className="rounded-md border border-border bg-surface px-3 py-2 text-[12px] text-muted-foreground">
              <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-teal" />
              On issue, a unique 12-character security code is generated and
              embedded in a QR on the printed note. Employers scan it to verify
              the note's authenticity, issue date and validity.
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-md bg-[#FEE2E2] px-3 py-2 text-[12.5px] text-[#991B1B]"
              >
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <ActionButton
                type="button"
                onClick={() =>
                  onCancel ? onCancel() : navigate({ to: cancelDestination })
                }
                className="rounded-md border border-border bg-white px-4 py-2 text-[13px] font-medium text-navy hover:bg-surface"
              >
                Cancel
              </ActionButton>
              <ActionButton
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-md bg-blue px-4 py-2 text-[13px] font-medium text-white hover:opacity-90"
              >
                <FileText className="h-4 w-4" /> Issue sick note
              </ActionButton>
            </div>
          </div>
        </div>
      </ActionForm>
      {signing.dialog}
    </>
  );
  return embedded ? body : <AppShell title="New sick note">{body}</AppShell>;
}

function Section({
  icon,
  title,
  children,
}: {
  icon?: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-muted-foreground">
        {icon}
        <span>{title}</span>
      </div>
      {children}
    </div>
  );
}
