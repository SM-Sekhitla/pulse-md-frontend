import { ActionButton, ActionForm } from "@/components/action-feedback";
import {
  createFileRoute,
  useNavigate,
  useParams,
  Link,
} from "@/lib/router-compat";
import { useState } from "react";
import { AdminShell } from "@/components/admin-shell";
import { Badge } from "@/components/badge-pill";
import { planPrice, formatZAR } from "@/lib/pricing";
import type { TenantStatus } from "@/types/tenant";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Copy, Check, KeyRound, NotebookPen, Trash2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { useData } from "@/context/AppDataProvider";
import { useAuth } from "@/context/AuthContext";
import { ApprovePracticeDialog, PCNS_VERIFY_URL } from "@/components/bhf-verification";
import { ImpersonatePracticeButton } from "@/components/impersonate-practice-dialog";

export const Route = createFileRoute("/admin/practices/$id")({
  component: PracticeDetail,
});

const STATUS_VARIANT = (s: TenantStatus) =>
  s === "active"
    ? "success"
    : s === "pending_approval"
      ? "warning"
      : s === "suspended"
        ? "danger"
        : "neutral";

function PracticeDetail() {
  const { id } = useParams({ from: "/admin/practices/$id" });
  const navigate = useNavigate();
  const [, refresh] = useState(0);
  const reload = () => refresh((x) => x + 1);
  const [approving, setApproving] = useState(false);
  const { tenant, patient, user } = useData();
  const t = tenant.tenants.find((x) => x.id === id);
  if (!t)
    return (
      <AdminShell title="Practice not found">
        <div className="pulse-card p-8">
          Not found.{" "}
          <Link to="/admin/practices" className="text-blue">
            Back
          </Link>
        </div>
      </AdminShell>
    );

  const owner = t.owner ?? user.users.find((u) => u.id === t.gpUserId);
  const staffCount = user.users.filter(
    (u) => u.tenantId === t.id && u.role === "receptionist" && !u.deletedAt,
  ).length;
  const patientCount = patient.patients.filter(
    (p) => !p.tenantId || p.tenantId === t.id,
  ).length;

  const approve = () => {
    if (!/^[0-9]{7}$/.test(t.bhf || "")) {
      toast.error("A valid 7-digit BHF number is required before approval.");
      return;
    }
    setApproving(true);
  };
  const confirmApprove = async (bhfVerified: boolean) => {
    const approved = await tenant.approveTenant(t.id, bhfVerified);
    if (!approved)
      throw new Error(
        "Practice approval failed. Review its details and try again.",
      );
    reload();
  };
  const setVerified = async (verified: boolean) => {
    const updated = await tenant.setBhfVerified(t.id, verified);
    if (!updated) throw new Error("Could not update the BHF verification.");
    toast.success(verified ? "BHF number marked as verified" : "BHF number marked as not verified");
    reload();
  };
  const reject = async () => {
    const r = prompt("Reason for rejection:");
    if (r) {
      //rejectTenant(t.id, r, me);
      await tenant.rejectTenant(t.id, r);

      reload();
    }
  };
  const suspend = async () => {
    const r = prompt("Reason for suspension:");
    if (r) {
      //suspendTenant(t.id, r, me);
      await tenant.suspendTenant(t.id, r);

      reload();
    }
  };
  const reinstate = async () => {
    if (confirm("Reinstate this practice?")) {
      await tenant.updateTenantStatus(t.id, "active");
      reload();
    }
  };
  const removePractice = async () => {
    const confirmed = confirm(
      `Remove ${t.name}? This removes the practice from super admin and disables access for its practice users.`,
    );
    if (!confirmed) return;

    const removed = await tenant.deleteTenant(t.id);
    if (!removed) {
      toast.error("Could not remove practice.");
      return;
    }

    toast.success("Practice removed.");
    navigate({ to: "/admin/practices" });
  };

  return (
    <AdminShell title={t.name}>
      <div className="mb-4">
        <Link
          to="/admin/practices"
          className="text-[12.5px] text-muted-foreground hover:text-navy"
        >
          ← All practices
        </Link>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <ProviderReview
            key={t.id}
            bhf={t.bhf || ""}
            onSave={async (value) => {
              const updated = await tenant.updateTenant(t.id, { bhf: value });
              if (!updated) throw new Error("Could not save the BHF number.");
              toast.success(
                "BHF number saved. Provider registration still requires manual review.",
              );
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/admin/settings?practiceId=${encodeURIComponent(t.id)}`}
              className="gp-button border"
            >
              Manage integration setup
            </Link>
            <ImpersonatePracticeButton practice={t} />
            <ImpersonatePracticeButton
              practice={t}
              landing="/claims"
              label="Open Claims as this practice's owner"
            />
          </div>
          <div className="pulse-card p-6">
            <div className="flex items-start justify-between">
              <div>
                <div className="label-caps">Practice</div>
                <h2 className="text-[20px] font-semibold text-navy">
                  {t.name}
                </h2>
                <div className="text-[12.5px] text-muted-foreground">
                  {t.address || "-"}
                </div>
              </div>
              <Badge variant={STATUS_VARIANT(t.status)}>
                {t.status.replace("_", " ")}
              </Badge>
            </div>
            <div className="mt-5 grid gap-3 md:grid-cols-2 text-[13px]">
              <Row label="Slug" value={t.slug} mono />
              <Row label="Plan" value={t.plan} />
              <Row
                label="BHF"
                value={t.bhf || "Missing, correction required"}
                mono
              />
              <div className="flex items-center justify-between gap-3 border-b border-border/60 py-1.5">
                <span className="text-muted-foreground">BHF verified</span>
                <span className="flex items-center gap-2">
                  {t.bhfVerifiedAt ? (
                    <span
                      title={t.bhfVerifiedBy ? `By ${t.bhfVerifiedBy}` : undefined}
                    >
                      Yes, {format(parseISO(t.bhfVerifiedAt), "d MMM yyyy")}
                    </span>
                  ) : (
                    <>
                      <span>No</span>
                      <a
                        href={PCNS_VERIFY_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[12px] text-blue hover:underline"
                      >
                        Look up on PCNS
                      </a>
                    </>
                  )}
                  <ActionButton
                    onClick={() => setVerified(!t.bhfVerifiedAt)}
                    className="rounded-md border border-border px-2 py-0.5 text-[12px] font-medium text-navy hover:bg-surface"
                  >
                    {t.bhfVerifiedAt ? "Unmark" : "Mark verified"}
                  </ActionButton>
                </span>
              </div>
              <Row label="HPCSA" value={t.hpcsa || "-"} mono />
              <Row label="VAT" value={t.vat || "-"} mono />
              <Row
                label="Registered"
                value={
                  t.createdAt
                    ? format(parseISO(t.createdAt), "d MMM yyyy HH:mm")
                    : "Not recorded"
                }
              />
              <Row
                label="Approved"
                value={
                  t.approvedAt
                    ? format(parseISO(t.approvedAt), "d MMM yyyy HH:mm")
                    : "-"
                }
              />
            </div>
          </div>

          <div className="pulse-card p-6">
            <div className="label-caps">Practitioner</div>
            <h3 className="text-[16px] font-semibold text-navy">
              {owner?.title} {owner?.firstName} {owner?.lastName}
            </h3>
            <div className="mt-3 grid gap-3 md:grid-cols-2 text-[13px]">
              <Row label="Email" value={owner?.email || "-"} />
              <Row label="Phone" value={owner?.phone || "-"} mono />
              <Row label="HPCSA" value={owner?.hpcsa || "-"} mono />
              <Row
                label="Last login"
                value={
                  owner?.lastLogin
                    ? format(parseISO(owner.lastLogin), "d MMM yyyy HH:mm")
                    : "Never"
                }
              />
            </div>
          </div>

          <FeaturesCard
            bookingEnabled={!!t.bookingEnabled}
            bookingSlug={t.bookingSlug || t.slug}
            loginSlug={t.slug}
            onToggle={async (enabled) => {
              const updated = await tenant.updateTenant(t.id, {
                bookingEnabled: enabled,
                bookingSlug: t.bookingSlug || t.slug,
              });
              if (!updated) return false;
              toast.success(
                enabled ? "Public booking enabled" : "Public booking disabled",
              );
              reload();
              return true;
            }}
          />
        </div>

        <div className="space-y-4">
          <div className="pulse-card p-6">
            <div className="label-caps mb-3">Actions</div>
            {t.status === "pending_approval" && (
              <>
                <ActionButton
                  onClick={approve}
                  className="w-full rounded-md bg-success px-4 py-2.5 text-[13px] font-medium text-white hover:opacity-90"
                >
                  Approve practice
                </ActionButton>
                <ActionButton
                  onClick={reject}
                  className="mt-2 w-full rounded-md border border-[#FCA5A5] bg-white px-4 py-2.5 text-[13px] font-medium text-[#991B1B] hover:bg-[#FEF2F2]"
                >
                  Reject application
                </ActionButton>
              </>
            )}
            {t.status === "active" && (
              <ActionButton
                onClick={suspend}
                className="w-full rounded-md bg-[#E53E3E] px-4 py-2.5 text-[13px] font-medium text-white hover:opacity-90"
              >
                Suspend practice
              </ActionButton>
            )}
            {t.status === "suspended" && (
              <ActionButton
                onClick={reinstate}
                className="w-full rounded-md bg-success px-4 py-2.5 text-[13px] font-medium text-white hover:opacity-90"
              >
                Reinstate practice
              </ActionButton>
            )}
            {t.status === "rejected" && (
              <div className="text-[12.5px] text-muted-foreground">
                Application rejected. Reason: {t.rejectionReason || "-"}
              </div>
            )}
            <div className="mt-4 border-t border-border pt-4">
              <ActionButton
                type="button"
                onClick={removePractice}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#FCA5A5] bg-white px-4 py-2.5 text-[13px] font-medium text-[#991B1B] hover:bg-[#FEF2F2]"
              >
                <Trash2 className="h-4 w-4" />
                Remove practice
              </ActionButton>
            </div>
          </div>

          <div className="pulse-card p-6">
            <div className="label-caps mb-3">At a glance</div>
            <div className="space-y-2 text-[13px]">
              <Row label="Staff" value={String(staffCount)} />
              <Row label="Patients" value={String(patientCount)} />
              <Row
                label="Plan price"
                value={formatZAR(planPrice(t.plan)) + "/mo"}
              />
              <Row label="Billing" value="Active" />
            </div>
          </div>
        </div>
      </div>
      {approving && (
        <ApprovePracticeDialog
          practice={t}
          email={owner?.email}
          onClose={() => setApproving(false)}
          onApprove={confirmApprove}
        />
      )}
    </AdminShell>
  );
}

function Row({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex justify-between border-b border-border/60 py-1.5">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={`font-medium text-navy ${mono ? "font-mono text-[12px]" : ""}`}
      >
        {value}
      </span>
    </div>
  );
}

function FeaturesCard({
  bookingEnabled,
  bookingSlug,
  loginSlug,
  onToggle,
}: {
  bookingEnabled: boolean;
  bookingSlug: string;
  loginSlug: string;
  onToggle: (enabled: boolean) => Promise<boolean>;
}) {
  const [copied, setCopied] = useState(false);
  const [copiedLogin, setCopiedLogin] = useState(false);
  const [updating, setUpdating] = useState(false);
  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://app.pulsemd.co.za";
  const link = `${origin}/book/${bookingSlug}`;
  const loginLink = `${origin}/practice/${loginSlug}/login`;

  const toggle = async (on: boolean) => {
    setUpdating(true);
    try {
      const ok = await onToggle(on);
      if (!ok) toast.error("Could not update public booking.");
    } finally {
      setUpdating(false);
    }
  };

  const copy = async (value: string, markCopied: (copied: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(value);
      markCopied(true);
      setTimeout(() => markCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="pulse-card p-6">
      <div className="label-caps mb-3">Features</div>
      <div className="flex items-start justify-between gap-4 rounded-lg border border-border bg-white p-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-md bg-blue/10 p-2 text-navy">
            <NotebookPen className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[13.5px] font-semibold text-navy">
              Public booking page
            </div>
            <div className="text-[12px] text-muted-foreground mt-0.5 max-w-md">
              Allows patients to find and book this GP directly from the PulseMD
              public booking portal.
            </div>
          </div>
        </div>
        <Switch
          checked={bookingEnabled}
          disabled={updating}
          onCheckedChange={toggle}
          aria-label="Toggle public booking"
        />
      </div>

      {bookingEnabled && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-dashed border-border bg-surface px-4 py-3">
          <div className="min-w-0">
            <div className="label-caps">Public link</div>
            <div className="font-mono text-[12.5px] text-navy truncate">
              {link}
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              Slug: <span className="font-mono">{bookingSlug}</span>
            </div>
          </div>
          <ActionButton
            type="button"
            onClick={() => copy(link, setCopied)}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-white px-3 py-1.5 text-[12px] font-medium text-navy hover:bg-surface"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-success" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Copy
              </>
            )}
          </ActionButton>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-border bg-white px-4 py-3">
        <div className="min-w-0">
          <div className="label-caps">Practice login</div>
          <div className="font-mono text-[12.5px] text-navy truncate">
            {loginLink}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            Share with the practice owner and staff.
          </div>
        </div>
        <ActionButton
          type="button"
          onClick={() => copy(loginLink, setCopiedLogin)}
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-white px-3 py-1.5 text-[12px] font-medium text-navy hover:bg-surface"
        >
          {copiedLogin ? (
            <>
              <Check className="h-3.5 w-3.5 text-success" /> Copied
            </>
          ) : (
            <>
              <KeyRound className="h-3.5 w-3.5" /> Copy
            </>
          )}
        </ActionButton>
      </div>
    </div>
  );
}

function ProviderReview({
  bhf,
  onSave,
}: {
  bhf: string;
  onSave: (value: string) => Promise<void>;
}) {
  const [value, setValue] = useState(bhf);
  return (
    <ActionForm
      className="pulse-card p-6 space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        await onSave(value);
      }}
    >
      <h2 className="font-semibold">Provider registration review</h2>
      <p className="text-sm text-muted-foreground">
        Review BHF and HPCSA registration details before approving the practice.
        Number format checks do not verify registration or ownership.
      </p>
      <label className="block text-sm">
        Practice BHF number
        <input
          required
          inputMode="numeric"
          pattern="[0-9]{7}"
          minLength={7}
          maxLength={7}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="mt-1 block w-full rounded-md border p-2"
        />
      </label>
      <ActionButton type="submit" className="gp-button border">
        Save BHF number
      </ActionButton>
    </ActionForm>
  );
}
