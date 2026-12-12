import { NewPrescription } from "@/routes/prescriptions.new";
import { NewSickNote } from "@/routes/sick-notes.new";
import { useModuleAccess } from "@/hooks/use-module-access";
import { useData } from "@/context/AppDataProvider";
import { toast } from "sonner";
import { useEffect, useRef, useState } from "react";
import {
  createFileRoute,
  Link,
  useParams,
  useNavigate,
} from "@/lib/router-compat";
import { useQueryClient } from "@tanstack/react-query";
import { Clock, Save, CheckCircle } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ActionButton } from "@/components/action-feedback";
import { VoiceNotes } from "@/components/voice-notes";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import API, { getApiErrorMessage } from "@/utils/api";
import "./consultation.css";

export const Route = createFileRoute("/appointments/$id/consultation")({
  component: ConsultationRoute,
});
function ConsultationRoute() {
  const { id } = useParams<{ id: string }>();
  return <Consultation key={id} id={id} />;
}
type Content = {
  history: string;
  examination: string;
  assessment: string;
  plan: string;
  transcript: string;
};
type Session = Content & {
  addenda?: Array<{ id: string; text: string; at: string; actorEmail: string }>;
  revision: number;
  startedAt: string;
  endedAt: string | null;
  savedAt: string;
};
type Data = {
  appointment: {
    id: string;
    patientName: string;
    patientId: string;
    reason: string;
    status: string;
  };
  consultation: Session | null;
};
const empty: Content = {
  history: "",
  examination: "",
  assessment: "",
  plan: "",
  transcript: "",
};
const fields = ["history", "examination", "assessment", "plan"] as const;
const labels = {
  history: "History / subjective",
  examination: "Examination / objective",
  assessment: "Assessment",
  plan: "Plan & follow-up",
};
function content(session: Session): Content {
  return Object.fromEntries(
    [...fields, "transcript"].map((k) => [
      k,
      session[k as keyof Content] || "",
    ]),
  ) as Content;
}
function Consultation({ id }: { id: string }) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const { prescription, sicknote } = useData();
  const canPrescribe = useModuleAccess("prescriptions");
  const canIssueNote = useModuleAccess("sick_notes");
  const [documentForm, setDocumentForm] = useState<
    "prescription" | "sicknote" | null
  >(null);
  const [data, setData] = useState<Data | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [notes, setNotes] = useState<Content>(empty);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [autosaving, setAutosaving] = useState(false);
  const [autosavePaused, setAutosavePaused] = useState(false);
  const [addendum, setAddendum] = useState("");
  const latestNotes = useRef(notes);
  latestNotes.current = notes;
  const [recording, setRecording] = useState(false);
  const [confirm, setConfirm] = useState(false);
  // The server refuses to complete a consultation with no clinical notes at all.
  const hasNotes = fields.some((field) => notes[field].trim());
  const [loading, setLoading] = useState(true);
  const dirty = session && JSON.stringify(notes) !== saved;
  const guarded = useRef(false);
  guarded.current = Boolean(
    dirty || recording || documentForm || addendum.trim(),
  );
  useEffect(() => {
    let live = true;
    API.get<Data>(`/appointments/${id}/consultation`)
      .then(({ data }) => {
        if (!live) return;
        setData(data);
        setSession(data.consultation);
        if (data.consultation) {
          const n = content(data.consultation);
          setNotes(n);
          setSaved(JSON.stringify(n));
        }
      })
      .catch((e) => live && setError(getApiErrorMessage(e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [id]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (guarded.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const link = (event: MouseEvent) => {
      if (!guarded.current) return;
      const target =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (
        target &&
        !target.hasAttribute("download") &&
        !window.confirm(
          "Leave this consultation? Unsaved text and audio will be lost, and recording will stop.",
        )
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", leave);
    document.addEventListener("click", link, true);
    return () => {
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("click", link, true);
    };
  }, []);
  const accept = (s: Session) => {
    setSession(s);
    const n = content(s);
    setNotes(n);
    setSaved(JSON.stringify(n));
    setError("");
  };
  const start = async () => {
    setBusy(true);
    try {
      accept(
        (await API.post<Session>(`/appointments/${id}/consultation/start`))
          .data,
      );
      await cache.invalidateQueries({ queryKey: ["appointments"] });
    } catch (e) {
      setError(getApiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const save = async (complete = false, automatic = false) => {
    if (!session || !data) return;
    setBusy(true);
    setAutosaving(automatic);
    setError("");
    try {
      const payload = { ...notes, revision: session.revision };
      const response = complete
        ? await API.post<Session>(
            `/appointments/${id}/consultation/complete`,
            payload,
          )
        : await API.put<Session>(`/appointments/${id}/consultation`, payload);
      setSession(response.data);
      setSaved(JSON.stringify(content(response.data)));
      setAutosavePaused(false);
      setConfirm(false);
      if (complete) {
        await cache.invalidateQueries({ queryKey: ["appointments"] });
        guarded.current = false;
        toast.success("Consultation completed. Notes saved successfully.");
        navigate({
          to: "/patients/$id",
          params: { id: data.appointment.patientId },
        });
      }
    } catch (e) {
      setError(getApiErrorMessage(e));
      if (automatic) setAutosavePaused(true);
    } finally {
      setBusy(false);
      setAutosaving(false);
    }
  };
  useEffect(() => {
    if (
      !dirty ||
      busy ||
      recording ||
      !session ||
      session.endedAt ||
      autosavePaused
    )
      return;
    const timer = setTimeout(() => {
      void save(false, true);
    }, 1500);
    return () => clearTimeout(timer);
  }, [notes, saved, busy, recording, session, autosavePaused]);
  const elapsed = session
    ? Math.max(
        0,
        Math.floor(
          ((session.endedAt ? Date.parse(session.endedAt) : now) -
            Date.parse(session.startedAt)) /
            1000,
        ),
      )
    : 0;
  const timer = `${Math.floor(elapsed / 3600)
    .toString()
    .padStart(2, "0")}:${Math.floor((elapsed / 60) % 60)
    .toString()
    .padStart(2, "0")}:${(elapsed % 60).toString().padStart(2, "0")}`;
  const locked = (busy && !autosaving) || Boolean(session?.endedAt);
  return (
    <AppShell title="Clinical consultation">
      <div className="consult-page">
        {loading ? (
          <p role="status">Loading consultation…</p>
        ) : (
          <>
            {error && (
              <div className="consult-error" role="alert">
                {error}
              </div>
            )}
            {data && (
              <>
                <header className="consult-header">
                  <div>
                    <p className="gp-eyebrow">PATIENT CONSULTATION</p>
                    <h2>{data.appointment.patientName}</h2>
                    <p>{data.appointment.reason}</p>
                    <Link
                      to={`/patients/${data.appointment.patientId}`}
                      className="gp-inline-link"
                    >
                      Open patient record
                    </Link>
                  </div>
                  <div className="consult-clock">
                    <Clock size={19} />
                    <strong aria-label="Consultation elapsed time">
                      {timer}
                    </strong>
                    <span>
                      {session?.endedAt
                        ? "Completed"
                        : session
                          ? "Consultation in progress"
                          : "Not started"}
                    </span>
                  </div>
                </header>
                {!session ? (
                  <div className="pulse-card p-8">
                    <h3 className="text-lg font-semibold">Ready to begin?</h3>
                    <p className="my-3 text-sm text-muted-foreground">
                      Starting records the consultation time and marks the
                      appointment as in progress.
                    </p>
                    <ActionButton
                      className="gp-button gp-button-yellow"
                      disabled={
                        busy ||
                        ["Completed", "Cancelled", "No-show"].includes(
                          data.appointment.status,
                        )
                      }
                      onClick={start}
                    >
                      Start appointment
                    </ActionButton>
                  </div>
                ) : (
                  <>
                    <div className="consult-savebar">
                      <span role="status">
                        {busy
                          ? "Saving…"
                          : dirty
                            ? "Unsaved changes"
                            : `Saved ${new Date(session.savedAt).toLocaleTimeString("en-ZA")}`}
                      </span>
                      <div className="flex flex-wrap gap-3">
                        <ActionButton
                          className="gp-button"
                          disabled={locked || recording || !dirty}
                          onClick={() => save()}
                        >
                          <Save size={15} /> Save notes
                        </ActionButton>
                        <ActionButton
                          className="gp-button gp-button-yellow"
                          disabled={
                            locked || recording || !!documentForm || !hasNotes
                          }
                          title={
                            hasNotes
                              ? undefined
                              : "Add notes to at least one section first"
                          }
                          onClick={() => setConfirm(true)}
                        >
                          <CheckCircle size={15} /> Complete appointment
                        </ActionButton>
                      </div>
                    </div>
                    {(canPrescribe || canIssueNote) && (
                      <section
                        className="pulse-card my-5 p-5"
                        aria-label="Patient documents"
                      >
                        <h3 className="text-lg font-semibold text-navy">
                          Prescriptions & sick notes
                        </h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Issue documents for {data.appointment.patientName}{" "}
                          without leaving this consultation. Your notes and
                          timer stay open.
                        </p>
                        {!documentForm && (
                          <div className="mt-4 flex flex-wrap gap-3">
                            {canPrescribe && (
                              <ActionButton
                                disabled={busy}
                                onClick={() => setDocumentForm("prescription")}
                                className="gp-button gp-button-yellow"
                              >
                                Create prescription
                              </ActionButton>
                            )}
                            {canIssueNote && (
                              <ActionButton
                                disabled={busy}
                                onClick={() => setDocumentForm("sicknote")}
                                className="gp-button border border-border"
                              >
                                Create sick note
                              </ActionButton>
                            )}
                          </div>
                        )}
                        {documentForm === "prescription" && (
                          <div className="mt-4">
                            <NewPrescription
                              embedded
                              patientId={data.appointment.patientId}
                              appointmentId={id}
                              onCancel={() => {
                                if (
                                  window.confirm(
                                    "Discard this prescription draft?",
                                  )
                                )
                                  setDocumentForm(null);
                              }}
                              onCreated={() => {
                                setDocumentForm(null);
                                toast.success(
                                  "Prescription issued for this patient. Your consultation is still open.",
                                );
                              }}
                            />
                          </div>
                        )}
                        {documentForm === "sicknote" && (
                          <div className="mt-4">
                            <NewSickNote
                              embedded
                              patientId={data.appointment.patientId}
                              appointmentId={id}
                              onCancel={() => {
                                if (
                                  window.confirm(
                                    "Discard this sick note draft?",
                                  )
                                )
                                  setDocumentForm(null);
                              }}
                              onCreated={() => {
                                setDocumentForm(null);
                                toast.success(
                                  "Sick note issued for this patient. Your consultation is still open.",
                                );
                              }}
                            />
                          </div>
                        )}
                        <div
                          className="mt-4 space-y-2"
                          aria-label="Documents issued in this appointment"
                        >
                          {prescription.prescriptions
                            .filter(
                              (d) =>
                                d.appointmentId === id &&
                                d.patientId === data.appointment.patientId,
                            )
                            .map((d) => (
                              <p key={d.id} className="text-sm text-navy">
                                Prescription issued ·{" "}
                                {new Date(d.issuedAt).toLocaleDateString(
                                  "en-ZA",
                                )}{" "}
                                · {d.items.map((i) => i.drug).join(", ")}
                              </p>
                            ))}
                          {sicknote.sickNotes
                            .filter(
                              (d) =>
                                d.appointmentId === id &&
                                d.patientId === data.appointment.patientId,
                            )
                            .map((d) => (
                              <p key={d.id} className="text-sm text-navy">
                                Sick note issued · {d.fromDate.slice(0, 10)} to{" "}
                                {d.toDate.slice(0, 10)}
                              </p>
                            ))}
                        </div>
                      </section>
                    )}
                    {session.endedAt && (
                      <section className="pulse-card my-4 p-5">
                        <h3 className="font-semibold">Consultation addenda</h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Original notes stay read-only. Corrections are dated
                          and attributed to the author.
                        </p>
                        {session.addenda?.map((a) => (
                          <div key={a.id} className="mt-3 border-t pt-3">
                            <p className="whitespace-pre-wrap text-sm">
                              {a.text}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {new Date(a.at).toLocaleString("en-ZA")} ·{" "}
                              {a.actorEmail}
                            </p>
                          </div>
                        ))}
                        <label className="mt-4 block text-sm">
                          New addendum
                          <textarea
                            rows={3}
                            value={addendum}
                            onChange={(e) => setAddendum(e.target.value)}
                            className="mt-1 block w-full rounded border p-2"
                          />
                        </label>
                        <ActionButton
                          disabled={!addendum.trim()}
                          className="gp-button gp-button-yellow mt-3"
                          onClick={async () => {
                            const response = await API.post<Session>(
                              `/appointments/${id}/consultation/addenda`,
                              { text: addendum },
                            );
                            setSession(response.data);
                            setAddendum("");
                            toast.success("Addendum recorded.");
                          }}
                        >
                          Record addendum
                        </ActionButton>
                      </section>
                    )}
                    <div className="consult-columns">
                      <section className="consult-notes">
                        <p
                          className={`text-[12.5px] ${hasNotes ? "text-muted-foreground" : "text-red-700"}`}
                          role="note"
                        >
                          <span aria-hidden="true">* </span>
                          Fill in at least one section below to complete the
                          appointment.
                        </p>
                        {fields.map((field) => (
                          <label key={field}>
                            {labels[field]}
                            <span
                              className="ml-0.5 text-red-600"
                              aria-hidden="true"
                            >
                              *
                            </span>
                            <textarea
                              aria-required={!hasNotes}
                              rows={6}
                              value={notes[field]}
                              maxLength={30000}
                              disabled={locked}
                              onChange={(e) =>
                                setNotes((n) => ({
                                  ...n,
                                  [field]: e.target.value,
                                }))
                              }
                              placeholder={`Type ${field} notes, or insert a reviewed voice transcript.`}
                            />
                          </label>
                        ))}
                      </section>
                      <VoiceNotes
                        patientId={data.appointment.patientId}
                        appointmentId={id}
                        value={notes.transcript}
                        disabled={locked}
                        onRecording={setRecording}
                        onChange={(transcript) =>
                          setNotes((n) => ({ ...n, transcript }))
                        }
                        onAppend={(text) =>
                          setNotes((n) => ({
                            ...n,
                            transcript: [n.transcript, text]
                              .filter(Boolean)
                              .join("\n"),
                          }))
                        }
                        onInsert={(section) =>
                          setNotes((n) => ({
                            ...n,
                            [section]: [
                              n[section as keyof Content],
                              n.transcript,
                            ]
                              .filter(Boolean)
                              .join("\n\n"),
                            transcript: "",
                          }))
                        }
                      />
                    </div>
                    <Dialog open={confirm} onOpenChange={setConfirm}>
                      <DialogContent>
                        <DialogTitle>Complete consultation?</DialogTitle>
                        <DialogDescription>
                          This saves the current notes, stops the timer and
                          marks the appointment complete. Review clinical
                          details first; completed notes are read-only.
                        </DialogDescription>
                        <ActionButton
                          className="gp-button gp-button-yellow"
                          disabled={busy}
                          onClick={() => save(true)}
                        >
                          Save & complete
                        </ActionButton>
                      </DialogContent>
                    </Dialog>
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
