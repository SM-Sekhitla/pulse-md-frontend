import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, HeartPulse, Loader2, Lock, Wallet } from "lucide-react";
import { createFileRoute, useParams } from "@/lib/router-compat";
import { SearchSelect } from "@/components/ui/search-select";
import { PulseLogo } from "@/components/brand";
import { cn } from "@/lib/utils";
import { patientRegistration, type SelfRegistration } from "@/services/patient-registration";
import { getApiErrorMessage } from "@/utils/api";

export const Route = createFileRoute("/register-patient/$token")({
  component: RegisterPatient,
});

type FormState = Omit<SelfRegistration, "gender"> & { gender: SelfRegistration["gender"] | "" };
type Errors = Partial<Record<keyof FormState, string>>;
type TextKey =
  | "firstName"
  | "lastName"
  | "dob"
  | "idNumber"
  | "phone"
  | "email"
  | "address"
  | "emergencyContactName"
  | "emergencyContactPhone"
  | "medicalAidNumber"
  | "dependantCode"
  | "mainMemberName";

const EMPTY: FormState = {
  title: "",
  firstName: "",
  lastName: "",
  dob: "",
  gender: "",
  idNumber: "",
  phone: "",
  email: "",
  address: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
  billingType: "private",
  medicalAidSchemeId: "",
  medicalAidPlan: "",
  medicalAidNumber: "",
  dependantCode: "",
  isMainMember: true,
  mainMemberName: "",
  relationshipToMain: "self",
  consent: false,
};

const STEPS = [
  { name: "About you", heading: "Tell us about you", hint: "Use your details as they appear on your ID or passport." },
  { name: "Contact", heading: "How can we reach you?", hint: "We use this for appointments and follow-ups." },
  { name: "Payment", heading: "How will you pay?", hint: "You can change this at reception." },
  { name: "Review", heading: "Check your details", hint: "Make sure everything is correct before you send it." },
];

const TITLES = ["Mr", "Mrs", "Ms", "Dr", "Prof"];
const RELATIONSHIPS = [
  { value: "spouse", label: "Spouse" },
  { value: "child", label: "Child" },
  { value: "parent", label: "Parent" },
  { value: "other", label: "Other" },
];

// 16px text on phones stops iOS from zooming in on focus.
const CONTROL =
  "block h-12 w-full min-w-0 scroll-mb-28 rounded-xl border border-border bg-white px-3.5 text-base text-navy outline-none transition placeholder:text-muted-foreground/60 focus:border-blue focus:ring-4 focus:ring-blue/15";

const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

/** Date of birth and gender from a valid 13 digit SA ID number, or null for passports and typos. */
function fromSaId(value: string): { dob: string; gender: "M" | "F" } | null {
  if (!/^\d{13}$/.test(value)) return null;
  const sum = [...value].reverse().reduce((total, char, i) => {
    const n = Number(char) * (i % 2 ? 2 : 1);
    return total + (n > 9 ? n - 9 : n);
  }, 0);
  if (sum % 10 !== 0) return null;
  const [yy, mm, dd] = [value.slice(0, 2), value.slice(2, 4), value.slice(4, 6)];
  const year = Number(yy) + (Number(yy) > new Date().getFullYear() % 100 ? 1900 : 2000);
  const dob = `${year}-${mm}-${dd}`;
  const date = new Date(`${dob}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dob || dob > today()) return null;
  return { dob, gender: Number(value.slice(6, 10)) >= 5000 ? "M" : "F" };
}

function validate(step: number, form: FormState): Errors {
  const errors: Errors = {};
  const text = (key: TextKey) => form[key].trim();
  if (step === 0) {
    if (text("idNumber").length < 4) errors.idNumber = "Enter your SA ID or passport number.";
    if (!text("firstName")) errors.firstName = "Enter your first name.";
    if (!text("lastName")) errors.lastName = "Enter your surname.";
    if (!form.dob) errors.dob = "Enter your date of birth.";
    else if (form.dob < "1900-01-01" || form.dob > today()) errors.dob = "Enter a real date of birth.";
    if (!form.gender) errors.gender = "Choose a gender.";
  }
  if (step === 1) {
    if (text("phone").length < 7) errors.phone = "Enter a mobile number we can reach you on.";
    if (text("email") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text("email")))
      errors.email = "Check the email address.";
  }
  if (step === 2 && form.billingType === "medical_aid") {
    if (!form.medicalAidSchemeId) errors.medicalAidSchemeId = "Choose your medical aid scheme.";
    if (!text("medicalAidNumber")) errors.medicalAidNumber = "Enter your member number.";
    if (!form.isMainMember && !text("mainMemberName")) errors.mainMemberName = "Enter the main member's name.";
  }
  if (step === 3 && !form.consent) errors.consent = "Please give consent to continue.";
  return errors;
}

function ErrorText({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-1.5 text-[13px] text-danger">
      {children}
    </p>
  );
}

const Optional = () => <span className="ml-1.5 text-xs font-normal text-muted-foreground">Optional</span>;

/** A short set of choices shown as buttons, so there is nothing to open. */
function Choices({
  label,
  options,
  value,
  onChange,
  columns,
  error,
  optional,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  columns: string;
  error?: string;
  optional?: boolean;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-navy">
        {label}
        {optional && <Optional />}
      </legend>
      <div className={cn("grid gap-2", columns)}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            aria-invalid={error ? true : undefined}
            onClick={() => onChange(optional && value === o.value ? "" : o.value)}
            className={cn(
              "h-11 rounded-xl border text-sm font-medium transition focus-visible:ring-4 focus-visible:ring-blue/15",
              value === o.value
                ? "border-blue bg-blue-tint text-blue"
                : "border-border bg-white text-navy hover:border-blue/40",
              error && "border-danger",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
    </fieldset>
  );
}

function RegisterPatient() {
  const { token = "" } = useParams<{ token: string }>();
  const { data, isLoading, error: loadError } = useQuery({
    queryKey: ["public-patient-registration", token],
    queryFn: () => patientRegistration.getForm(token),
    retry: false,
  });
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // The step lives in the URL so the phone's back gesture goes back a step instead of losing the form.
  // Never show a step past the first one that is still incomplete (for example after a reload).
  const requested = Math.min(Math.max(Number(params.get("step")) || 1, 1), STEPS.length) - 1;
  const incomplete = [0, 1, 2].find((i) => Object.keys(validate(i, form)).length > 0);
  const step = Math.min(requested, incomplete ?? STEPS.length - 1);
  const last = step === STEPS.length - 1;

  const goTo = (next: number, replace = false) => {
    setErrors({});
    setError(null);
    setParams(next === 0 ? {} : { step: String(next + 1) }, { replace });
  };

  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  // Take the patient to the first field that needs attention.
  useEffect(() => {
    if (Object.keys(errors).length === 0) return;
    const field = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [errors]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const setIdNumber = (value: string) => {
    const found = fromSaId(value.replace(/\s/g, ""));
    set("idNumber", value);
    if (found) {
      set("dob", found.dob);
      set("gender", found.gender);
    }
  };

  const medical = form.billingType === "medical_aid";
  const scheme = data?.schemes.find((s) => s.id === form.medicalAidSchemeId);
  const plans = scheme?.plans ?? [];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate(step, form);
    if (Object.keys(found).length > 0) return setErrors(found);
    if (!last) return goTo(step + 1);
    if (!form.gender) return;
    setError(null);
    setSending(true);
    try {
      await patientRegistration.submit(token, { ...form, gender: form.gender });
      setForm(EMPTY);
      goTo(0, true);
      setDone(true);
      window.scrollTo(0, 0);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const input = (
    key: TextKey,
    label: string,
    { optional, note, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { optional?: boolean; note?: string } = {},
  ) => (
    <div className="min-w-0">
      <label className="block text-sm font-medium text-navy">
        {label}
        {optional && <Optional />}
        <input
          {...props}
          value={form[key]}
          onChange={(e) => (key === "idNumber" ? setIdNumber(e.target.value) : set(key, e.target.value))}
          aria-invalid={errors[key] ? true : undefined}
          className={cn(
            CONTROL,
            "mt-1.5 font-normal",
            // iOS gives date inputs their own width and centres the value.
            props.type === "date" && "appearance-none [&::-webkit-date-and-time-value]:text-left",
            errors[key] && "border-danger focus:border-danger focus:ring-danger/15",
          )}
        />
      </label>
      {note && !errors[key] && <p className="mt-1.5 text-[13px] text-muted-foreground">{note}</p>}
      <ErrorText>{errors[key]}</ErrorText>
    </div>
  );

  const summary = [
    {
      step: 0,
      rows: [
        ["Name", [form.title, form.firstName, form.lastName].filter(Boolean).join(" ")],
        ["ID or passport", form.idNumber],
        ["Date of birth", form.dob && new Date(`${form.dob}T00:00:00`).toLocaleDateString("en-ZA", { dateStyle: "long" })],
        ["Gender", form.gender === "F" ? "Female" : "Male"],
      ],
    },
    {
      step: 1,
      rows: [
        ["Mobile", form.phone],
        ["Email", form.email],
        ["Address", form.address],
        ["Emergency contact", [form.emergencyContactName, form.emergencyContactPhone].filter(Boolean).join(", ")],
      ],
    },
    {
      step: 2,
      rows: medical
        ? [
            ["Payment", "Medical aid"],
            ["Scheme", scheme?.name ?? ""],
            ["Plan", form.medicalAidPlan],
            ["Member number", form.medicalAidNumber],
            ["Dependant code", form.dependantCode],
            [
              "Main member",
              form.isMainMember
                ? "I am the main member"
                : `${form.mainMemberName} (${RELATIONSHIPS.find((r) => r.value === form.relationshipToMain)?.label})`,
            ],
          ]
        : [["Payment", "Private (cash or card)"]],
    },
  ];

  return (
    <main className="min-h-screen bg-gradient-to-b from-blue-tint to-surface to-40% px-4 pt-6 sm:py-10">
      <div className="mx-auto max-w-lg">
        <header className="mb-6 flex flex-col items-center text-center">
          {data?.logoDataUrl ? (
            <img src={data.logoDataUrl} alt="" className="mb-3 max-h-14 w-auto" />
          ) : (
            <div className="mb-3">
              <PulseLogo />
            </div>
          )}
          {data && (
            <>
              <h1 className="text-lg font-semibold text-navy">{data.practiceName}</h1>
              <p className="text-sm text-muted-foreground">New patient registration</p>
            </>
          )}
        </header>

        {isLoading && <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />}
        {loadError && (
          <p className="pulse-card p-6 text-center text-sm text-navy">{getApiErrorMessage(loadError)}</p>
        )}

        {data && done && (
          <div className="pulse-card mb-8 rounded-2xl p-8 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-success/10">
              <CheckCircle2 className="h-9 w-9 text-success" />
            </div>
            <p className="text-lg font-semibold text-navy">Thank you, your details were received.</p>
            <p className="mt-1 text-sm text-muted-foreground">Please let reception know you have registered.</p>
            <button
              type="button"
              className="mt-6 h-11 w-full rounded-xl border border-border text-sm font-semibold text-navy hover:bg-surface"
              onClick={() => setDone(false)}
            >
              Register another person
            </button>
          </div>
        )}

        {data && !done && (
          <form ref={formRef} onSubmit={submit} noValidate>
            <nav aria-label="Progress" className="mb-4">
              <ol className="grid grid-cols-4 gap-2">
                {STEPS.map((s, i) => (
                  <li key={s.name}>
                    <button
                      type="button"
                      disabled={i >= step || sending}
                      onClick={() => goTo(i)}
                      aria-current={i === step ? "step" : undefined}
                      className="block w-full py-1 text-left"
                    >
                      <span className={cn("block h-1.5 rounded-full transition-colors", i <= step ? "bg-blue" : "bg-border")} />
                      <span
                        className={cn(
                          "mt-1.5 flex items-center gap-1 text-xs font-medium",
                          i === step ? "text-navy" : "text-muted-foreground",
                        )}
                      >
                        {i < step && <Check className="h-3 w-3 text-blue" />}
                        {s.name}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>

            <section
              key={step}
              className="pulse-card animate-in fade-in slide-in-from-right-4 space-y-5 rounded-2xl p-5 shadow-sm duration-300 motion-reduce:animate-none sm:p-7"
            >
              <div>
                <p className="label-caps">
                  Step {step + 1} of {STEPS.length}
                </p>
                <h2 ref={headingRef} tabIndex={-1} className="mt-1 text-xl font-semibold text-navy outline-none">
                  {STEPS[step].heading}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">{STEPS[step].hint}</p>
              </div>

              {step === 0 && (
                <>
                  {input("idNumber", "SA ID or passport number", {
                    maxLength: 30,
                    autoCapitalize: "characters",
                    autoCorrect: "off",
                    note: "An SA ID fills in your date of birth and gender.",
                  })}
                  <Choices
                    label="Title"
                    optional
                    columns="grid-cols-5"
                    options={TITLES.map((t) => ({ value: t, label: t }))}
                    value={form.title}
                    onChange={(v) => set("title", v)}
                  />
                  <div className="grid gap-5 sm:grid-cols-2">
                    {input("firstName", "First name", { maxLength: 80, autoComplete: "given-name" })}
                    {input("lastName", "Surname", { maxLength: 80, autoComplete: "family-name" })}
                  </div>
                  {input("dob", "Date of birth", { type: "date", min: "1900-01-01", max: today(), autoComplete: "bday" })}
                  <Choices
                    label="Gender"
                    columns="grid-cols-2"
                    options={[
                      { value: "F", label: "Female" },
                      { value: "M", label: "Male" },
                    ]}
                    value={form.gender}
                    onChange={(v) => set("gender", v as FormState["gender"])}
                    error={errors.gender}
                  />
                </>
              )}

              {step === 1 && (
                <>
                  {input("phone", "Mobile number", { type: "tel", maxLength: 30, autoComplete: "tel" })}
                  {input("email", "Email", { optional: true, type: "email", autoComplete: "email" })}
                  {input("address", "Home address", { optional: true, maxLength: 300, autoComplete: "street-address" })}
                  <div className="space-y-4 rounded-xl bg-surface p-4">
                    <p className="text-sm font-semibold text-navy">
                      Emergency contact
                      <Optional />
                    </p>
                    {input("emergencyContactName", "Their name", { maxLength: 120 })}
                    {input("emergencyContactPhone", "Their phone number", { type: "tel", maxLength: 30 })}
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    {(
                      [
                        { value: "private", label: "Private", hint: "Cash or card", Icon: Wallet },
                        { value: "medical_aid", label: "Medical aid", hint: "Claim from your scheme", Icon: HeartPulse },
                      ] as const
                    ).map(({ value, label, hint, Icon }) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={form.billingType === value}
                        onClick={() => set("billingType", value)}
                        className={cn(
                          "flex flex-col items-start rounded-xl border p-4 text-left transition focus-visible:ring-4 focus-visible:ring-blue/15",
                          form.billingType === value
                            ? "border-blue bg-blue-tint ring-1 ring-blue"
                            : "border-border bg-white hover:border-blue/40",
                        )}
                      >
                        <Icon className={cn("mb-3 h-6 w-6", form.billingType === value ? "text-blue" : "text-muted-foreground")} />
                        <span className="text-sm font-semibold text-navy">{label}</span>
                        <span className="text-xs text-muted-foreground">{hint}</span>
                      </button>
                    ))}
                  </div>

                  {medical && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-navy">
                          Medical aid scheme
                          <SearchSelect
                            aria-label="Medical aid scheme"
                            value={form.medicalAidSchemeId || ""}
                            onChange={(e) => {
                              set("medicalAidSchemeId", e.target.value);
                              set("medicalAidPlan", "");
                            }}
                            className={cn(CONTROL, "mt-1.5 text-base font-normal", errors.medicalAidSchemeId && "border-danger")}
                          >
                            <option value="">Select scheme</option>
                            {data.schemes.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </SearchSelect>
                        </label>
                        <ErrorText>{errors.medicalAidSchemeId}</ErrorText>
                      </div>
                      {plans.length > 0 && (
                        <label className="block text-sm font-medium text-navy">
                          Plan
                          <Optional />
                          <SearchSelect
                            aria-label="Plan"
                            value={form.medicalAidPlan}
                            onChange={(e) => set("medicalAidPlan", e.target.value)}
                            className={cn(CONTROL, "mt-1.5 text-base font-normal")}
                          >
                            <option value="">Select plan</option>
                            {plans.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </SearchSelect>
                        </label>
                      )}
                      {input("medicalAidNumber", "Member number", { maxLength: 40 })}
                      {input("dependantCode", "Dependant code", {
                        optional: true,
                        maxLength: 3,
                        inputMode: "numeric",
                        note: "The number next to your name on your medical aid card.",
                      })}
                      <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border p-4 text-sm font-medium text-navy">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-blue"
                          checked={form.isMainMember}
                          onChange={(e) => {
                            set("isMainMember", e.target.checked);
                            set("relationshipToMain", e.target.checked ? "self" : "spouse");
                          }}
                        />
                        I am the main member
                      </label>
                      {!form.isMainMember && (
                        <>
                          {input("mainMemberName", "Main member full name", { maxLength: 160 })}
                          <Choices
                            label="Your relationship to them"
                            columns="grid-cols-2 sm:grid-cols-4"
                            options={RELATIONSHIPS}
                            value={form.relationshipToMain}
                            onChange={(v) => set("relationshipToMain", v as FormState["relationshipToMain"])}
                          />
                        </>
                      )}
                    </>
                  )}
                </>
              )}

              {last && (
                <>
                  {summary.map((group) => (
                    <div key={group.step} className="rounded-xl border border-border">
                      <div className="flex items-center justify-between border-b border-border px-4 py-2">
                        <h3 className="text-sm font-semibold text-navy">{STEPS[group.step].name}</h3>
                        <button
                          type="button"
                          disabled={sending}
                          onClick={() => goTo(group.step)}
                          aria-label={`Edit ${STEPS[group.step].name}`}
                          className="-mr-2 px-2 py-1 text-sm font-semibold text-blue hover:underline"
                        >
                          Edit
                        </button>
                      </div>
                      <dl className="space-y-2 px-4 py-3 text-sm">
                        {group.rows
                          .filter(([, value]) => value)
                          .map(([label, value]) => (
                            <div key={label} className="flex justify-between gap-4">
                              <dt className="shrink-0 text-muted-foreground">{label}</dt>
                              <dd className="min-w-0 break-words text-right font-medium text-navy">{value}</dd>
                            </div>
                          ))}
                      </dl>
                    </div>
                  ))}
                  <div>
                    <label
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm text-navy",
                        errors.consent ? "border-danger" : form.consent ? "border-blue bg-blue-tint" : "border-border",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 h-5 w-5 shrink-0 accent-blue"
                        checked={form.consent}
                        aria-invalid={errors.consent ? true : undefined}
                        onChange={(e) => set("consent", e.target.checked)}
                      />
                      <span>
                        I consent to {data.practiceName} collecting, processing and storing my personal information in
                        accordance with POPIA. If I am registering someone else, I have the authority to do so.
                      </span>
                    </label>
                    <ErrorText>{errors.consent}</ErrorText>
                  </div>
                </>
              )}
            </section>

            {error && (
              <div role="alert" className="mt-4 rounded-xl bg-[#FEE2E2] px-4 py-3 text-sm text-[#991B1B]">
                {error}
              </div>
            )}

            <div className="sticky bottom-0 z-10 -mx-4 mt-4 border-t border-border bg-surface/90 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:backdrop-blur-none">
              <div className="flex gap-3">
                {step > 0 && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => goTo(step - 1)}
                    className="flex h-12 items-center gap-1.5 rounded-xl border border-border bg-white px-5 text-sm font-semibold text-navy disabled:opacity-60"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </button>
                )}
                <button
                  type="submit"
                  disabled={sending}
                  className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue text-sm font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-60"
                >
                  {sending && <Loader2 className="h-4 w-4 animate-spin" />}
                  {last ? (sending ? "Sending..." : "Submit registration") : "Continue"}
                  {!last && <ArrowRight className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <p className="flex items-center justify-center gap-1.5 py-4 text-xs text-muted-foreground">
              <Lock className="h-3 w-3" />
              Your details go only to {data.practiceName}.
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
