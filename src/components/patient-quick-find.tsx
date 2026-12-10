import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Search } from "lucide-react";
import { ActionButton } from "@/components/action-feedback";
import { SearchSelect } from "@/components/ui/search-select";
import { useCurrentTenant } from "@/hooks/use-current-tenant";
import type { MedicalAidScheme } from "@/lib/medical-aid";
import {
  membershipService,
  type MembershipResult,
  type MembershipValues,
} from "@/services/membership";

type Dependant = MembershipResult["dependants"][number];

/** Every field a match can fill. Phone and address only for the main member. */
const PERSON_FIELDS = [
  "firstName",
  "lastName",
  "dob",
  "gender",
  "idNumber",
  "medicalAid",
  "medicalAidSchemeId",
  "medicalAidSchemeName",
  "medicalAidPlan",
  "medicalAidNumber",
  "dependantCode",
  "isMainMember",
  "mainMemberName",
  "mainMemberNumber",
  "relationshipToMain",
] as const;

/**
 * Registration shortcut: find the person on Medilink by ID number or by scheme and
 * membership number, then fill the whole form in one step. Nothing is saved here;
 * the user still reviews the form, gives POPIA consent and saves.
 */
export function PatientQuickFind({
  schemes,
  schemeId,
  onSchemeId,
  memberNumber,
  onMemberNumber,
  idNumber,
  onIdNumber,
  onFill,
}: {
  schemes: MedicalAidScheme[];
  schemeId: string;
  onSchemeId: (value: string) => void;
  memberNumber: string;
  onMemberNumber: (value: string) => void;
  idNumber: string;
  onIdNumber: (value: string) => void;
  onFill: (values: MembershipValues, lookupId: string, byId: boolean) => void;
}) {
  const tenant = useCurrentTenant();
  const status = useQuery({
    queryKey: ["membership-availability", tenant?.id],
    queryFn: membershipService.status,
    retry: false,
    staleTime: 30000,
  });
  const [searchBy, setSearchBy] = useState<"id" | "member">("id");
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<MembershipResult | null>(null);
  const [filled, setFilled] = useState<{
    name: string;
    schemeFound: boolean;
    dependant: boolean;
    relationKnown: boolean;
  } | null>(null);

  const byId = searchBy === "id";
  const ready =
    authorized &&
    !busy &&
    (byId
      ? /^[0-9]{13}$/.test(idNumber)
      : !!schemeId &&
        !!memberNumber.trim() &&
        memberNumber.trim().length <= 50);

  const fill = async (lookup: MembershipResult, row: Dependant) => {
    setError("");
    const fields: string[] = PERSON_FIELDS.filter(
      (key) => row.values[key] !== undefined,
    );
    if (row.values.isMainMember) {
      if (row.values.phone !== undefined) fields.push("phone");
      if (row.values.address !== undefined) fields.push("address");
    }
    try {
      const reviewed = await membershipService.review(
        lookup.lookupId,
        row.index,
        fields,
      );
      onFill(reviewed.values, reviewed.lookupId, byId);
      setFilled({
        name: row.name,
        schemeFound: Boolean(reviewed.values.medicalAidSchemeId),
        dependant: reviewed.values.isMainMember === false,
        relationKnown: Boolean(reviewed.values.relationshipToMain),
      });
      document
        .getElementById("patient-consent")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch {
      setError(
        "Could not fill the form from this match. It may have expired; search again.",
      );
    }
  };

  const search = async () => {
    setBusy(true);
    setError("");
    setResult(null);
    setFilled(null);
    try {
      const lookup = await membershipService.query(
        byId
          ? { idNumber, authorized: true }
          : { schemeId, memberNumber: memberNumber.trim(), authorized: true },
      );
      setResult(lookup);
      const usable = lookup.dependants.filter((d) => d.canApply);
      // By ID, the person whose ID matches. Otherwise fill straight away only when
      // there is one person on the membership; with more, the user picks.
      const pick = byId
        ? (usable.find((d) => d.values.idNumber === idNumber) ??
          (usable.length === 1 ? usable[0] : undefined))
        : usable.length === 1
          ? usable[0]
          : undefined;
      if (pick) await fill(lookup, pick);
    } catch (failure: any) {
      const detail = failure?.response?.data?.detail;
      setError(
        failure?.response?.status === 422 && typeof detail === "string"
          ? detail
          : "Could not search right now. Enter the details manually.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (status.isPending || !status.data?.available) {
    return status.isPending ? null : (
      <div className="pulse-card p-4 text-[13px] text-muted-foreground">
        Finding patients on their medical aid is not available right now. Enter
        the details below.
      </div>
    );
  }

  const input =
    "block w-full rounded-md border border-border bg-white px-3 py-2 text-[13px] outline-none focus:border-blue";

  return (
    <div className="pulse-card space-y-4 border-[#B8CAFF] bg-[#EEF4FF] p-6">
      <div>
        <div className="text-[14px] font-semibold text-navy">
          Find on medical aid
        </div>
        <div className="mt-1 text-[12.5px] text-muted-foreground">
          Enter the patient's ID number or membership number to fill in their
          details. Review the form, then save.
        </div>
      </div>
      <div className="flex flex-wrap gap-4 text-[13px]">
        {(
          [
            ["id", "ID number"],
            ["member", "Membership number"],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className="flex items-center gap-2">
            <input
              type="radio"
              name="quick-find-by"
              checked={searchBy === value}
              onChange={() => {
                setSearchBy(value);
                setResult(null);
                setError("");
              }}
            />
            {label}
          </label>
        ))}
      </div>
      {byId ? (
        <label className="block text-[12.5px] font-medium text-navy">
          ID number
          <input
            inputMode="numeric"
            maxLength={13}
            value={idNumber}
            onChange={(e) => onIdNumber(e.target.value.replace(/[^0-9]/g, ""))}
            placeholder="13 digits"
            className={`mt-1.5 ${input}`}
          />
        </label>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-[12.5px] font-medium text-navy">
            Scheme
            <SearchSelect
              value={schemeId}
              onChange={(e) => onSchemeId(e.target.value)}
              className={`mt-1.5 w-full ${input}`}
            >
              <option value="">Select scheme</option>
              {schemes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SearchSelect>
          </label>
          <label className="block text-[12.5px] font-medium text-navy">
            Membership number
            <input
              value={memberNumber}
              maxLength={50}
              onChange={(e) => onMemberNumber(e.target.value)}
              className={`mt-1.5 ${input}`}
            />
          </label>
        </div>
      )}
      <label className="flex items-start gap-2 text-[13px]">
        <input
          type="checkbox"
          className="mt-1"
          checked={authorized}
          onChange={(e) => setAuthorized(e.target.checked)}
        />
        I am authorized to check this membership for patient registration.
      </label>
      <ActionButton
        type="button"
        disabled={!ready}
        onClick={search}
        className="inline-flex items-center gap-2 rounded-md bg-blue px-4 py-2 text-[13px] font-medium text-white disabled:opacity-50"
      >
        <Search size={15} /> {busy ? "Searching..." : "Find and fill details"}
      </ActionButton>
      {error && (
        <p role="alert" className="text-[13px] text-red-700">
          {error}
        </p>
      )}
      {filled && (
        <p className="flex items-center gap-2 text-[13px] text-green-800">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>
            Filled in {filled.name}'s details
            {filled.dependant ? " as a dependant" : " as the main member"}.
            {!filled.schemeFound && " The scheme was not returned, so choose it below."}
            {filled.dependant &&
              !filled.relationKnown &&
              " Confirm their relationship to the main member."}{" "}
            Check the form, give POPIA consent and save.
          </span>
        </p>
      )}
      {result && !filled && (
        <div className="space-y-2 rounded-lg border bg-white p-3 text-[13px]">
          <p>
            {result.dependants.length
              ? "Choose the person you are registering."
              : result.message}
          </p>
          {result.dependants.map((d) => (
            <ActionButton
              key={d.index}
              type="button"
              disabled={!d.canApply}
              onClick={() => fill(result, d)}
              className="block w-full rounded-md border p-3 text-left hover:border-blue disabled:opacity-50"
            >
              <strong>{d.name}</strong> · Dependant{" "}
              {d.dependantCode || "not returned"}
              {d.values.dob ? ` · ${d.values.dob}` : ""}
              {d.membershipStatus ? ` · ${d.membershipStatus}` : ""}
            </ActionButton>
          ))}
        </div>
      )}
    </div>
  );
}
