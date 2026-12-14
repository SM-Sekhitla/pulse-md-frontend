import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Loader2 } from "lucide-react";
import { createFileRoute, useParams } from "@/lib/router-compat";
import { SearchSelect } from "@/components/ui/search-select";
import { PulseLogo } from "@/components/brand";
import { patientRegistration, type SelfRegistration } from "@/services/patient-registration";
import { getApiErrorMessage } from "@/utils/api";

export const Route = createFileRoute("/register-patient/$token")({
  component: RegisterPatient,
});

const EMPTY: SelfRegistration = {
  title: "",
  firstName: "",
  lastName: "",
  dob: "",
  gender: "F",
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

const INPUT = "mt-1 block w-full rounded-md border border-border bg-white px-3 py-2 text-base outline-none focus:border-blue sm:text-sm";

function RegisterPatient() {
  const { token = "" } = useParams<{ token: string }>();
  const { data, isLoading, error: loadError } = useQuery({
    queryKey: ["public-patient-registration", token],
    queryFn: () => patientRegistration.getForm(token),
    retry: false,
  });
  const [form, setForm] = useState<SelfRegistration>(EMPTY);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof SelfRegistration>(key: K, value: SelfRegistration[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const medical = form.billingType === "medical_aid";
  const plans = data?.schemes.find((s) => s.id === form.medicalAidSchemeId)?.plans ?? [];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (medical && !form.medicalAidSchemeId) return setError("Choose your medical aid scheme.");
    setSending(true);
    try {
      await patientRegistration.submit(token, form);
      setForm(EMPTY);
      setDone(true);
      window.scrollTo(0, 0);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const input = (
    key: "firstName" | "lastName" | "idNumber" | "phone" | "email" | "address" | "emergencyContactName" | "emergencyContactPhone" | "medicalAidNumber" | "dependantCode" | "mainMemberName" | "dob",
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label className="block text-sm font-medium text-navy">
      {label}
      <input {...props} value={form[key]} onChange={(e) => set(key, e.target.value)} className={INPUT} />
    </label>
  );

  return (
    <main className="min-h-screen bg-surface px-4 py-8">
      <div className="mx-auto max-w-xl">
        <header className="mb-6 text-center">
          {data?.logoDataUrl ? (
            <img src={data.logoDataUrl} alt="" className="mx-auto mb-3 max-h-16 w-auto" />
          ) : (
            <div className="mb-3 flex justify-center">
              <PulseLogo />
            </div>
          )}
          {data && (
            <>
              <h1 className="text-xl font-semibold text-navy">{data.practiceName}</h1>
              <p className="text-sm text-muted-foreground">New patient registration</p>
            </>
          )}
        </header>

        {isLoading && <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />}
        {loadError && (
          <p className="pulse-card p-6 text-center text-sm text-navy">{getApiErrorMessage(loadError)}</p>
        )}

        {data && done && (
          <div className="pulse-card p-8 text-center">
            <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-success" />
            <p className="font-semibold text-navy">Thank you, your details were received.</p>
            <p className="mt-1 text-sm text-muted-foreground">Please let reception know you have registered.</p>
            <button type="button" className="mt-4 text-sm text-blue hover:underline" onClick={() => setDone(false)}>
              Register another person
            </button>
          </div>
        )}

        {data && !done && (
          <form onSubmit={submit} className="space-y-5">
            <section className="pulse-card space-y-4 p-5">
              <h2 className="text-sm font-semibold text-navy">Personal details</h2>
              <label className="block text-sm font-medium text-navy">
                Title
                <SearchSelect value={form.title} onChange={(e) => set("title", e.target.value)} className={INPUT}>
                  <option value="">Select title</option>
                  {["Mr", "Mrs", "Ms", "Dr", "Prof"].map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </SearchSelect>
              </label>
              {input("firstName", "First name", { required: true, maxLength: 80, autoComplete: "given-name" })}
              {input("lastName", "Surname", { required: true, maxLength: 80, autoComplete: "family-name" })}
              {input("dob", "Date of birth", {
                required: true,
                type: "date",
                min: "1900-01-01",
                max: new Date().toISOString().slice(0, 10),
              })}
              <label className="block text-sm font-medium text-navy">
                Gender
                <SearchSelect
                  value={form.gender}
                  onChange={(e) => set("gender", e.target.value as SelfRegistration["gender"])}
                  className={INPUT}
                >
                  <option value="F">Female</option>
                  <option value="M">Male</option>
                </SearchSelect>
              </label>
              {input("idNumber", "SA ID or passport number", { required: true, minLength: 4, maxLength: 30 })}
            </section>

            <section className="pulse-card space-y-4 p-5">
              <h2 className="text-sm font-semibold text-navy">Contact</h2>
              {input("phone", "Mobile number", { required: true, type: "tel", minLength: 7, maxLength: 30, autoComplete: "tel" })}
              {input("email", "Email (optional)", { type: "email", autoComplete: "email" })}
              {input("address", "Home address (optional)", { maxLength: 300, autoComplete: "street-address" })}
              {input("emergencyContactName", "Emergency contact name (optional)", { maxLength: 120 })}
              {input("emergencyContactPhone", "Emergency contact phone (optional)", { type: "tel", maxLength: 30 })}
            </section>

            <section className="pulse-card space-y-4 p-5">
              <h2 className="text-sm font-semibold text-navy">Payment</h2>
              <label className="block text-sm font-medium text-navy">
                How will you pay?
                <SearchSelect
                  value={form.billingType}
                  onChange={(e) => set("billingType", e.target.value as SelfRegistration["billingType"])}
                  className={INPUT}
                >
                  <option value="private">Private (cash or card)</option>
                  <option value="medical_aid">Medical aid</option>
                </SearchSelect>
              </label>
              {medical && (
                <>
                  <label className="block text-sm font-medium text-navy">
                    Medical aid scheme
                    <SearchSelect
                      value={form.medicalAidSchemeId || ""}
                      onChange={(e) => {
                        set("medicalAidSchemeId", e.target.value);
                        set("medicalAidPlan", "");
                      }}
                      className={INPUT}
                    >
                      <option value="">Select scheme</option>
                      {data.schemes.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </SearchSelect>
                  </label>
                  {plans.length > 0 && (
                    <label className="block text-sm font-medium text-navy">
                      Plan (optional)
                      <SearchSelect
                        value={form.medicalAidPlan}
                        onChange={(e) => set("medicalAidPlan", e.target.value)}
                        className={INPUT}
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
                  {input("medicalAidNumber", "Member number", { required: true, maxLength: 40 })}
                  {input("dependantCode", "Dependant code (optional)", { maxLength: 3 })}
                  <label className="flex items-center gap-2 text-sm text-navy">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-blue"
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
                      {input("mainMemberName", "Main member full name", { required: true, maxLength: 160 })}
                      <label className="block text-sm font-medium text-navy">
                        Relationship to main member
                        <SearchSelect
                          value={form.relationshipToMain}
                          onChange={(e) =>
                            set("relationshipToMain", e.target.value as SelfRegistration["relationshipToMain"])
                          }
                          className={INPUT}
                        >
                          <option value="spouse">Spouse</option>
                          <option value="child">Child</option>
                          <option value="parent">Parent</option>
                          <option value="other">Other dependant</option>
                        </SearchSelect>
                      </label>
                    </>
                  )}
                </>
              )}
            </section>

            <label className="pulse-card flex items-start gap-2 p-5 text-sm text-navy">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 shrink-0 accent-blue"
                required
                checked={form.consent}
                onChange={(e) => set("consent", e.target.checked)}
              />
              <span>
                I consent to {data.practiceName} collecting, processing and storing my personal information in
                accordance with POPIA. If I am registering someone else, I have the authority to do so.
              </span>
            </label>

            {error && <div className="rounded-md bg-[#FEE2E2] px-3 py-2 text-sm text-[#991B1B]">{error}</div>}
            <button
              type="submit"
              disabled={sending}
              className="w-full rounded-md bg-blue px-5 py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              {sending ? "Sending..." : "Register"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
