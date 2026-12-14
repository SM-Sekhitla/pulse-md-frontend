import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Download,
  FileText,
  Frame,
  Loader2,
  Palette,
  Printer,
  Ruler,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NumField, Section, Seg, SliderField, SwitchRow } from "@/components/qr/controls";
import {
  BORDER_SCALE_MAX,
  BORDER_SCALE_MIN,
  DEFAULT_COLORS,
  DEFAULT_SHEET,
  FONT_SCALE_MAX,
  FONT_SCALE_MIN,
  LOGO_SCALE_MAX,
  LOGO_SCALE_MIN,
  QR_DESIGNS,
  QR_PRESETS,
  QR_SCALE_MAX,
  QR_SCALE_MIN,
  SHEET_PRESETS,
  contrastRatio,
  exportPdf,
  exportSheetSvg,
  exportSvg,
  labelCell,
  labelSvg,
  loadLogoDataUri,
  scanProblem,
  sheetGrid,
  svgDataUri,
  type ExportItem,
  type PdfLayout,
  type QrColors,
  type QrDesignId,
} from "@/lib/qr/designs";
import { PULSE_MARK, renderQrSvg } from "@/lib/qr/render";

const STORAGE_KEY = "pulse.qr.designer.v1";

type Saved = {
  design: QrDesignId;
  colors: Partial<Record<QrDesignId, QrColors>>;
  logo: "pulse" | "practice";
  widthMm: number;
  heightMm: number;
  /** Name and code text size, % of the design's own. */
  nameScale: number;
  codeScale: number;
  qrScale: number;
  logoScale: number;
  showName: boolean;
  showCode: boolean;
  /** Cut each label down to its shape: no dead space around a circle when packed. */
  trim: boolean;
  fillLabel: boolean;
  fillCode: boolean;
  /** Border lines: undefined keeps the design's own, 0 none, 1 to 3. */
  borderLines?: number;
  borderScale: number;
  /** The printer's sheet (or roll length) the labels are packed onto. */
  sheetW: number;
  sheetH: number;
  marginMm: number;
  gapMm: number;
  copies: number;
};

const DEFAULTS: Saved = {
  design: "poster",
  colors: {},
  logo: "pulse",
  widthMm: 90,
  heightMm: 126,
  nameScale: 100,
  codeScale: 100,
  qrScale: 100,
  logoScale: 100,
  showName: true,
  showCode: true,
  trim: true,
  fillLabel: true,
  fillCode: true,
  borderScale: 100,
  sheetW: 210,
  sheetH: 297,
  marginMm: DEFAULT_SHEET.marginMm,
  gapMm: DEFAULT_SHEET.gapMm,
  copies: 1,
};

function loadSaved(): Saved {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Saved>) };
  } catch {
    /* no storage: the editor still works, it just does not remember */
  }
  return DEFAULTS;
}

const COLOR_FIELDS: { key: keyof QrColors; label: string }[] = [
  { key: "qrStart", label: "Code, start" },
  { key: "qrEnd", label: "Code, end" },
  { key: "qrBg", label: "Behind the code" },
  { key: "frame", label: "Ring / border" },
  { key: "paper", label: "Label background" },
  { key: "text", label: "Text" },
];

/**
 * The QR code editor: pick a design, choose its colours and print size, and export a vector PDF or SVG files. Each
 * design remembers its own colours in this browser. Ported from the smart-clean designer; see lib/qr.
 */
export function QrDesigner({
  open,
  onOpenChange,
  value,
  name,
  caption,
  practiceLogo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What the code opens. */
  value: string;
  /** The large line on the label. */
  name: string;
  /** The smaller line under it. */
  caption: string;
  practiceLogo?: string | null;
}) {
  const [saved, setSaved] = useState<Saved>(loadSaved);
  const [busy, setBusy] = useState<null | "pdf" | "svg" | "sheet">(null);
  const [progress, setProgress] = useState(0);
  const [layout, setLayout] = useState<PdfLayout>("single");
  const [panel, setPanel] = useState<"look" | "print">("look");
  const [logos, setLogos] = useState<{ pulse: string | null; practice: string | null }>({ pulse: null, practice: null });

  const design = saved.design;
  const colors = saved.colors[design] ?? DEFAULT_COLORS;
  const colorsFor = (id: QrDesignId) => saved.colors[id] ?? DEFAULT_COLORS;
  const problem = scanProblem(colors);
  const logo = (saved.logo === "practice" && logos.practice) || logos.pulse;

  const update = (next: Partial<Saved>) => {
    const merged = { ...saved, ...next };
    setSaved(merged);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {
      /* not remembered */
    }
  };
  const setColors = (patch: Partial<QrColors>) =>
    update({ colors: { ...saved.colors, [design]: { ...colors, ...patch } } });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void Promise.all([
      loadLogoDataUri(PULSE_MARK),
      practiceLogo ? loadLogoDataUri(practiceLogo) : null,
    ]).then(([pulse, practice]) => !cancelled && setLogos({ pulse, practice }));
    return () => {
      cancelled = true;
    };
  }, [open, practiceLogo]);

  const rawQr = useMemo(() => (open && value ? renderQrSvg(value) : null), [open, value]);
  const label = { name, code: caption };
  // Everything that shapes a label apart from its design and colours; shared by the preview and every export.
  const labelOpts = {
    widthMm: saved.widthMm,
    heightMm: saved.heightMm,
    nameScale: saved.nameScale,
    codeScale: saved.codeScale,
    qrScale: saved.qrScale,
    logoScale: saved.logoScale,
    showName: saved.showName,
    showCode: saved.showCode,
    trim: saved.trim,
    fillLabel: saved.fillLabel,
    fillCode: saved.fillCode,
    borderLines: saved.borderLines,
    borderScale: saved.borderScale,
  };
  const preview = (id: QrDesignId) =>
    rawQr ? svgDataUri(labelSvg(id, colorsFor(id), label, rawQr, logo, { ...labelOpts, pixels: true })) : "";

  const cell = labelCell(design, saved.widthMm, saved.heightMm, saved.trim);
  const heightMm = cell.h;
  const sheet = { widthMm: saved.sheetW, heightMm: saved.sheetH, marginMm: saved.marginMm, gapMm: saved.gapMm };
  const perSheet = sheetGrid(sheet, cell.w, heightMm).perSheet;
  const sheetCount = Math.max(1, Math.ceil(saved.copies / perSheet));
  const presetId = SHEET_PRESETS.find((p) => p.w === saved.sheetW && p.h === saved.sheetH)?.id ?? "custom";

  const run = async (kind: "pdf" | "svg" | "sheet") => {
    if (problem) return toast.error(problem);
    setBusy(kind);
    setProgress(0);
    try {
      const item: ExportItem = { name, code: caption, value, logo };
      const items = Array.from({ length: kind === "svg" ? 1 : saved.copies }, () => item);
      const options = { ...labelOpts, sheet };
      if (kind === "pdf") await exportPdf(items, design, colors, { ...options, layout }, setProgress);
      else if (kind === "sheet") await exportSheetSvg(items, design, colors, options, setProgress);
      else await exportSvg(items, design, colors, setProgress, labelOpts);
      toast.success(kind === "pdf" ? "PDF ready." : kind === "sheet" ? "Sheet SVG ready." : "SVG ready.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not export");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-h-[92vh] max-w-6xl gap-0 overflow-hidden p-0 sm:max-w-6xl">
        <DialogHeader className="border-b p-5">
          <DialogTitle className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-primary" /> QR code designer
          </DialogTitle>
          <DialogDescription>
            Choose a design and its colours, then export a PDF or vector files to print.
          </DialogDescription>
        </DialogHeader>

        <div className="grid max-h-[calc(92vh-92px)] grid-cols-1 overflow-y-auto lg:grid-cols-[320px_1fr_300px] lg:overflow-hidden">
          {/* Design and colours */}
          <div className="space-y-5 border-b p-5 lg:overflow-y-auto lg:border-b-0 lg:border-r">
            <div>
              <Label className="mb-2 block text-xs uppercase text-muted-foreground">Design</Label>
              <div className="grid grid-cols-2 gap-2">
                {QR_DESIGNS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={d.id === design}
                    onClick={() => update({ design: d.id })}
                    className={`rounded-xl border p-2 text-left transition-colors ${
                      d.id === design ? "border-primary bg-primary/5" : "hover:bg-muted"
                    }`}
                  >
                    <div className="grid h-24 place-items-center rounded-lg bg-muted/50">
                      {rawQr && <img alt="" className="h-20 w-auto" src={preview(d.id)} />}
                    </div>
                    <p className="mt-1.5 text-sm font-semibold">{d.label}</p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label className="mb-2 block text-xs uppercase text-muted-foreground">Logo in the centre</Label>
              <Seg
                label="Logo in the centre"
                value={logos.practice ? saved.logo : "pulse"}
                options={[
                  { value: "pulse" as const, label: "PulseMD" },
                  ...(logos.practice ? [{ value: "practice" as const, label: "Practice logo" }] : []),
                ]}
                onChange={(v) => update({ logo: v })}
              />
              {!logos.practice && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Upload your practice logo in Settings to put it on the code.
                </p>
              )}
            </div>

            <div>
              <Label className="mb-2 block text-xs uppercase text-muted-foreground">
                Colours for this design
              </Label>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {QR_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    title={p.label}
                    onClick={() => setColors(p.colors)}
                    className="h-7 w-7 rounded-full border-2 border-card ring-1 ring-border"
                    style={{
                      background: `linear-gradient(135deg, ${p.colors.qrStart}, ${p.colors.frame})`,
                    }}
                    aria-label={`${p.label} colours`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                {COLOR_FIELDS.map((f) => (
                  <label key={f.key} className="flex items-center gap-2 text-xs">
                    <input
                      type="color"
                      value={colors[f.key]}
                      onChange={(e) => setColors({ [f.key]: e.target.value })}
                      className="h-8 w-8 shrink-0 cursor-pointer rounded border bg-transparent p-0.5"
                    />
                    <span className="leading-tight">{f.label}</span>
                  </label>
                ))}
              </div>
              {problem ? (
                <p className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
                  {problem}
                </p>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">
                  Scan contrast {contrastRatio(colors.qrStart, colors.qrBg).toFixed(1)}:1. It reads
                  well.
                </p>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="mt-1 px-0"
                onClick={() => setColors(DEFAULT_COLORS)}
              >
                Reset colours
              </Button>
            </div>
          </div>

          {/* Preview */}
          <div className="grid place-items-center gap-3 border-b bg-muted/30 p-5 lg:overflow-y-auto lg:border-b-0 lg:border-r">
            {rawQr && (
              <img
                alt="Preview of the label"
                className={`max-h-[52vh] w-auto max-w-full ${saved.fillLabel && saved.fillCode ? "drop-shadow-lg" : "rounded-md bg-[conic-gradient(#e5e7eb_25%,#fff_0_50%,#e5e7eb_0_75%,#fff_0)] bg-[length:20px_20px]"}`}
                src={preview(design)}
              />
            )}
            <p className="text-center text-xs text-muted-foreground">
              Printed {cell.w} × {heightMm} mm.
            </p>
          </div>

          {/* Label settings and export */}
          <div className="flex min-h-0 flex-col">
            <Tabs
              value={panel}
              onValueChange={(v) => setPanel(v as typeof panel)}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="border-b px-4 py-2">
                <TabsList className="grid h-10 w-full grid-cols-2">
                  <TabsTrigger value="look" className="gap-1.5">
                    <Ruler className="h-4 w-4" /> Label
                  </TabsTrigger>
                  <TabsTrigger value="print" className="gap-1.5">
                    <Printer className="h-4 w-4" /> Sheet
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent
                value="look"
                className="mt-0 min-h-0 flex-1 space-y-6 overflow-y-auto p-4"
              >
                <Section title="Size" icon={Ruler}>
                  <div className="flex items-end gap-2">
                    <NumField
                      label="Width"
                      value={saved.widthMm}
                      min={10}
                      max={1000}
                      onChange={(n) => update({ widthMm: n })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="mb-0.5 h-8 w-8 shrink-0"
                      aria-label="Swap width and height"
                      onClick={() => update({ widthMm: saved.heightMm, heightMm: saved.widthMm })}
                    >
                      <ArrowLeftRight className="h-4 w-4" />
                    </Button>
                    <NumField
                      label="Height"
                      value={saved.heightMm}
                      min={10}
                      max={1000}
                      onChange={(n) => update({ heightMm: n })}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[40, 50, 60, 80, 90].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => update({ widthMm: n, heightMm: n })}
                        className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                          saved.widthMm === n && saved.heightMm === n
                            ? "border-primary bg-primary/10 text-primary"
                            : "text-muted-foreground hover:border-primary/50 hover:text-foreground"
                        }`}
                      >
                        {n} × {n}
                      </button>
                    ))}
                  </div>
                  <SwitchRow
                    title="Trim to the shape"
                    hint="Cuts each label down to the circle or card itself, so sheets pack with no empty corners."
                    checked={saved.trim}
                    onChange={(on) => update({ trim: on })}
                  />
                  <p className="text-xs text-muted-foreground">
                    The design is fitted inside the box, never stretched.
                  </p>
                </Section>

                <Section title="Code and logo">
                  <SliderField
                    label="QR code size"
                    value={saved.qrScale}
                    min={QR_SCALE_MIN}
                    max={QR_SCALE_MAX}
                    onChange={(n) => update({ qrScale: n })}
                  />
                  <SliderField
                    label="Logo size"
                    value={saved.logoScale}
                    min={LOGO_SCALE_MIN}
                    max={LOGO_SCALE_MAX}
                    onChange={(n) => update({ logoScale: n })}
                  />
                </Section>

                <Section title="Text" icon={FileText}>
                  <SwitchRow
                    title="Name"
                    checked={saved.showName}
                    onChange={(on) => update({ showName: on })}
                  />
                  <SliderField
                    label="Name size"
                    value={saved.nameScale}
                    min={FONT_SCALE_MIN}
                    max={FONT_SCALE_MAX}
                    disabled={!saved.showName}
                    onChange={(n) => update({ nameScale: n })}
                  />
                  <SwitchRow
                    title="Code"
                    checked={saved.showCode}
                    onChange={(on) => update({ showCode: on })}
                  />
                  <SliderField
                    label="Code size"
                    value={saved.codeScale}
                    min={FONT_SCALE_MIN}
                    max={FONT_SCALE_MAX}
                    disabled={!saved.showCode}
                    onChange={(n) => update({ codeScale: n })}
                  />
                </Section>

                <Section title="Border" icon={Frame}>
                  <Seg
                    label="Border lines"
                    value={saved.borderLines === undefined ? -1 : saved.borderLines}
                    options={[
                      { value: -1, label: "Design's" },
                      { value: 0, label: "None" },
                      { value: 1, label: "Single" },
                      { value: 2, label: "Double" },
                      { value: 3, label: "Triple" },
                    ]}
                    onChange={(v) => update({ borderLines: v === -1 ? undefined : v })}
                  />
                  <SliderField
                    label="Thickness"
                    value={saved.borderScale}
                    min={BORDER_SCALE_MIN}
                    max={BORDER_SCALE_MAX}
                    disabled={saved.borderLines === 0}
                    onChange={(n) => update({ borderScale: n })}
                  />
                </Section>

                <Section title="Fill" icon={Palette}>
                  <SwitchRow
                    title="Inside the shape"
                    hint="Outside the shape is always clear."
                    checked={saved.fillLabel}
                    onChange={(on) => update({ fillLabel: on })}
                    colour={{ value: colors.paper, onChange: (hex) => setColors({ paper: hex }) }}
                  />
                  <SwitchRow
                    title="Behind the code"
                    hint="Off lets what is under the label show through."
                    checked={saved.fillCode}
                    onChange={(on) => update({ fillCode: on })}
                    colour={{ value: colors.qrBg, onChange: (hex) => setColors({ qrBg: hex }) }}
                  />
                </Section>
              </TabsContent>

              <TabsContent
                value="print"
                className="mt-0 min-h-0 flex-1 space-y-6 overflow-y-auto p-4"
              >
                <Section title="Copies">
                  <NumField
                    label="How many to print"
                    value={saved.copies}
                    min={1}
                    max={500}
                    suffix="×"
                    onChange={(n) => update({ copies: Math.round(n) })}
                  />
                </Section>
                <Section title="PDF layout" icon={Printer}>
                  <Seg
                    label="PDF layout"
                    value={layout}
                    options={[
                      { value: "sheet" as PdfLayout, label: "Packed onto sheets" },
                      { value: "single" as PdfLayout, label: "One per page" },
                    ]}
                    onChange={setLayout}
                  />
                </Section>
                {layout === "sheet" ? (
                  <Section title="Sheet">
                    <div className="grid grid-cols-3 gap-1.5">
                      {SHEET_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => update({ sheetW: p.w, sheetH: p.h })}
                          className={`rounded-lg border px-2 py-2 text-center text-xs transition-colors ${
                            presetId === p.id
                              ? "border-primary bg-primary/10 text-primary"
                              : "text-muted-foreground hover:border-primary/50 hover:text-foreground"
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <NumField
                        label="Sheet width"
                        value={saved.sheetW}
                        min={20}
                        max={5000}
                        onChange={(n) => update({ sheetW: n })}
                      />
                      <NumField
                        label="Sheet length"
                        value={saved.sheetH}
                        min={20}
                        max={5000}
                        onChange={(n) => update({ sheetH: n })}
                      />
                      <NumField
                        label="Edge margin"
                        value={saved.marginMm}
                        min={0}
                        max={100}
                        onChange={(n) => update({ marginMm: n })}
                      />
                      <NumField
                        label="Gap between"
                        value={saved.gapMm}
                        min={0}
                        max={100}
                        onChange={(n) => update({ gapMm: n })}
                      />
                    </div>
                    <div className="rounded-lg border bg-muted/40 p-3 text-center">
                      <p className="text-2xl font-semibold leading-none">{perSheet}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        per sheet at {cell.w} × {heightMm} mm
                        {` · ${saved.copies} cop${saved.copies === 1 ? "y fills" : "ies fill"} ${sheetCount} sheet${sheetCount === 1 ? "" : "s"}`}
                      </p>
                    </div>
                  </Section>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Each copy gets its own {cell.w} × {heightMm} mm page.
                  </p>
                )}
              </TabsContent>
            </Tabs>

            <div className="space-y-2 border-t bg-muted/20 p-4">
              <Button className="w-full" disabled={!!busy} onClick={() => run("pdf")}>
                {busy === "pdf" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
                {busy === "pdf" ? `Making PDF ${progress}/${saved.copies}` : "Export PDF"}
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  title="Every copy laid out on the printer's sheet, as vector SVG in millimetres. Opens in CorelDRAW."
                  disabled={!!busy}
                  onClick={() => run("sheet")}
                >
                  {busy === "sheet" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                  Sheet SVG
                </Button>
                <Button variant="outline" title="One SVG file of the label." disabled={!!busy} onClick={() => run("svg")}>
                  {busy === "svg" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                  SVG
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
