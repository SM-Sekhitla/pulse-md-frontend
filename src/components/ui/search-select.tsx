import * as React from "react";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

/**
 * Project rule: every dropdown has a search field.
 *
 * Use this instead of a native <select> or the Radix Select. It takes the same
 * props and <option> children as <select>, and calls onChange with an event
 * whose target.value is the chosen value, so converting a select is a rename.
 */

interface ParsedOption {
  value: string;
  label: string;
  disabled: boolean;
}

function textOf(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return "";
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (React.isValidElement(node)) {
    return textOf((node.props as { children?: React.ReactNode }).children);
  }
  return "";
}

function parseOptions(children: React.ReactNode, out: ParsedOption[] = []) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const props = child.props as {
      value?: string | number;
      disabled?: boolean;
      children?: React.ReactNode;
    };
    if (child.type === "option") {
      const label = textOf(props.children).replace(/\s+/g, " ").trim();
      out.push({
        value: props.value === undefined ? label : String(props.value),
        label,
        disabled: !!props.disabled,
      });
    } else {
      // Fragments and <optgroup>: read the options inside.
      parseOptions(props.children, out);
    }
  });
  return out;
}

type NativeSelectProps = Omit<
  React.SelectHTMLAttributes<HTMLSelectElement>,
  "value" | "defaultValue" | "onChange" | "multiple" | "size"
>;

export interface SearchSelectProps extends NativeSelectProps {
  value?: string | number | readonly string[];
  onChange?: (event: React.ChangeEvent<HTMLSelectElement>) => void;
  searchPlaceholder?: string;
}

export function SearchSelect({
  value,
  onChange,
  children,
  className,
  disabled,
  required,
  id,
  name,
  searchPlaceholder = "Search...",
  "aria-label": ariaLabel,
}: SearchSelectProps) {
  const [open, setOpen] = React.useState(false);
  const options = React.useMemo(() => parseOptions(children), [children]);
  const current = value === undefined ? "" : String(value);
  const selected = options.find((o) => o.value === current);

  const choose = (next: string) => {
    setOpen(false);
    if (next === current) return;
    onChange?.({
      target: { value: next, name },
      currentTarget: { value: next, name },
    } as unknown as React.ChangeEvent<HTMLSelectElement>);
  };

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          disabled={disabled}
          data-placeholder={selected && selected.value !== "" ? undefined : ""}
          title={selected?.label}
          className={cn(
            "min-w-0 items-center justify-between gap-2 rounded-md border border-border bg-white px-3 py-2 text-left text-[13px] outline-none focus:border-blue disabled:cursor-not-allowed disabled:opacity-60 data-[placeholder]:text-muted-foreground",
            className,
            // After className so a "block" there cannot push the chevron onto its own line.
            "inline-flex",
          )}
        >
          <span className="min-w-0 flex-1 truncate">
            {selected?.label || " "}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      {/* Keeps the browser's required check working like a native select. */}
      {required && (
        <input
          tabIndex={-1}
          aria-hidden
          required
          name={name}
          value={current}
          onChange={() => undefined}
          className="pointer-events-none absolute h-0 w-0 opacity-0"
        />
      )}
      <PopoverContent
        align="start"
        className="w-[max(var(--radix-popover-trigger-width),14rem)] max-w-[calc(100vw-32px)] p-0"
      >
        <Command
          filter={(itemValue, search) =>
            itemValue.toLowerCase().includes(search.trim().toLowerCase())
              ? 1
              : 0
          }
        >
          <CommandInput placeholder={searchPlaceholder} autoFocus />
          <CommandList>
            <CommandEmpty>No matches found.</CommandEmpty>
            {options.map((option, index) => (
              <CommandItem
                key={`${option.value}-${index}`}
                // Search matches the visible label only. The index suffix keeps
                // equal labels distinct and sits after a separator.
                value={`${option.label}\u0001${index}`}
                disabled={option.disabled}
                onSelect={() => choose(option.value)}
              >
                <Check
                  className={cn(
                    "mr-2 h-4 w-4 shrink-0",
                    option.value === current ? "opacity-100" : "opacity-0",
                  )}
                />
                <span className="min-w-0 break-words">
                  {option.label || "(none)"}
                </span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
