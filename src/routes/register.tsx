import { SearchSelect } from "@/components/ui/search-select";
import { AddressAutocomplete } from "@/components/address-autocomplete";
import { ActionButton } from "@/components/action-feedback";
import { createFileRoute, Link, useNavigate } from "@/lib/router-compat";
import { useState, type ReactNode } from "react";
import { PulseLogo } from "@/components/brand";
import type { Plan } from "@/types/tenant";
import {
  ArrowRight,
  ArrowLeft,
  Stethoscope,
  ClipboardCheck,
  Building2,
  Check,
} from "lucide-react";
import API, { getApiErrorMessage } from "@/utils/api";
import "./register.css";
import { toast } from "sonner";
import { SA_PROVINCES } from "@/lib/sa-suburbs";
import { useDisciplines } from "@/services/tariff";

export const Route = createFileRoute("/register")({ component: RegisterPage });

const STEP_DESCRIPTIONS = [
  "Your practice details",
  "Introduce your practitioner",
  "Find the right fit",
];
const STEP_ICONS = [Building2, Stethoscope, ClipboardCheck];

const STEPS = ["Practice", "Profile", "Plan"];
const PLANS = ["Starter", "Growth", "Enterprise"] as Plan[];
const TITLES = ["Dr", "Prof", "Mr", "Ms", "Mrs"];
const PLAN_DETAILS: Record<
  Plan,
  { price: string; blurb: string; features: string[] }
> = {
  Starter: {
    price: "R799",
    blurb: "For a solo GP getting the basics live.",
    features: ["Online bookings", "Patient records", "Daily scheduling"],
  },
  Growth: {
    price: "R1,799",
    blurb: "For practices ready to automate the front desk.",
    features: ["Everything in Starter", "Billing & inventory", "Reports"],
  },
  Enterprise: {
    price: "Custom",
    blurb: "For multi-provider or high-volume practices.",
    features: ["Custom modules", "Priority support", "Advanced controls"],
  },
};

function RegisterPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    practiceName: "",
    address: "",
    province: "",
    hpcsa: "",
    bhf: "",
    bhfDiscipline: "",
    vat: "",
    title: "Dr",
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    plan: "Growth" as Plan,
  });
  const set = (k: keyof typeof form) => (v: string) =>
    setForm((f) => ({ ...f, [k]: v }));
  const [submitting, setSubmitting] = useState(false);

  const validateStep = () => {
    if (step === 0) {
      if (!form.practiceName.trim()) return "Enter the practice name.";
      if (!/^[0-9]{7}$/.test(form.bhf))
        return "Enter a BHF number containing exactly 7 digits.";
      if (!form.bhfDiscipline) return "Select your practice discipline.";
      if (!form.hpcsa.trim()) return "Enter the HPCSA practice number.";
      if (!form.address.trim()) return "Enter the physical address.";
      if (!form.province) return "Select a province.";
    }
    if (step === 1) {
      if (!form.firstName.trim()) return "Enter the GP's first name.";
      if (!form.lastName.trim()) return "Enter the GP's last name.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
        return "Enter a valid email address.";
      }
      if (!form.phone.trim()) return "Enter a phone number.";
    }
    if (step === 2 && !form.plan) return "Choose a plan.";
    return "";
  };

  const next = async () => {
    if (submitting) return;
    const validationError = validateStep();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError("");

    if (step < STEPS.length - 1) {
      setStep(step + 1);
    } else {
      setSubmitting(true);
      try {
        await API.post(
          "/onboarding",
          {
            ...form,
            address: form.address.trim(),
            practiceName: form.practiceName.trim(),
            hpcsa: form.hpcsa.trim(),
            bhf: form.bhf,
            bhfDiscipline: form.bhfDiscipline,
            vat: form.vat.trim() || null,
            email: form.email.trim().toLowerCase(),
            phone: form.phone.trim(),
          },
          {
            headers: {
              "Idempotency-Key": crypto.randomUUID(),
            },
          },
        );
        navigate({ to: "/pending" });
      } catch (err: any) {
        const message = getApiErrorMessage(err);
        setError(message);
        toast.error(message);
      } finally {
        setSubmitting(false);
      }
    }
  };
  const back = () => {
    if (step > 0 && !submitting) {
      setError("");
      setStep(step - 1);
    }
  };
  const continueLabel =
    step === STEPS.length - 1 ? "Submit application" : "Continue";

  return (
    <div className="register-page">
      <header className="register-header">
        <Link to="/" className="register-logo" aria-label="PulseMD home">
          <PulseLogo />
        </Link>
        <Link to="/" className="register-home">
          <ArrowLeft size={15} /> Back to home
        </Link>
      </header>
      <main className="register-layout">
        <aside className="register-aside">
          <div className="register-eyebrow">
            <span /> YOUR PRACTICE. CONNECTED.
          </div>
          <h1>
            A better day
            <br />
            for your <em>practice.</em>
          </h1>
          <p className="register-intro">
            Bring your patients, appointments and everyday practice essentials
            together. Let’s get you set up.
          </p>
          <nav aria-label="Registration progress">
            <ol className="register-steps">
              {STEPS.map((name, index) => {
                const Icon = STEP_ICONS[index];
                return (
                  <li
                    key={name}
                    className={
                      index === step
                        ? "is-current"
                        : index < step
                          ? "is-complete"
                          : ""
                    }
                    aria-current={index === step ? "step" : undefined}
                  >
                    <span className="register-step-icon">
                      {index < step ? <Check size={18} /> : <Icon size={18} />}
                    </span>
                    <span>
                      <strong>{name}</strong>
                      <small>{STEP_DESCRIPTIONS[index]}</small>
                    </span>
                    <span className="register-step-number">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </li>
                );
              })}
            </ol>
          </nav>
          <div className="register-aside-note">
            <ClipboardCheck size={20} />
            <p>
              <strong>A little setup. A simpler working day.</strong>
              <span>
                Submit your details for review. We’ll email you with the next
                steps.
              </span>
            </p>
          </div>
        </aside>
        <div className="register-workspace">
          <div className="register-progress-heading">
            <span>PRACTICE REGISTRATION</span>
            <span>
              Step {step + 1} of {STEPS.length}
            </span>
          </div>
          <div
            className="register-progress"
            role="progressbar"
            aria-label="Registration progress"
            aria-valuemin={0}
            aria-valuemax={STEPS.length}
            aria-valuenow={step + 1}
          >
            <span style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
          </div>
          <div className="register-card" aria-busy={submitting}>
            <div className="register-step-caption">
              {String(step + 1).padStart(2, "0")} / {STEPS[step]}
            </div>
            {step === 0 && (
              <Section
                title="Tell us about your practice"
                sub="Add the details patients will use to find and recognise your practice."
              >
                <Grid>
                  <Input
                    label="Practice name"
                    value={form.practiceName}
                    onChange={set("practiceName")}
                  />
                  <Input
                    label="HPCSA practice number"
                    value={form.hpcsa}
                    onChange={set("hpcsa")}
                  />
                  <Input
                    label="BHF number (required, 7 digits)"
                    maxLength={7}
                    required
                    pattern="[0-9]{7}"
                    inputMode="numeric"
                    value={form.bhf}
                    onChange={set("bhf")}
                  />
                  <DisciplineInput
                    value={form.bhfDiscipline}
                    onChange={set("bhfDiscipline")}
                  />
                  <AddressAutocomplete
                    value={form.address}
                    province={form.province}
                    onChange={set("address")}
                    onSelect={(address, province) =>
                      setForm((current) => ({
                        ...current,
                        address,
                        province: province || current.province,
                      }))
                    }
                  />
                  <SelectInput
                    label="Province"
                    value={form.province}
                    onChange={set("province")}
                    placeholder="Select province"
                    options={SA_PROVINCES}
                  />
                  <Input
                    label="VAT number (optional)"
                    value={form.vat}
                    onChange={set("vat")}
                  />
                </Grid>
              </Section>
            )}
            {step === 1 && (
              <Section
                title="GP profile"
                sub="Primary practitioner for this account."
              >
                <Grid>
                  <SelectInput
                    label="Title"
                    value={form.title}
                    onChange={set("title")}
                    options={TITLES}
                  />
                  <Input
                    label="First name"
                    value={form.firstName}
                    onChange={set("firstName")}
                  />
                  <Input
                    label="Last name"
                    value={form.lastName}
                    onChange={set("lastName")}
                  />
                  <Input
                    label="Email"
                    value={form.email}
                    onChange={set("email")}
                    type="email"
                  />
                  <Input
                    label="Phone"
                    value={form.phone}
                    onChange={set("phone")}
                  />
                </Grid>
              </Section>
            )}
            {step === 2 && (
              <Section
                title="Choose your plan"
                sub="Start with a 30-day free trial. No credit card required."
              >
                <div className="mt-2 grid gap-4 md:grid-cols-3">
                  {PLANS.map((p) => (
                    <ActionButton
                      key={p}
                      type="button"
                      onClick={() => set("plan")(p)}
                      aria-pressed={form.plan === p}
                      className={`register-plan ${form.plan === p ? "is-selected" : ""}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-[13px] font-semibold text-navy">
                          {p}
                        </div>
                        {form.plan === p && (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue text-white">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="mt-2 text-[24px] font-bold text-navy">
                        {PLAN_DETAILS[p].price}
                        <span className="text-[12px] font-normal text-muted-foreground">
                          {p === "Enterprise" ? "" : "/mo"}
                        </span>
                      </div>
                      <p className="mt-2 min-h-10 text-[12.5px] text-muted-foreground">
                        {PLAN_DETAILS[p].blurb}
                      </p>
                      <div className="mt-4 space-y-2">
                        {PLAN_DETAILS[p].features.map((feature) => (
                          <div
                            key={feature}
                            className="flex items-center gap-2 text-[12.5px] text-navy"
                          >
                            <Check className="h-3.5 w-3.5 text-blue" />
                            {feature}
                          </div>
                        ))}
                      </div>
                    </ActionButton>
                  ))}
                </div>
              </Section>
            )}

            {error && (
              <div
                role="alert"
                className="mt-6 rounded-md border border-destructive/25 bg-destructive/5 px-3 py-2 text-[13px] text-destructive"
              >
                {error}
              </div>
            )}

            <div className="register-actions">
              <ActionButton
                onClick={back}
                disabled={step === 0 || submitting}
                className="rounded-md px-4 py-2 text-[13px] font-medium text-muted-foreground disabled:opacity-30 hover:text-navy"
              >
                Back
              </ActionButton>
              <ActionButton
                onClick={next}
                disabled={submitting}
                className="register-continue"
              >
                {submitting ? "Submitting..." : continueLabel}
                <ArrowRight className="h-4 w-4" />
              </ActionButton>
            </div>
          </div>
          <p className="register-review-note">
            Your application will be reviewed before your practice is activated.
          </p>
        </div>
      </main>
      <footer className="register-footer">
        <span>© {new Date().getFullYear()} PulseMD</span>
        <span>Practice intelligence, delivered.</span>
      </footer>
    </div>
  );
}

function Section({
  title,
  sub,
  children,
}: {
  title: string;
  sub: string;
  children: ReactNode;
}) {
  return (
    <div className="register-section">
      <h2 className="text-[20px] font-semibold text-navy">{title}</h2>
      <p className="mt-1 text-[13.5px] text-muted-foreground">{sub}</p>
      <div className="mt-6">{children}</div>
    </div>
  );
}
function Grid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 md:grid-cols-2">{children}</div>;
}
function Input({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  maxLength,
  required,
  pattern,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  maxLength?: number;
  required?: boolean;
  pattern?: string;
  inputMode?: "numeric";
}) {
  return (
    <label className="block">
      <span className="text-[12.5px] font-medium text-navy">{label}</span>
      <input
        required={required}
        pattern={pattern}
        inputMode={inputMode}
        maxLength={maxLength}
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 block w-full rounded-md border border-border bg-white px-3 py-2.5 text-[13.5px] outline-none focus:border-blue"
      />
    </label>
  );
}

/** The practice's BHF discipline: decides which tariff and ICD-10 codes it works with. */
function DisciplineInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const disciplines = useDisciplines();
  return (
    <label className="block">
      <span className="text-[12.5px] font-medium text-navy">
        Practice discipline
      </span>
      <SearchSelect
        aria-label="Practice discipline"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        searchPlaceholder="Search, e.g. 014 or general"
        className="mt-1.5 block w-full rounded-md border border-border bg-white px-3 py-2.5 text-[13.5px] outline-none focus:border-blue"
      >
        <option value="">
          {disciplines.isPending
            ? "Loading disciplines..."
            : disciplines.isError
              ? "Disciplines could not be loaded"
              : "Select your discipline"}
        </option>
        {(disciplines.data ?? []).map((d) => (
          <option key={d.code} value={d.code}>
            {d.code} {d.description}
          </option>
        ))}
      </SearchSelect>
      <span className="mt-1 block text-[11.5px] text-muted-foreground">
        From your BHF registration. Claims use the tariff and diagnosis codes
        of this discipline.
      </span>
    </label>
  );
}

function SelectInput({
  label,
  value,
  onChange,
  options,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly string[];
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="text-[12.5px] font-medium text-navy">{label}</span>
      <SearchSelect
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 block w-full rounded-md border border-border bg-white px-3 py-2.5 text-[13.5px] outline-none focus:border-blue"
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </SearchSelect>
    </label>
  );
}
