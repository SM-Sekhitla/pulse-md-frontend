import { useState } from "react";
import { Plus } from "lucide-react";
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
import { formatZAR } from "@/lib/pricing";
import { useTariffSearch, type PracticeTariff } from "@/services/tariff";

/**
 * Search the platform tariff list and pick a code to add. Shows the rate the
 * practice would charge: its own rate, else the list's default, else "No rate".
 */
export function TariffPicker({
  onSelect,
  label = "Add tariff code",
  exclude = [],
  className = "",
}: {
  onSelect: (entry: PracticeTariff) => void;
  label?: string;
  /** Codes to leave out of the results, such as ones already added. */
  exclude?: string[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const { items, isLoading, isError } = useTariffSearch(open ? query : "");
  const results = items.filter((item) => !exclude.includes(item.code));

  let empty = "No tariff codes match.";
  if (isError) empty = "Tariff codes could not be loaded. Try again.";
  else if (isLoading) empty = "Searching...";

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <ActionButton
          type="button"
          role="combobox"
          aria-expanded={open}
          className={`inline-flex items-center gap-1.5 rounded-md border border-border bg-white px-3 py-1.5 text-[12.5px] font-medium text-navy hover:bg-surface ${className}`}
        >
          <Plus className="h-3.5 w-3.5" /> {label}
        </ActionButton>
      </PopoverTrigger>
      <PopoverContent
        className="w-[min(520px,calc(100vw-32px))] p-0"
        align="start"
      >
        <Command shouldFilter={false}>
          <CommandInput
            aria-label="Search tariff codes"
            placeholder="Code or description, e.g. 0190 or stitching"
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            <CommandEmpty>{empty}</CommandEmpty>
            <CommandGroup>
              {results.map((entry) => (
                <CommandItem
                  key={entry.code}
                  value={entry.code}
                  onSelect={() => {
                    onSelect(entry);
                    setOpen(false);
                    setQuery("");
                  }}
                >
                  <span className="w-14 shrink-0 font-mono font-semibold text-navy">
                    {entry.code}
                  </span>
                  <span
                    className="min-w-0 flex-1 break-words line-clamp-2"
                    title={entry.description}
                  >
                    {entry.description}
                  </span>
                  <span className="shrink-0 text-[11.5px] text-muted-foreground">
                    {entry.rate !== null ? formatZAR(entry.rate) : "No rate"}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
