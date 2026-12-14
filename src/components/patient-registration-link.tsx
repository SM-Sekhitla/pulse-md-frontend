import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, QrCode, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { QrDesigner } from "@/components/qr/QrDesigner";
import { useAuth } from "@/context/AuthContext";
import { patientRegistration, registrationLinkUrl, type RegistrationLink } from "@/services/patient-registration";
import { getApiErrorMessage } from "@/utils/api";

/** "Self-registration" button on the patients page: the practice's public link and its QR codes. */
export function PatientRegistrationLink() {
  const { user } = useAuth();
  const canManage = ["owner", "manager"].includes(user?.role || "");
  const [open, setOpen] = useState(false);
  const [designing, setDesigning] = useState(false);
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const queryKey = ["patient-registration-link"];
  const { data, isLoading, error } = useQuery({
    queryKey,
    queryFn: patientRegistration.getLink,
    enabled: open,
  });
  // The practice's name and logo, exactly as patients will see them on the form.
  const url = data?.enabled && data.token ? registrationLinkUrl(data.token) : "";
  const { data: form } = useQuery({
    queryKey: ["patient-registration-form", data?.token],
    queryFn: () => patientRegistration.getForm(data!.token!),
    enabled: open && !!url,
  });

  const change = async (action: () => Promise<RegistrationLink>, done: string) => {
    setBusy(true);
    try {
      queryClient.setQueryData(queryKey, await action());
      toast.success(done);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied.");
    } catch {
      toast.error("Could not copy. Select the link and copy it yourself.");
    }
  };

  return (
    <>
      <Button type="button" variant="outline" className="gap-2" onClick={() => setOpen(true)}>
        <QrCode className="h-4 w-4" /> Self-registration
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogTitle>Patient self-registration</DialogTitle>
          <DialogDescription>
            Patients open a public link or scan your QR code and enter their own details. Each submission adds a new
            patient, marked as self-registered.
          </DialogDescription>
          {isLoading && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
          {error && <p className="text-sm text-destructive">{getApiErrorMessage(error)}</p>}
          {data && (
            <div className="space-y-4">
              <label className="flex items-center justify-between gap-3 text-sm font-medium">
                Accept registrations through the link
                <Switch
                  checked={data.enabled}
                  disabled={!canManage || busy}
                  onCheckedChange={(on) =>
                    change(() => patientRegistration.setEnabled(on), on ? "Link switched on." : "Link switched off.")
                  }
                />
              </label>
              {!canManage && (
                <p className="text-xs text-muted-foreground">Only the owner or a manager can change this.</p>
              )}
              {url && (
                <>
                  <div className="flex gap-2">
                    <Input readOnly value={url} aria-label="Registration link" onFocus={(e) => e.target.select()} />
                    <Button type="button" variant="outline" size="icon" aria-label="Copy link" onClick={copy}>
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                  <Button
                    type="button"
                    className="w-full gap-2"
                    disabled={!form}
                    onClick={() => {
                      setOpen(false);
                      setDesigning(true);
                    }}
                  >
                    <QrCode className="h-4 w-4" /> Design and print QR code
                  </Button>
                  {canManage && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="gap-2 px-0 text-muted-foreground"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm("Make a new link? The old link and every printed QR code will stop working."))
                          void change(patientRegistration.resetLink, "New link made.");
                      }}
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Replace the link
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
      {form && (
        <QrDesigner
          open={designing}
          onOpenChange={setDesigning}
          value={url}
          name={form.practiceName}
          caption="Scan to register"
          practiceLogo={form.logoDataUrl}
        />
      )}
    </>
  );
}
