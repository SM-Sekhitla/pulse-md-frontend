import { useState } from "react";
import { ExternalLink } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { ActionButton } from "@/components/action-feedback";

/** The BHF's public lookup for practice numbers. */
export const PCNS_VERIFY_URL = "https://www.pcns.co.za/Search/Verify";

/**
 * Approve a practice. The admin looks the BHF number up on the PCNS verify page and
 * ticks the box to say it is real and belongs to this practice: there is no API for it.
 * A number that was already verified needs no new tick.
 */
export function ApprovePracticeDialog({
  practice,
  email,
  onClose,
  onApprove,
}: {
  practice: {
    name: string;
    bhf?: string | null;
    hpcsa?: string | null;
    bhfVerifiedAt?: string | null;
  };
  /** Where the access email goes. */
  email?: string;
  onClose: () => void;
  onApprove: (bhfVerified: boolean) => Promise<void>;
}) {
  const alreadyVerified = Boolean(practice.bhfVerifiedAt);
  const [checked, setChecked] = useState(false);
  const ready = alreadyVerified || checked;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Approve {practice.name}?</DialogTitle>
          <DialogDescription>
            A temporary password is emailed to {email || "the GP"}.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-border bg-surface p-3 text-[13px]">
          <div className="label-caps text-muted-foreground">BHF number</div>
          <div className="font-mono text-[15px] font-semibold text-navy">
            {practice.bhf || "Missing"}
          </div>
          {practice.hpcsa && (
            <div className="mt-1 text-[12px] text-muted-foreground">
              HPCSA {practice.hpcsa}
            </div>
          )}
          {!alreadyVerified && (
            <a
              href={PCNS_VERIFY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-medium text-blue hover:underline"
            >
              Look it up on the PCNS site <ExternalLink size={13} />
            </a>
          )}
        </div>

        {alreadyVerified ? (
          <p className="text-[12.5px] text-muted-foreground">
            This number was already verified on the PCNS site.
          </p>
        ) : (
          <label className="flex items-start gap-2 text-[13px]">
            <Checkbox
              checked={checked}
              onCheckedChange={(value) => setChecked(value === true)}
              className="mt-0.5"
              aria-label="BHF number verified"
            />
            <span>
              I looked this BHF number up on the PCNS site. It exists and
              belongs to this practice.
            </span>
          </label>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <button
            type="button"
            className="gp-button border"
            onClick={onClose}
          >
            Cancel
          </button>
          <ActionButton
            disabled={!ready}
            onClick={async () => {
              await onApprove(checked);
              onClose();
            }}
            className="rounded-md bg-success px-4 py-2 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            Approve practice
          </ActionButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
