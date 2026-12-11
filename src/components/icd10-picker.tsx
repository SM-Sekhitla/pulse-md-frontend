import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { ActionButton } from "@/components/action-feedback";
import { useIcd10Search, type Icd10Entry } from "@/services/icd10";
import { usePracticeDiscipline } from "@/services/tariff";

/**
 * Search the South African ICD-10 list (MIT) on the server and pick one code.
 * Only codes schemes accept can be chosen, so there is no free-text entry.
 * Codes that cannot be a main diagnosis are marked "Secondary only".
 * When the practice's discipline has a specialty, only that specialty's codes are
 * listed until the user asks for all codes.
 */
export function Icd10Picker({
  value,
  onChange,
  label = "ICD-10 code",
  className = "",
  exclude = [],
  allowClear = true,
}: {
  /** The chosen code, or "" for none. */
  value: string;
  onChange: (code: string, entry: Icd10Entry | null) => void;
  label?: string;
  className?: string;
  /** Codes to leave out of the results, such as ones already added. */
  exclude?: string[];
  allowClear?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Icd10Entry | null>(null);
  // Only codes in the practice's specialty (from its BHF discipline), unless asked for all.
  const scope = useIcd10Scope();
  const { items, isLoading, isError } = useIcd10Search(query, scope.search);
  const results = items.filter((item) => !exclude.includes(item.code));
  const current = chosen?.code === value ? chosen : null;

  const select = (entry: Icd10Entry | null) => {
    setChosen(entry);
    onChange(entry?.code ?? "", entry);
    setOpen(false);
    setQuery("");
  };

  let empty = "Type a code or words from the diagnosis.";
  if (query.trim()) {
    if (isError) empty = "Codes could not be loaded. Try again.";
    else if (isLoading) empty = "Searching...";
    else if (scope.only)
      empty = `No ${scope.label} codes match. Show all codes to search the whole list.`;
    else empty = "No ICD-10 codes match.";
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <ActionButton
          type="button"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          title={current ? `${current.code} - ${current.description}` : value}
          className={`flex min-w-0 items-center justify-between gap-2 rounded-md border border-border bg-white px-3 py-2 text-left text-[13px] ${className}`}
        >
          <span
            className={`truncate ${value ? "" : "text-muted-foreground"}`}
          >
            {current
              ? `${current.code} - ${current.description}`
              : value || label}
          </span>
          <ChevronsUpDown size={15} className="shrink-0" />
        </ActionButton>
      </PopoverTrigger>
      <PopoverContent
        className="w-[min(480px,calc(100vw-32px))] p-0"
        align="start"
      >
        <Command shouldFilter={false}>
          <CommandInput
            aria-label={`Search ${label.toLowerCase()}`}
            placeholder="Code or diagnosis, e.g. J06.9 or sore throat"
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            <CommandEmpty>{empty}</CommandEmpty>
            <CommandGroup>
              {allowClear && value && !query.trim() && (
                <CommandItem value="__clear" onSelect={() => select(null)}>
                  Clear selection
                </CommandItem>
              )}
              {results.map((entry) => (
                <CommandItem
                  key={entry.code}
                  value={entry.code}
                  onSelect={() => select(entry)}
                >
                  <Check
                    size={14}
                    className={`shrink-0 ${value === entry.code ? "opacity-100" : "opacity-0"}`}
                  />
                  <span className="w-16 shrink-0 font-mono font-semibold text-navy">
                    {entry.code}
                  </span>
                  <span className="min-w-0 flex-1 break-words">
                    {entry.description}
                  </span>
                  {!entry.primary && (
                    <span
                      className="shrink-0 rounded bg-surface px-1.5 py-0.5 text-[10.5px] text-muted-foreground"
                      title="Schemes reject this code as the main diagnosis. Add it after the condition treated."
                    >
                      Secondary only
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          <Icd10ScopeBar scope={scope} className="border-t border-border" />
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export type Icd10Scope = {
  /** The practice's ICD-10 specialty label, or "" for disciplines that see every code. */
  label: string;
  only: boolean;
  setOnly: (only: boolean) => void;
  search: { specialty?: string; only: boolean };
};

/** Whether ICD-10 search is limited to the practice's specialty. It is, by default,
 * when the practice's BHF discipline has one (general practice has none). */
export function useIcd10Scope(): Icd10Scope {
  const discipline = usePracticeDiscipline();
  const [all, setAll] = useState(false);
  const specialty = discipline?.specialty ?? undefined;
  const only = Boolean(specialty) && !all;
  return {
    label: discipline?.specialtyLabel ?? "",
    only,
    setOnly: (value) => setAll(!value),
    search: { specialty, only },
  };
}

/** One line saying which codes the search covers, with a switch to the other. */
export function Icd10ScopeBar({
  scope,
  className = "",
}: {
  scope: Icd10Scope;
  className?: string;
}) {
  if (!scope.label) return null;
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[12px] text-muted-foreground ${className}`}
    >
      <span>
        {scope.only
          ? `Showing ${scope.label} codes only`
          : "Showing every ICD-10 code"}
      </span>
      <button
        type="button"
        className="font-medium text-blue hover:underline"
        onClick={() => scope.setOnly(!scope.only)}
      >
        {scope.only ? "Show all codes" : `Only ${scope.label}`}
      </button>
    </div>
  );
}
