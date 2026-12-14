import { useEffect, useState } from "react";
import type { Ruler } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

/** A group of settings with a small heading, like the headings in the left column. */
export function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon?: typeof Ruler;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {Icon && <Icon className="h-3.5 w-3.5" />}
        {title}
      </h3>
      {children}
    </section>
  );
}

/** A slider with its exact value beside it, typeable: drag to feel it out, type to be precise. */
export function SliderField({
  label,
  value,
  min,
  max,
  suffix = "%",
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  disabled?: boolean;
  onChange: (n: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText((t) => (Number(t) === value ? t : String(value))), [value]);
  return (
    <div className={disabled ? "pointer-events-none opacity-40" : undefined}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <Label className="text-xs">{label}</Label>
        <div className="relative">
          <Input
            aria-label={`${label}, exact value`}
            inputMode="numeric"
            className="h-7 w-[72px] pr-6 text-right text-xs"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              const n = Number(e.target.value);
              if (n >= min && n <= max) onChange(n);
            }}
            onBlur={() => setText(String(value))}
          />
          <span className="pointer-events-none absolute right-2 top-1.5 text-[10px] text-muted-foreground">
            {suffix}
          </span>
        </div>
      </div>
      <Slider
        aria-label={label}
        min={min}
        max={max}
        step={1}
        value={[Math.min(max, Math.max(min, value))]}
        onValueChange={([n]) => onChange(n)}
      />
    </div>
  );
}

/** One-of-few choices as joined buttons: faster to read and hit than a drop-down. */
export function Seg<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg bg-muted p-0.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-w-0 flex-1 rounded-md px-1.5 py-1.5 text-xs font-medium transition-all ${
            o.value === value
              ? "bg-background text-foreground shadow"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A switch row: what it does, a switch, and optionally a colour picker for what it fills. */
export function SwitchRow({
  title,
  hint,
  checked,
  onChange,
  colour,
}: {
  title: string;
  hint?: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  colour?: { value: string; onChange: (hex: string) => void };
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-tight">{title}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {colour && (
        <input
          type="color"
          aria-label={`${title} colour`}
          value={colour.value}
          disabled={!checked}
          onChange={(e) => colour.onChange(e.target.value)}
          className="h-8 w-8 shrink-0 cursor-pointer rounded-full border bg-transparent p-0.5 disabled:opacity-40"
        />
      )}
      <Switch aria-label={title} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

/** A millimetre box that lets you clear and retype; only a sensible number is passed on. */
export function NumField({
  label,
  value,
  min,
  max,
  suffix = "mm",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  onChange: (n: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText((t) => (Number(t) === value ? t : String(value))), [value]);
  const bad = !(Number(text) >= min && Number(text) <= max);
  return (
    <div className="min-w-0 flex-1">
      <Label className="text-xs">{label}</Label>
      <div className="relative mt-1">
        <Input
          inputMode="decimal"
          className={`h-9 pr-9 ${bad ? "border-destructive" : ""}`}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value);
            if (n >= min && n <= max) onChange(n);
          }}
          onBlur={() => setText(String(value))}
        />
        <span className="pointer-events-none absolute right-2 top-2 text-xs text-muted-foreground">
          {suffix}
        </span>
      </div>
    </div>
  );
}
