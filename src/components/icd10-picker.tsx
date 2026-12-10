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
import { usePracticeSpecialty } from "@/services/tariff";

/**
 * Search the South African ICD-10 list (MIT) on the server and pick one code.
 * Only codes schemes accept can be chosen, so there is no free-text entry.
 * Codes that cannot be a main diagnosis are marked "Secondary only".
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
  // Codes in the practice's specialty (from its BHF discipline) come first.
  const specialty = usePracticeSpecialty();
  const { items, isLoading, isError } = useIcd10Search(query, { specialty });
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
        </Command>
      </PopoverContent>
    </Popover>
  );
}
