import { SearchSelect } from "@/components/ui/search-select";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Link2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ActionButton, ActionForm } from "@/components/action-feedback";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/context/AuthContext";
import { ImpersonatePracticeButton } from "@/components/impersonate-practice-dialog";
import { useData } from "@/context/AppDataProvider";
import { useSearchParams } from "react-router-dom";
import type { MedicalAidScheme } from "@/lib/medical-aid";
import { getApiErrorMessage } from "@/utils/api";
import {
  medilinkService,
  type MedilinkConfig,
  type MedilinkProvider,
  type MedilinkSettings as Settings,
} from "@/services/medilink";

const input =
  "mt-1 block w-full rounded-md border border-border bg-white p-2 text-sm";

export function AdminMedilinkSettings() {
  const { user } = useAuth();
  const { tenant } = useData();
  const [params] = useSearchParams();
  const [tenantId, setTenantId] = useState(params.get("practiceId") || "");
  if (user?.role !== "super-admin") return null;
  return (
    <section className="pulse-card p-6 space-y-5">
      <div>
        <div className="label-caps">Integrations</div>
        <h2 className="text-lg font-semibold">Medilink administration</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          PulseMD uses one Medilink vendor account for every practice. Check it
          here, then switch claims on for each practice below.
        </p>
      </div>
      <PlatformConnection />
      <details className="rounded-xl border p-5">
        <summary className="cursor-pointer font-semibold">
          Practice claims &amp; membership setup
        </summary>
        <label className="mt-4 block text-sm">
          Practice
          <SearchSelect
            className={input}
            value={tenantId}
            onChange={(e) => setTenantId(e.target.value)}
          >
            <option value="">Select a practice</option>
            {tenant.tenants.map((practice) => (
              <option key={practice.id} value={practice.id}>
                {practice.name}
              </option>
            ))}
          </SearchSelect>
        </label>
        {tenantId && tenant.tenants.some((p) => p.id === tenantId) ? (
          <>
            <div className="mt-3">
              <ImpersonatePracticeButton
                practice={tenant.tenants.find((p) => p.id === tenantId)!}
                landing="/claims"
                label="Open Claims as this practice's owner"
              />
            </div>
            <MedilinkSettings key={tenantId} tenantId={tenantId} />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Select a practice only when setting up membership queries or claims.
          </p>
        )}
      </details>
    </section>
  );
}

function PlatformConnection() {
  const query = useQuery({
    queryKey: ["admin-medilink-platform-status"],
    queryFn: medilinkService.platformStatus,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [results, setResults] = useState<
    Record<string, { ok: boolean; message: string } | undefined>
  >({});
  const [testing, setTesting] = useState<string | null>(null);
  if (query.isPending) return <p role="status">Checking vendor account…</p>;
  if (query.isError)
    return (
      <div role="alert" className="space-y-3 text-sm">
        <p>{getApiErrorMessage(query.error)}</p>
        <ActionButton
          type="button"
          className="gp-button border"
          onClick={async () => {
            await query.refetch();
          }}
        >
          Retry setup check
        </ActionButton>
      </div>
    );
  const status = query.data;
  const accounts = status.accounts ?? [];
  return (
    <section className="rounded-xl border bg-surface p-5 space-y-4">
      <div>
        <div className="label-caps">Vendor account</div>
        <h3 className="mt-1 text-lg font-semibold">
          Medilink account for PulseMD
        </h3>
        <p className="mt-2 text-sm text-muted-foreground">
          One client ID, username and password issued to PulseMD. It serves
          every practice and is set in the backend environment, so it is never
          shown or stored here.
        </p>
      </div>
      {status.serverIssue && (
        <p role="status" className="text-sm text-amber-800">
          {status.serverIssue}
        </p>
      )}
      {!status.authenticationEnabled && (
        <p role="status" className="text-sm text-amber-800">
          Set MEDILINK_SANDBOX_AUTH_ENABLED=true on the backend and restart it.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {accounts.map((account) => {
          const result = results[account.environment];
          const blocker =
            !account.usable ||
            !account.configured ||
            !status.authenticationEnabled;
          return (
            <div
              key={account.environment}
              className="rounded-lg border bg-white p-4 text-sm space-y-2"
            >
              <div className="flex items-center justify-between">
                <p className="font-semibold capitalize">
                  {account.environment === "sandbox" ? "Sandbox (dev)" : "Live"}
                </p>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${account.configured ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}
                >
                  {account.configured ? "Configured" : "Not set"}
                </span>
              </div>
              <p className="text-muted-foreground">
                {account.configured
                  ? `Client ID ${account.clientId}, username ${account.usernameHint}`
                  : account.issue ||
                    `Set MEDILINK_${account.environment.toUpperCase()}_CLIENT_ID, _USERNAME and _PASSWORD on the backend.`}
              </p>
              {account.usable ? (
                <ActionButton
                  type="button"
                  className="gp-button border"
                  disabled={blocker || testing !== null}
                  onClick={async () => {
                    setTesting(account.environment);
                    setResults((r) => ({ ...r, [account.environment]: undefined }));
                    try {
                      const response = await medilinkService.testPlatform(
                        account.environment,
                      );
                      setResults((r) => ({
                        ...r,
                        [account.environment]: { ok: true, message: response.message },
                      }));
                      toast.success("Token received.");
                    } catch (error) {
                      setResults((r) => ({
                        ...r,
                        [account.environment]: {
                          ok: false,
                          message: getApiErrorMessage(error),
                        },
                      }));
                      throw error;
                    } finally {
                      setTesting(null);
                    }
                  }}
                >
                  {testing === account.environment
                    ? "Requesting token…"
                    : "Test connection"}
                </ActionButton>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Not in use yet. Live sending is not enabled in this release.
                </p>
              )}
              {result && (
                <p
                  role={result.ok ? "status" : "alert"}
                  className={`text-sm ${result.ok ? "text-green-800" : "text-red-700"}`}
                >
                  {result.ok ? "Token received. " : "Token request failed. "}
                  {result.message}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        A test requests an access token only. No patient data or claims are
        sent. The token stays on the backend.
      </p>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">
          Setup help
        </summary>
        <p className="mt-2">
          In the backend environment set MEDILINK_SANDBOX_CLIENT_ID,
          MEDILINK_SANDBOX_USERNAME and MEDILINK_SANDBOX_PASSWORD (and the
          MEDILINK_LIVE_ equivalents when live is enabled), plus
          MEDILINK_SANDBOX_AUTH_ENABLED=true and MEDILINK_CLAIMS_ENABLED=true.
          Restart the backend after changing its environment.
        </p>
      </details>
    </section>
  );
}

function MedilinkSettings({ tenantId }: { tenantId: string }) {
  const { user } = useAuth();
  const allowed = user?.role === "super-admin" && Boolean(tenantId);
  const query = useQuery({
    queryKey: ["admin-medilink-settings", tenantId],
    queryFn: () => medilinkService.settings(tenantId),
    enabled: allowed,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const providers = useQuery({
    queryKey: ["admin-medilink-providers", tenantId],
    queryFn: () => medilinkService.providers(tenantId),
    enabled: allowed,
    retry: false,
  });
  const schemes = useQuery({
    queryKey: ["admin-medilink-schemes", tenantId],
    queryFn: () => medilinkService.schemes(tenantId),
    enabled: allowed,
    retry: false,
  });
  if (!allowed)
    return (
      <p className="text-sm">
        Integration administration requires a super-admin account.
      </p>
    );
  if (query.isPending) return <p role="status">Loading Medilink settings…</p>;
  const error = query.error;
  if (error)
    return (
      <div role="alert" className="space-y-3 text-sm">
        <p>{getApiErrorMessage(error)}</p>
        <ActionButton
          type="button"
          className="gp-button border"
          onClick={async () => {
            await Promise.all([
              query.refetch(),
              providers.refetch(),
              schemes.refetch(),
            ]);
          }}
        >
          Retry
        </ActionButton>
      </div>
    );
  if (!query.data) return null;
  return (
    <SettingsForm
      key={`${tenantId}:${query.data.revision}`}
      settings={query.data}
      providers={providers.data || []}
      schemes={schemes.data || []}
      tenantId={tenantId}
      cataloguesLoading={providers.isPending || schemes.isPending}
      catalogueError={Boolean(providers.error || schemes.error)}
    />
  );
}

function configOnly(settings: Settings): MedilinkConfig {
  return {
    revision: settings.revision,
    environment: settings.environment,
    wireVersion: settings.wireVersion,
    membershipLookupEnabled: settings.membershipLookupEnabled,
    claimsEnabled: settings.claimsEnabled,
    supplierName: settings.supplierName,
    supplierBhf: settings.supplierBhf,
    supplierHpcsa: settings.supplierHpcsa,
    placeOfService: settings.placeOfService,
    treatingProviders: settings.treatingProviders,
    schemeMappings: settings.schemeMappings,
  };
}

function SettingsForm({
  settings,
  providers,
  schemes,
  tenantId,
  cataloguesLoading,
  catalogueError,
}: {
  settings: Settings;
  providers: MedilinkProvider[];
  schemes: Array<Pick<
      MedicalAidScheme,
      "id" | "name" | "plans" | "isActive" | "medilinkCode" | "patientQuery"
    >>;
  tenantId: string;
  cataloguesLoading: boolean;
  catalogueError: boolean;
}) {
  const cache = useQueryClient();
  const { tenant } = useData();
  const practice = tenant.tenants.find((item) => item.id === tenantId);
  const [form, setForm] = useState<MedilinkConfig>(() => ({
    ...configOnly(settings),
    supplierName: settings.supplierName || (practice?.name || "").slice(0, 40),
    supplierBhf: settings.supplierBhf || practice?.bhf || "",
    supplierHpcsa: settings.supplierHpcsa || practice?.hpcsa || "",
  }));
  const [connection, setConnection] = useState(settings.connection);
  const connectionBlocker =
    settings.serverIssue ||
    (!settings.credentialsPresent
      ? "The Medilink vendor account is not set on the backend yet. See the vendor account card above."
      : "") ||
    (!settings.authenticationEnabled
      ? "Set MEDILINK_SANDBOX_AUTH_ENABLED=true on the backend, then restart it."
      : "");
  const [testing, setTesting] = useState(false);
  const save = async () => {
    const result = await medilinkService.save(tenantId, form);
    cache.setQueryData(["admin-medilink-settings", tenantId], result);
    toast.success("Medilink settings saved.");
  };
  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-navy p-5 text-white">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <Link2 size={20} /> Medilink
          {practice?.name ? `: ${practice.name}` : ""}
        </div>
        <p className="mt-2 text-sm text-white/80">
          Start with one connection test. No BHF or doctor profiles are needed for this step.
        </p>
        <span className="mt-3 inline-block rounded-full bg-white/15 px-3 py-1 text-xs">
          Sandbox environment
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border p-4 text-sm">
          <p className="font-medium">Vendor account</p>
          <p className="mt-1 text-muted-foreground">
            {settings.credentialsPresent
              ? "Configured on the server (shared by all practices)"
              : "Awaiting server setup"}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Passwords and tokens are managed securely on the backend.
          </p>
        </div>
        <div className="rounded-lg border p-4 text-sm">
          <p className="font-medium">Last authentication test</p>
          <p className="mt-1 flex items-center gap-2">
            {connection?.status === "authenticated" ? (
              <CheckCircle2 size={16} className="text-green-700" />
            ) : (
              <AlertCircle size={16} />
            )}
            {connection
              ? connection.status === "authenticated"
                ? "Authenticated"
                : "Test failed"
              : "Not tested"}
          </p>
          {connection && (
            <p className="mt-2 text-xs text-muted-foreground">
              {new Date(connection.checkedAt).toLocaleString()} ·{" "}
              {connection.message}
            </p>
          )}
        </div>
      </div>
      <section className="rounded-xl border bg-surface p-5 space-y-4">
        <div>
          <h3 className="font-semibold">1. Test connection</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Checks that your backend can authenticate with Medilink development.
            This sends no patient information and submits no claims.
          </p>
        </div>
        {connectionBlocker && (
          <p role="status" className="text-sm text-amber-800">
            {connectionBlocker}
          </p>
        )}
        <ActionButton
          type="button"
          className="gp-button gp-button-yellow"
          disabled={Boolean(connectionBlocker) || testing}
          onClick={async () => {
            setTesting(true);
            setConnection(null);
            try {
              const result = await medilinkService.test(
                tenantId,
                settings.revision,
              );
              setConnection({
                status: "authenticated",
                message: result.message,
                checkedAt: new Date().toISOString(),
              });
              toast.success("Development connection is working.");
            } catch (error) {
              setConnection({
                status: "failed",
                message: getApiErrorMessage(error),
                checkedAt: new Date().toISOString(),
              });
              throw error;
            } finally {
              setTesting(false);
            }
          }}
        >
          {testing ? "Testing connection…" : "Test connection"}
        </ActionButton>
        <p className="text-xs text-muted-foreground">
          Uses the saved server connection settings. You do not need to save the
          form below first.
        </p>
      </section>
      <section className="rounded-xl border p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-semibold">
              Claims for {practice?.name ?? "this practice"}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Switch electronic claims and benefit checks on for this practice
              once everything below is green. The vendor account is shared, so
              there is nothing to enter per practice except its own details.
            </p>
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm font-medium">
            <Switch
              checked={form.claimsEnabled}
              onCheckedChange={(checked) =>
                setForm({ ...form, claimsEnabled: checked })
              }
              aria-label="Enable claims for this practice"
            />
            {form.claimsEnabled ? "On" : "Off"}
          </label>
        </div>
        <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
          {settings.readiness.map((item) => (
            <li key={item.key} className="flex items-center gap-2">
              {item.ok ? (
                <CheckCircle2 size={15} className="shrink-0 text-green-700" />
              ) : (
                <AlertCircle size={15} className="shrink-0 text-amber-700" />
              )}
              <span className={item.ok ? "" : "text-amber-900"}>
                {item.label}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="rounded-full bg-surface px-3 py-1 font-medium text-navy">
            Environment: Sandbox
          </span>
          <button
            type="button"
            disabled
            title={settings.live.reason}
            className="rounded-full border px-3 py-1 opacity-60"
          >
            Go live (locked)
          </button>
          <span>{settings.live.reason}</span>
        </div>
        <p className="text-xs text-muted-foreground">
          The checklist reflects the saved settings. Save the form below after
          changing anything.
        </p>
      </section>
      <section className="rounded-xl border p-5 text-sm space-y-2">
        <h3 className="font-semibold">Test a membership (when ready)</h3>
        <p className="text-muted-foreground">
          After the connection works, Medilink must provide an authorised test
          BHF and a matching test membership for a scheme on the platform list. You can
          finish the connection test without these.
        </p>
        <p className="text-muted-foreground">
          Configure the BHF below, then use Patients → New patient → Medical aid →
          Check membership. A connection success alone does not test membership
          or claims.
        </p>
      </section>
      <details className="rounded-xl border p-5">
        <summary className="cursor-pointer font-semibold">
          Practice settings (supplier, doctors and routing overrides)
        </summary>
        <p className="my-4 text-sm text-muted-foreground">
          Practice details are filled from registration where available. Use
          identifiers confirmed by Medilink; no dummy values
          are generated.
        </p>
        {cataloguesLoading && (
          <p role="status" className="my-3 text-sm">
            Loading doctors and schemes…
          </p>
        )}
        {catalogueError && (
          <p role="alert" className="my-3 text-sm text-amber-800">
            Doctors or schemes could not be loaded. Reload this page before
            editing these settings. You can still test the connection above.
          </p>
        )}
        <ActionForm
          className="space-y-6"
          onSubmit={async (event) => {
            event.preventDefault();
            await save();
          }}
        >
          <fieldset
            disabled={testing || cataloguesLoading || catalogueError}
            className="space-y-6"
          >
            <section>
              <h3 className="font-semibold">Billing practice</h3>
              <dl className="mt-3 grid gap-x-4 gap-y-1 rounded-md border border-border bg-surface p-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Name</dt>
                  <dd>{settings.supplierName || "Not set"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">BHF number</dt>
                  <dd className="font-mono">{settings.supplierBhf || "Not set"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">HPCSA number</dt>
                  <dd className="font-mono">{settings.supplierHpcsa || "Not set"}</dd>
                </div>
                <p className="text-xs text-muted-foreground sm:col-span-3">
                  The practice sets these itself in Settings, under Practice
                  profile. They cannot be changed here.
                </p>
              </dl>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                {(
                  [["wireVersion", "Medilink wire version", 4]] as const
                ).map(([key, label, max]) => (
                  <label key={key} className="text-sm">
                    {label}
                    <input
                      className={input}
                      maxLength={max}
                      value={form[key]}
                      pattern="[A-Za-z0-9.]{1,4}"
                      required
                      onChange={(e) =>
                        setForm({ ...form, [key]: e.target.value })
                      }
                    />
                  </label>
                ))}
                <label className="text-sm">
                  Place of service
                  <SearchSelect
                    className={input}
                    value={form.placeOfService}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        placeOfService: Number(e.target.value) as 11 | 12,
                      })
                    }
                  >
                    <option value={11}>Consulting room (11)</option>
                    <option value={12}>Home visit (12)</option>
                  </SearchSelect>
                </label>
              </div>
            </section>
            <section>
              <h3 className="font-semibold">Treating doctors</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Use the treating practitioner’s registered identifiers, which
                may differ from the billing practice.
              </p>
              {settings.doctorsBillUnderPracticeBhf ? (
                <div className="mt-3 rounded-lg border border-border bg-surface p-3 text-sm">
                  <p className="text-xs text-muted-foreground">
                    This practice bills every doctor under its own BHF number,
                    with each doctor’s HPCSA number from their profile. The
                    practice chooses this in Settings, under Practice profile.
                  </p>
                  <ul className="mt-2 space-y-1">
                    {settings.treatingProviders.map((p) => (
                      <li key={p.userId} className="flex gap-3">
                        <span className="flex-1">
                          {providers.find((d) => d.id === p.userId)?.name ||
                            p.userId}
                        </span>
                        <span className="font-mono">BHF {p.bhf}</span>
                        <span className="font-mono">HPCSA {p.hpcsa}</span>
                      </li>
                    ))}
                    {settings.treatingProviders.length === 0 && (
                      <li className="text-muted-foreground">
                        No active doctor has an HPCSA number on their profile
                        yet.
                      </li>
                    )}
                  </ul>
                </div>
              ) : (
                <>
              {form.treatingProviders.map((provider, index) => (
                <div
                  key={index}
                  className="mt-3 grid items-end gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"
                >
                  <label className="text-sm">
                    Doctor
                    <SearchSelect
                      required
                      className={input}
                      value={provider.userId}
                      onChange={(e) => {
                        const doctor = providers.find(
                          (p) => p.id === e.target.value,
                        );
                        setForm({
                          ...form,
                          treatingProviders: form.treatingProviders.map(
                            (p, i) =>
                              i === index
                                ? {
                                    ...p,
                                    userId: e.target.value,
                                    hpcsa: doctor?.hpcsa || "",
                                  }
                                : p,
                          ),
                        });
                      }}
                    >
                      <option value="">Select doctor</option>
                      {providers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name || p.id}
                        </option>
                      ))}
                    </SearchSelect>
                  </label>
                  {(["bhf", "hpcsa"] as const).map((key) => (
                    <label className="text-sm" key={key}>
                      {key === "bhf" ? "Treating BHF" : "Treating HPCSA"}
                      <input
                        required
                        className={input}
                        value={provider[key]}
                        maxLength={key === "bhf" ? 7 : 13}
                        pattern={key === "bhf" ? "[0-9]{7}" : undefined}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            treatingProviders: form.treatingProviders.map(
                              (p, i) =>
                                i === index
                                  ? { ...p, [key]: e.target.value }
                                  : p,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                  <ActionButton
                    type="button"
                    aria-label="Remove treating doctor"
                    className="gp-button border"
                    onClick={() =>
                      setForm({
                        ...form,
                        treatingProviders: form.treatingProviders.filter(
                          (_, i) => i !== index,
                        ),
                      })
                    }
                  >
                    <Trash2 size={16} />
                  </ActionButton>
                </div>
              ))}
              <ActionButton
                type="button"
                className="gp-button mt-3 border"
                disabled={!providers.length}
                onClick={() =>
                  setForm({
                    ...form,
                    treatingProviders: [
                      ...form.treatingProviders,
                      { userId: "", bhf: "", hpcsa: "" },
                    ],
                  })
                }
              >
                <Plus size={16} /> Add doctor
              </ActionButton>
                </>
              )}
            </section>
            <section>
              <h3 className="font-semibold">Medical aid routing overrides</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Every scheme already has its Medilink code from the platform
                scheme list. Add a row only when this practice must use a
                different code for a scheme or plan. Leave this empty
                otherwise.
              </p>
              {form.schemeMappings.map((mapping, index) => (
                <div
                  key={index}
                  className="mt-3 grid items-end gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_120px_auto]"
                >
                  <label className="text-sm">
                    Scheme
                    <SearchSelect
                      required
                      className={input}
                      value={mapping.schemeId}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          schemeMappings: form.schemeMappings.map((m, i) =>
                            i === index
                              ? { ...m, schemeId: e.target.value, planName: "" }
                              : m,
                          ),
                        })
                      }
                    >
                      <option value="">Select scheme</option>
                      {schemes
                        .filter((s) => s.isActive)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.medilinkCode ?? "no code"})
                          </option>
                        ))}
                    </SearchSelect>
                  </label>
                  <label className="text-sm">
                    Plan
                    <SearchSelect
                      className={input}
                      value={mapping.planName}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          schemeMappings: form.schemeMappings.map((m, i) =>
                            i === index
                              ? { ...m, planName: e.target.value }
                              : m,
                          ),
                        })
                      }
                    >
                      <option value="">Scheme-wide default</option>
                      {schemes
                        .find((s) => s.id === mapping.schemeId)
                        ?.plans.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                    </SearchSelect>
                  </label>
                  <label className="text-sm">
                    Override code
                    <input
                      required
                      className={input}
                      placeholder={
                        schemes.find((s) => s.id === mapping.schemeId)
                          ?.medilinkCode ?? ""
                      }
                      maxLength={4}
                      pattern="[A-Za-z0-9]{1,4}"
                      value={mapping.optionCode}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          schemeMappings: form.schemeMappings.map((m, i) =>
                            i === index
                              ? { ...m, optionCode: e.target.value }
                              : m,
                          ),
                        })
                      }
                    />
                  </label>
                  <ActionButton
                    type="button"
                    aria-label="Remove scheme routing"
                    className="gp-button border"
                    onClick={() =>
                      setForm({
                        ...form,
                        schemeMappings: form.schemeMappings.filter(
                          (_, i) => i !== index,
                        ),
                      })
                    }
                  >
                    <Trash2 size={16} />
                  </ActionButton>
                </div>
              ))}
              <ActionButton
                type="button"
                className="gp-button mt-3 border"
                onClick={() =>
                  setForm({
                    ...form,
                    schemeMappings: [
                      ...form.schemeMappings,
                      { schemeId: "", planName: "", optionCode: "" },
                    ],
                  })
                }
              >
                <Plus size={16} /> Add routing override
              </ActionButton>
            </section>
            <section className="rounded-lg border p-4 text-sm space-y-2">
              <h3 className="font-semibold">Membership checks</h3>
              <p className="text-xs text-muted-foreground">
                {settings.membershipChecksEnabled
                  ? "Ready for sandbox test memberships"
                  : "Disabled or awaiting server setup"}
              </p>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={form.membershipLookupEnabled}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      membershipLookupEnabled: e.target.checked,
                    })
                  }
                />{" "}
                Enable membership lookup for this sandbox test practice
              </label>
              <p className="text-xs text-muted-foreground">
                Use only Medilink-issued test memberships in sandbox. Server
                membership/authentication flags and credentials must also be
                configured. Clinical staff see reviewed patient suggestions,
                never connection settings.
              </p>
            </section>
            <ActionButton type="submit" className="gp-button gp-button-yellow">
              Save Medilink settings
            </ActionButton>
          </fieldset>
        </ActionForm>
      </details>
    </div>
  );
}
