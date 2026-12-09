import { SearchSelect } from "@/components/ui/search-select";
import { ActionButton, ActionForm } from "@/components/action-feedback";
import { useMemo, useState } from "react";
import { format } from "date-fns";
import {
  Calendar,
  Clock,
  Stethoscope,
  User as UserIcon,
  MapPin,
  FileText,
} from "lucide-react";
import type { Appointment, AppointmentType } from "@/types/appointment";
import { useData } from "@/context/AppDataProvider";
import { matchesPatient } from "@/lib/patient-search";
import { useAuth } from "@/context/AuthContext";

interface Props {
  defaultDate?: Date;
  defaultPatientId?: string;
  existing?: Appointment;
  onCreated?: (a: Appointment) => void;
  onCancel?: () => void;
}

const TYPES: AppointmentType[] = [
  "Consultation",
  "Follow-up",
  "Procedure",
  "Telehealth",
  "Emergency",
  "Walk-in",
];
const ROOMS = ["Room 1", "Room 2", "Room 3", "Telehealth"];
const DURATIONS = [10, 15, 20, 30, 45, 60];

export function AppointmentForm({
  defaultDate,
  defaultPatientId,
  existing,
  onCreated,
  onCancel,
}: Props) {
  const { appointment, patient, user: users } = useData();
  const { user } = useAuth();
  const patients = useMemo(
    () =>
      patient.patients
        .slice()
        .sort((a, b) => a.lastName.localeCompare(b.lastName)),
    [patient.patients],
  );
  const gp = users.users.find(
    (item) => item.role === "owner" && item.tenantId === user?.tenantId,
  );
  const doctors = users.users.filter(
    (u) =>
      ["owner", "doctor"].includes(u.role) && u.tenantId === user?.tenantId,
  );
  const [chosenGp, setChosenGp] = useState(existing?.gp || "");
  const fallbackGp = gp
    ? `${gp.title} ${gp.firstName[0]}. ${gp.lastName}`
    : "Dr.";

  const gpName = chosenGp || fallbackGp;
  const initial = existing
    ? new Date(existing.start)
    : defaultDate || new Date();
  const [patientId, setPatientId] = useState<string>(
    existing?.patientId || defaultPatientId || patients[0]?.id || "",
  );
  const [type, setType] = useState<AppointmentType>(
    existing?.type || "Consultation",
  );
  const [date, setDate] = useState<string>(format(initial, "yyyy-MM-dd"));
  const [time, setTime] = useState<string>(format(initial, "HH:mm"));
  const [duration, setDuration] = useState<number>(
    existing
      ? Math.round(
          (Date.parse(existing.end) - Date.parse(existing.start)) / 60000,
        )
      : 20,
  );
  const [room, setRoom] = useState<string>(existing?.room || "Room 1");
  const [reason, setReason] = useState<string>(existing?.reason || "");
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const filtered = patients
    .filter((p) => matchesPatient(search, p))
    .slice(0, 50);
  const selectedPatient = patients.find((p) => p.id === patientId);
  // Keep a patient chosen from the diary selected even beyond the first 50 matches.
  const patientOptions =
    selectedPatient && !filtered.some((p) => p.id === selectedPatient.id)
      ? [selectedPatient, ...filtered]
      : filtered;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const p = patients.find((x) => x.id === patientId);
    if (!p) {
      setError("Please select a patient.");
      return;
    }
    if (!reason.trim()) {
      setError("Reason for visit is required.");
      return;
    }
    const start = new Date(`${date}T${time}:00`);
    if (isNaN(start.getTime())) {
      setError("Invalid date/time.");
      return;
    }
    const end = new Date(start.getTime() + duration * 60000);
    const payload = {
      patientId: p.id,
      patientName: `${p.firstName} ${p.lastName}`,
      type,
      start: start.toISOString(),
      end: end.toISOString(),
      status: "Booked" as const,
      reason: reason.trim(),
      room,
      gp: gpName,
      gpId:
        doctors.find(
          (d) =>
            `${d.title} ${d.firstName[0]}. ${d.lastName}` === gpName ||
            `${d.title} ${d.firstName} ${d.lastName}` === gpName,
        )?.id ||
        existing?.gpId ||
        user?.id,
    };
    const a = existing
      ? await appointment.updateAppointment(existing.id, {
          ...payload,
          status: existing.status,
        })
      : await appointment.createAppointment(payload);
    if (!a)
      throw new Error(
        "Could not reschedule the appointment. Check for booking conflicts.",
      );
    onCreated?.(a);
  };

  return (
    <ActionForm onSubmit={submit} className="space-y-5">
      <Section icon={<UserIcon className="h-4 w-4" />} title="Patient">
        <input
          aria-label="Search booking patients"
          placeholder="Search by surname or phone number…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
        />
        <SearchSelect
          disabled={!!existing}
          value={patientId}
          onChange={(e) => setPatientId(e.target.value)}
          className="mt-2 block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
        >
          <option value="">Select a patient</option>
          {patientOptions.map((p) => (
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
            · {selectedPatient.medicalAid} · {selectedPatient.medicalAidNumber}
          </div>
        )}
      </Section>

      <div className="grid grid-cols-2 gap-4">
        <Section icon={<Stethoscope className="h-4 w-4" />} title="Visit type">
          <SearchSelect
            value={type}
            onChange={(e) => setType(e.target.value as AppointmentType)}
            className="block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
          >
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </SearchSelect>
        </Section>
        <Section icon={<MapPin className="h-4 w-4" />} title="Room">
          <SearchSelect
            value={room}
            onChange={(e) => setRoom(e.target.value)}
            className="block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
          >
            {ROOMS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </SearchSelect>
        </Section>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Section icon={<Calendar className="h-4 w-4" />} title="Date">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
          />
        </Section>
        <Section icon={<Clock className="h-4 w-4" />} title="Start time">
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
          />
        </Section>
        <Section icon={<Clock className="h-4 w-4" />} title="Duration">
          <SearchSelect
            value={duration}
            onChange={(e) => setDuration(parseInt(e.target.value))}
            className="block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
          >
            {DURATIONS.map((d) => (
              <option key={d} value={d}>
                {d} min
              </option>
            ))}
          </SearchSelect>
        </Section>
      </div>

      <Section icon={<FileText className="h-4 w-4" />} title="Reason for visit">
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          placeholder="e.g. BP review, repeat script, flu symptoms"
          className="block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue"
        />
      </Section>

      <label className="block text-sm">
        Doctor
        <SearchSelect
          value={gpName}
          onChange={(e) => setChosenGp(e.target.value)}
          className="ml-3 rounded border p-2"
        >
          <option value={gpName}>{gpName}</option>
          {doctors.map((d) => {
            const name = `${d.title} ${d.firstName[0]}. ${d.lastName}`;
            return name === gpName ? null : (
              <option key={d.id} value={name}>
                {name}
              </option>
            );
          })}
        </SearchSelect>
      </label>
      <div className="rounded-md border border-border bg-surface px-3 py-2 text-[12px] text-muted-foreground">
        Will be booked with{" "}
        <span className="font-medium text-navy">{gpName}</span>.
      </div>

      {error && (
        <div className="rounded-md bg-[#FEE2E2] px-3 py-2 text-[12.5px] text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <ActionButton
            type="button"
            onClick={onCancel}
            className="rounded-md border border-border bg-white px-4 py-2 text-[13px] font-medium text-navy hover:bg-surface"
          >
            Cancel
          </ActionButton>
        )}
        <ActionButton
          type="submit"
          className="rounded-md bg-blue px-4 py-2 text-[13px] font-medium text-white hover:opacity-90"
        >
          {existing ? "Save rescheduled appointment" : "Schedule appointment"}
        </ActionButton>
      </div>
    </ActionForm>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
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
