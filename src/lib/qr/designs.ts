import { renderQrSvg } from "@/lib/qr/render";

/**
 * QR label designs, their colours and the exports.
 *
 * The code itself always comes from the styled renderer (lib/qr/render: rounded modules, square finders, the logo in a
 * cleared centre, error correction H). It is recoloured here by swapping its two gradient stops and its ground, never
 * redrawn, so every design keeps the same geometry. A design only adds a frame, a name and a code around it.
 * Everything is built as plain SVG, so the same string is the vector export, the PDF source (via svg2pdf) and the
 * preview.
 */

export type QrDesignId = "badge" | "card" | "poster" | "plain";

export type QrColors = {
  /** The gradient runs from `qrStart` to `qrEnd` across the code. Both must be dark against `qrBg`. */
  qrStart: string;
  qrEnd: string;
  /** Behind the code itself. Must be lighter than the code. */
  qrBg: string;
  /** The ring, border or header band of the design. */
  frame: string;
  /** The label's own background, behind the name and code text. */
  paper: string;
  text: string;
};

export type QrDesign = {
  id: QrDesignId;
  label: string;
  blurb: string;
  /** Size of the drawing in its own units; the printed size is chosen at export. */
  w: number;
  h: number;
};

export const QR_DESIGNS: QrDesign[] = [
  {
    id: "badge",
    label: "Round badge",
    blurb: "A round sticker with a coloured ring.",
    w: 400,
    h: 400,
  },
  {
    id: "card",
    label: "Card",
    blurb: "A rounded card with the name above the code.",
    w: 400,
    h: 470,
  },
  { id: "poster", label: "Poster", blurb: "A header band that says Scan me.", w: 400, h: 560 },
  {
    id: "plain",
    label: "Plain",
    blurb: "Just the code, with the name and code below.",
    w: 360,
    h: 440,
  },
];

export type QrPreset = { id: string; label: string; colors: QrColors };
const preset = (id: string, label: string, a: string, b: string, frame: string): QrPreset => ({
  id,
  label,
  colors: { qrStart: a, qrEnd: b, qrBg: "#ffffff", frame, paper: "#ffffff", text: "#111111" },
});
export const QR_PRESETS: QrPreset[] = [
  preset("pulse", "PulseMD", "#0f1f3d", "#1d4ed8", "#0f1f3d"),
  preset("teal", "Teal", "#006a94", "#01766f", "#006a94"),
  preset("midnight", "Midnight", "#1b2a4a", "#34406b", "#1b2a4a"),
  preset("forest", "Forest", "#1f6b4a", "#14452f", "#1f6b4a"),
  preset("berry", "Berry", "#8a2250", "#5c1236", "#8a2250"),
  preset("mono", "Black", "#111111", "#333333", "#111111"),
];
export const DEFAULT_COLORS: QrColors = QR_PRESETS[0].colors;

// ---- Colour checks ----

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Contrast a phone camera needs (3.5:1), plus dark-on-light, which reads best. */
export const MIN_QR_CONTRAST = 3.5;
export function scanProblem(colors: QrColors): string | null {
  for (const dot of [colors.qrStart, colors.qrEnd]) {
    if (luminance(dot) >= luminance(colors.qrBg))
      return "The code must be darker than its background.";
    if (contrastRatio(dot, colors.qrBg) < MIN_QR_CONTRAST)
      return "The code and its background are too close in colour to scan reliably. Pick a darker code or a lighter background.";
  }
  return null;
}

// ---- Building the SVG ----

const esc = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/** Fits a line into a width without measuring text: shrinks the font, then cuts, so it can never spill off a label. */
function fitText(
  text: string,
  size: number,
  maxWidth: number,
  factor = 0.58,
): { text: string; size: number } {
  const needed = text.length * size * factor;
  if (needed <= maxWidth) return { text, size };
  const shrunk = Math.max(size * 0.6, maxWidth / (text.length * factor));
  const chars = Math.floor(maxWidth / (shrunk * factor));
  return {
    text: chars >= text.length ? text : `${text.slice(0, Math.max(1, chars - 1))}…`,
    size: shrunk,
  };
}

/** The rendered code, recoloured. Returns its inner markup and its module size, or null if it is not the SVG we expect. */
function recolour(
  svg: string,
  colors: QrColors,
  transparent = false,
): { inner: string; size: number } | null {
  const open = /^\s*<svg[^>]*viewBox="0 0 (\d+(?:\.\d+)?) \d+(?:\.\d+)?"[^>]*>/i.exec(svg);
  if (!open) return null;
  let inner = svg.slice(open[0].length).replace(/<\/svg>\s*$/i, "");
  let stops = 0;
  inner = inner.replace(
    /stop-color="[^"]*"/g,
    () => `stop-color="${stops++ === 0 ? colors.qrStart : colors.qrEnd}"`,
  );
  // The explicit ground rect: the first full-size rect.
  inner = inner.replace(/<rect width="[\d.]+" height="[\d.]+" fill="#ffffff"\/>/i, (m) =>
    m.replace('fill="#ffffff"', `fill="${colors.qrBg}"`),
  );
  if (transparent) {
    // No ground: drop it, and turn each finder's ring-plus-white-gap into one hollow shape so the gap is see-through
    // too (it was a white square over a dark one). The geometry, and so the scan, is unchanged.
    inner = inner.replace(/<rect width="[\d.]+" height="[\d.]+" fill="[^"]*"\/>/i, "");
    inner = inner.replace(
      /<rect x="([\d.]+)" y="([\d.]+)" width="7" height="7" fill="([^"]*)"\/><rect [^>]*width="5" height="5" fill="#ffffff"\/>/gi,
      (_m, x, y, fill) =>
        `<path fill-rule="evenodd" fill="${fill}" d="M${x} ${y}h7v7h-7zM${+x + 1} ${+y + 1}h5v5h-5z"/>`,
    );
  }
  return { inner, size: Number(open[1]) };
}

/**
 * Puts another logo in the centre of the renderer's code. The renderer clears a box for the lockup and fits whatever is
 * drawn there inside it (`meet`), so a logo of any shape stays inside the cleared area and the code still scans.
 */
function swapLogo(svg: string, logo?: string | null): string {
  if (!logo) return svg;
  return svg.replace(
    /(<image\b[^>]*?\bhref=")[^"]*(")/i,
    (_m, a: string, b: string) => `${a}${logo}${b}`,
  );
}

const logoCache = new Map<string, Promise<string | null>>();
/** Any logo (URL or data URI) as a small PNG data URI, so an exported file is self-contained. Null if unreadable. */
export function loadLogoDataUri(url: string): Promise<string | null> {
  let hit = logoCache.get(url);
  if (!hit) {
    hit = (async () => {
      try {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.src = url;
        await image.decode();
        // Shrink big photos: the logo prints about 25 mm wide. SVG logos without a size get 512 px.
        const w = image.naturalWidth || 512;
        const h = image.naturalHeight || 512;
        const scale = Math.min(1, 512 / Math.max(w, h));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL("image/png");
      } catch {
        return null;
      }
    })();
    logoCache.set(url, hit);
  }
  return hit;
}

/**
 * Resizes the centre logo about its own centre. Smaller needs nothing more. Bigger than the renderer's clearing also
 * clears the data dots under the extra area (the same rule the renderer uses: a dot goes if its centre is inside the
 * logo's box plus one module), so the logo never sits on top of live code. The error correction (level H) absorbs
 * that, up to the limit LOGO_SCALE_MAX holds it to.
 */
function scaleLogo(inner: string, pct: number): string {
  const f = clampPct(pct, LOGO_SCALE_MIN, LOGO_SCALE_MAX, 100) / 100;
  if (f === 1) return inner;
  let box: { cx: number; cy: number; w: number; h: number } | null = null;
  let out = inner.replace(
    /<image\b([^>]*?)\bx="([\d.]+)"([^>]*?)\by="([\d.]+)"([^>]*?)\bwidth="([\d.]+)"([^>]*?)\bheight="([\d.]+)"/i,
    (_m, a, x, b, y, c, w, d, h) => {
      const [nx, ny, nw, nh] = [+x, +y, +w, +h];
      const w2 = nw * f;
      const h2 = nh * f;
      box = { cx: nx + nw / 2, cy: ny + nh / 2, w: w2, h: h2 };
      return `<image${a}x="${(nx + (nw - w2) / 2).toFixed(3)}"${b}y="${(ny + (nh - h2) / 2).toFixed(3)}"${c}width="${w2.toFixed(3)}"${d}height="${h2.toFixed(3)}"`;
    },
  );
  if (f > 1 && box) {
    const { cx, cy, w, h } = box as { cx: number; cy: number; w: number; h: number };
    out = out.replace(/<rect x="(\d+)" y="(\d+)" width="1" height="1"[^>]*\/>/g, (m, x, y) =>
      Math.abs(+x + 0.5 - cx) <= w / 2 + 1 && Math.abs(+y + 0.5 - cy) <= h / 2 + 1 ? "" : m,
    );
  }
  return out;
}

/**
 * The code placed as a plain group (translate + scale) rather than a nested <svg>. CorelDRAW drops or misplaces nested
 * viewports, and it only reads an image's `xlink:href`, never the bare SVG 2 `href` the renderer writes, which is why the
 * centre logo vanished there. Every other reader (browsers, Illustrator, Inkscape, svg2pdf) handles this form too.
 */
function placeQr(
  qrSvg: string,
  colors: QrColors,
  x: number,
  y: number,
  side: number,
  logoPct = 100,
  transparent = false,
): string {
  const q = recolour(qrSvg, colors, transparent);
  if (!q) return "";
  const inner = scaleLogo(q.inner, logoPct).replace(
    /(<image\b[^>]*?)\s(?:xlink:)?href="/gi,
    '$1 xlink:href="',
  );
  return `<g transform="translate(${x} ${y}) scale(${(side / q.size).toFixed(6)})">${inner}</g>`;
}

const FONT = 'font-family="Arial, Helvetica, sans-serif"';

export type LabelOptions = {
  /** Printed width in mm; when set the SVG carries real-world dimensions. */
  widthMm?: number;
  /** Printed height in mm. The design is never stretched: it is scaled to fit the box and centred in it. */
  heightMm?: number;
  /** Keep pixel width and height attributes (for previews) even when a printed size is given. */
  pixels?: boolean;
  /** Name and code text sizes as a percentage of the design's own (100 = as designed), each its own. */
  nameScale?: number;
  codeScale?: number;
  /** The QR code's size as a percentage of the design's own; the text moves and resizes with it. */
  qrScale?: number;
  /** The centre logo's size as a percentage of the renderer's own (above 100 clears more of the code under it). */
  logoScale?: number;
  /** Show the name / the code under the QR. Both false leaves just the QR code. */
  showName?: boolean;
  showCode?: boolean;
  /** false: nothing is filled inside the shape (badge circle, card, ...), so only the ink prints. Default true. Outside the shape is always clear. */
  fillLabel?: boolean;
  /** false: no ground behind the code itself, so what is under the label shows through. Default true. */
  fillCode?: boolean;
  /** Cut the label box down to the shape itself (a badge becomes a true circle's square), so labels pack with no dead space. */
  trim?: boolean;
  /** How many border lines: 0 none, 1 single, 2 double, 3 triple. Absent keeps the design's own border. */
  borderLines?: number;
  /** Border line thickness as a percentage of the design's own (double and triple lines are drawn finer). */
  borderScale?: number;
};
export const BORDER_SCALE_MIN = 25;
export const BORDER_SCALE_MAX = 400;
/** Each design's own border: the line count and thickness it is drawn with, in the design's units. */
const BORDERS: Record<QrDesignId, { lines: number; thick: number }> = {
  badge: { lines: 1, thick: 12 },
  card: { lines: 1, thick: 10 },
  poster: { lines: 1, thick: 6 },
  plain: { lines: 0, thick: 6 },
};
/** The outer shape of each design, which the border lines are drawn inward from. */
const SHAPES: Record<QrDesignId, { kind: "circle" | "rect"; w: number; h: number; r: number }> = {
  badge: { kind: "circle", w: 400, h: 400, r: 200 },
  card: { kind: "rect", w: 400, h: 470, r: 35 },
  poster: { kind: "rect", w: 400, h: 560, r: 33 },
  plain: { kind: "rect", w: 360, h: 440, r: 0 },
};
export const QR_SCALE_MIN = 40;
export const QR_SCALE_MAX = 120;
export const LOGO_SCALE_MIN = 40;
export const LOGO_SCALE_MAX = 140;
const clampPct = (pct: number | undefined, lo: number, hi: number, fallback: number) =>
  Math.min(hi, Math.max(lo, Number.isFinite(pct) ? pct! : fallback));

type Layout = {
  cx: number;
  /** The free area the QR and its text are centred in. */
  top: number;
  bottom: number;
  qr: number;
  /** The widest the code may be drawn at this design, before the border takes its share. */
  maxSide: number;
  nameSize: number;
  codeSize: number;
  nameW: number;
  codeW: number;
  nameCap: number;
  codeCap: number;
  /** The card puts the name above the code; the others put both underneath. */
  nameAbove: boolean;
};
const LAYOUTS: Record<QrDesignId, Layout> = {
  badge: {
    cx: 200,
    top: 30,
    bottom: 370,
    qr: 232,
    maxSide: 262,
    nameSize: 28,
    codeSize: 18,
    nameW: 250,
    codeW: 232,
    nameCap: 290,
    codeCap: 236,
    nameAbove: false,
  },
  card: {
    cx: 200,
    top: 26,
    bottom: 444,
    qr: 300,
    maxSide: 340,
    nameSize: 34,
    codeSize: 20,
    nameW: 330,
    codeW: 330,
    nameCap: 370,
    codeCap: 370,
    nameAbove: true,
  },
  poster: {
    cx: 200,
    top: 134,
    bottom: 546,
    qr: 320,
    maxSide: 350,
    nameSize: 34,
    codeSize: 20,
    nameW: 340,
    codeW: 340,
    nameCap: 370,
    codeCap: 370,
    nameAbove: false,
  },
  plain: {
    cx: 180,
    top: 0,
    bottom: 440,
    qr: 360,
    maxSide: 360,
    nameSize: 28,
    codeSize: 18,
    nameW: 330,
    codeW: 330,
    nameCap: 340,
    codeCap: 340,
    nameAbove: false,
  },
};

export const FONT_SCALE_MIN = 50;
export const FONT_SCALE_MAX = 300;
const clampFontScale = (pct?: number) =>
  Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, Number.isFinite(pct) ? pct! : 100)) / 100;

/**
 * The size of one label cell in mm. Without `trim` it is the box asked for; with it, the design fitted inside that box
 * (the shape's own proportions), so a round badge in a 40 x 60 box is a 40 x 40 cell and sheets pack with no dead space.
 */
export function labelCell(
  designId: QrDesignId,
  widthMm: number,
  heightMm: number,
  trim?: boolean,
): { w: number; h: number } {
  if (!trim) return { w: widthMm, h: heightMm };
  const d = QR_DESIGNS.find((x) => x.id === designId)!;
  const k = Math.min(widthMm / d.w, heightMm / d.h);
  return { w: +(d.w * k).toFixed(3), h: +(d.h * k).toFixed(3) };
}

/** One finished label as a standalone SVG, in the design's own units (see QrDesign.w and .h). */
export function labelSvg(
  designId: QrDesignId,
  colors: QrColors,
  label: { name: string; code: string },
  rawQrSvg: string,
  /** A data URI to put in the centre instead of the PulseMD mark. */
  logo?: string | null,
  opts: LabelOptions = {},
): string {
  const qrSvg = swapLogo(rawQrSvg, logo);
  const d = QR_DESIGNS.find((x) => x.id === designId)!;
  const { w, h } = d;
  // The label box: the design is scaled to fit it and centred, never stretched, so the code stays square. The
  // viewBox is widened (or heightened) to the box's shape; the extra is transparent.
  const asked = opts.widthMm
    ? labelCell(designId, opts.widthMm, opts.heightMm ?? (opts.widthMm * h) / w, opts.trim)
    : null;
  const boxW = asked?.w ?? 0;
  const boxH = asked?.h ?? 0;
  let vb = `0 0 ${w} ${h}`;
  if (boxW > 0 && boxH > 0) {
    const k = Math.min(boxW / w, boxH / h);
    const vw = boxW / k;
    const vh = boxH / k;
    vb = `${+((w - vw) / 2).toFixed(3)} ${+((h - vh) / 2).toFixed(3)} ${+vw.toFixed(3)} ${+vh.toFixed(3)}`;
  }
  // With a printed size the file opens at that real size (mm) in CorelDRAW and Illustrator, not at 400 px.
  const sizeAttrs =
    boxW > 0 && boxH > 0 && !opts.pixels
      ? `width="${boxW}mm" height="${+boxH.toFixed(3)}mm"`
      : `width="${w}" height="${h}"`;
  const head = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb}" ${sizeAttrs} role="img" aria-label="${esc(label.name)}">`;
  // The QR code, then the name and code text under (or, on the card, above) it, are stacked and centred in the
  // design's free area, so changing the QR size, the text sizes or hiding a line re-flows everything together.
  const noPaper = opts.fillLabel === false;
  const noGround = opts.fillCode === false;
  const B = BORDERS[designId];
  const nLines = Math.round(clampPct(opts.borderLines, 0, 3, B.lines));
  // Double and triple borders are drawn finer so they stay delicate; the thickness setting scales them all.
  const lineW =
    B.thick *
    (clampPct(opts.borderScale, BORDER_SCALE_MIN, BORDER_SCALE_MAX, 100) / 100) *
    (nLines > 1 ? 0.4 : 1);
  const lineGap = Math.max(2, lineW);
  const borderTotal = nLines ? nLines * lineW + (nLines - 1) * lineGap : 0;
  // What the border takes beyond what the design's own border already left free.
  const grow = Math.max(0, borderTotal - (B.lines ? B.thick : 0));
  const base = LAYOUTS[designId];
  const L = {
    ...base,
    top: base.top + (designId === "poster" ? 0 : grow),
    bottom: base.bottom - grow,
    maxSide: base.maxSide - 2 * grow,
    nameW: base.nameW - 2 * grow,
    codeW: base.codeW - 2 * grow,
    nameCap: base.nameCap - 2 * grow,
    codeCap: base.codeCap - 2 * grow,
  };
  const qrReq = clampPct(opts.qrScale, QR_SCALE_MIN, QR_SCALE_MAX, 100) / 100;
  const lines = (
    [
      ["name", opts.showName !== false && label.name.trim() !== "", opts.nameScale],
      ["code", opts.showCode !== false && label.code.trim() !== "", opts.codeScale],
    ] as const
  )
    .filter(([, on]) => on)
    .map(([kind, , pct]) => {
      const scale = clampFontScale(pct);
      const t = kind === "name" ? label.name : label.code;
      const maxW = kind === "name" ? L.nameW : L.codeW;
      const cap = kind === "name" ? L.nameCap : L.codeCap;
      // Growing a line may use more of the label's width (up to `cap`, the widest the shape allows there) rather
      // than being shrunk straight back to fit; shrinking never needs more. Text follows the QR's size.
      const room = scale > 1 ? Math.max(maxW, Math.min(maxW * scale, cap)) : maxW;
      // The code line is bold capitals and digits, which run wider than a name.
      const f = fitText(
        t,
        (kind === "name" ? L.nameSize : L.codeSize) * scale * qrReq,
        room,
        kind === "code" ? 0.72 : 0.62,
      );
      return { ...f, kind, height: f.size * 1.2 };
    });
  const GAP = 10;
  const above = L.nameAbove ? lines.filter((l) => l.kind === "name") : [];
  const below = lines.filter((l) => !above.includes(l));
  const groupH = (g: typeof lines) =>
    g.length ? g.reduce((n, l, i) => n + l.height + (i ? 4 : 0), 0) + GAP : 0;
  const avail = L.bottom - L.top;
  // A bigger code can never push the text out of the frame: it gives way first.
  const side = Math.max(
    40,
    Math.min(L.qr * qrReq, L.maxSide, avail - groupH(above) - groupH(below)),
  );
  const total = side + groupH(above) + groupH(below);
  let cursor = L.top + (avail - total) / 2;
  const textSvg = (l: (typeof lines)[number], y: number) =>
    `<text x="${L.cx}" y="${(y + l.size * 0.95).toFixed(1)}" ${FONT} font-size="${l.size.toFixed(1)}" font-weight="700" fill="${colors.text}" text-anchor="middle">${esc(l.text)}</text>`;
  let content = "";
  const place = (l: (typeof lines)[number]) => {
    content += textSvg(l, cursor);
    cursor += l.height + 4;
  };
  above.forEach(place);
  if (above.length) cursor += GAP - 4;
  content += placeQr(qrSvg, colors, L.cx - side / 2, cursor, side, opts.logoScale, noGround);
  cursor += side + GAP;
  below.forEach(place);
  const sh = SHAPES[designId];
  const fill = colors.paper;
  let body = noPaper
    ? ""
    : sh.kind === "circle"
      ? `<circle cx="${sh.w / 2}" cy="${sh.h / 2}" r="${sh.r}" fill="${fill}"/>`
      : `<rect width="${sh.w}" height="${sh.h}" rx="${sh.r}" fill="${fill}"/>`;
  if (designId === "poster") {
    const onBand =
      contrastRatio("#ffffff", colors.frame) >= contrastRatio("#111111", colors.frame)
        ? "#ffffff"
        : "#111111";
    body +=
      `<path d="M0 33a33 33 0 0 1 33-33h334a33 33 0 0 1 33 33v87H0z" fill="${colors.frame}"/>` +
      `<text x="200" y="80" ${FONT} font-size="44" font-weight="700" fill="${onBand}" text-anchor="middle" letter-spacing="2">SCAN ME</text>`;
  }
  // Border lines, outermost first, each inset from the shape's edge.
  for (let i = 0; i < nLines; i++) {
    const inset = i * (lineW + lineGap) + lineW / 2;
    const stroke = `fill="none" stroke="${colors.frame}" stroke-width="${+lineW.toFixed(2)}"`;
    body +=
      sh.kind === "circle"
        ? `<circle cx="${sh.w / 2}" cy="${sh.h / 2}" r="${+(sh.r - inset).toFixed(2)}" ${stroke}/>`
        : `<rect x="${+inset.toFixed(2)}" y="${+inset.toFixed(2)}" width="${+(sh.w - 2 * inset).toFixed(2)}" height="${+(sh.h - 2 * inset).toFixed(2)}" rx="${+Math.max(0, sh.r - inset).toFixed(2)}" ${stroke}/>`;
  }
  return `${head}${body}${content}</svg>`;
}

export const svgDataUri = (svg: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

// ---- Exports ----

export type ExportItem = {
  name: string;
  code: string;
  value: string;
  /** Centre logo as a data URI. */
  logo?: string | null;
};
export type PdfLayout = "sheet" | "single";
/** A printer's sheet or roll length: sizes in mm, labels packed left to right, top to bottom. */
export type SheetSpec = { widthMm: number; heightMm: number; marginMm: number; gapMm: number };
export const SHEET_PRESETS: { id: string; label: string; w: number; h: number }[] = [
  { id: "a4", label: "A4 (210 × 297)", w: 210, h: 297 },
  { id: "280x1000", label: "280 × 1000 mm", w: 280, h: 1000 },
  { id: "400x1000", label: "400 × 1000 mm", w: 400, h: 1000 },
];
export const DEFAULT_SHEET: SheetSpec = { widthMm: 280, heightMm: 1000, marginMm: 5, gapMm: 3 };

/** How many labels fit across and down one sheet (at least one each, so an oversized label still prints). */
export function sheetGrid(sheet: SheetSpec, wMm: number, hMm: number) {
  const cols = Math.max(
    1,
    Math.floor((sheet.widthMm - sheet.marginMm * 2 + sheet.gapMm) / (wMm + sheet.gapMm)),
  );
  const rows = Math.max(
    1,
    Math.floor((sheet.heightMm - sheet.marginMm * 2 + sheet.gapMm) / (hMm + sheet.gapMm)),
  );
  return { cols, rows, perSheet: cols * rows };
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const safeName = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 60) || "qr";

/** Draws every label, a few at a time, so a large number of copies does not stall the page. */
async function buildLabels(
  items: ExportItem[],
  designId: QrDesignId,
  colors: QrColors,
  onProgress?: (done: number) => void,
  label: LabelOptions = {},
): Promise<{ item: ExportItem; svg: string }[]> {
  const out: { item: ExportItem; svg: string }[] = new Array(items.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      const qr = renderQrSvg(items[i].value);
      out[i] = {
        item: items[i],
        svg: labelSvg(designId, colors, items[i], qr, items[i].logo, label),
      };
      onProgress?.(++done);
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, items.length) }, worker));
  return out;
}

/** Vector export: one SVG for a single code, a zip of SVGs for several. */
export async function exportSvg(
  items: ExportItem[],
  designId: QrDesignId,
  colors: QrColors,
  onProgress?: (done: number) => void,
  label: LabelOptions = {},
) {
  const labels = await buildLabels(items, designId, colors, onProgress, label);
  if (labels.length === 1) {
    download(
      new Blob([labels[0].svg], { type: "image/svg+xml" }),
      `${safeName(labels[0].item.code)}.svg`,
    );
    return;
  }
  const { zipSync, strToU8 } = await import("fflate");
  const files: Record<string, Uint8Array> = {};
  const used = new Set<string>();
  for (const { item, svg } of labels) {
    let name = `${safeName(item.code)}.svg`;
    for (let n = 2; used.has(name); n++) name = `${safeName(item.code)}-${n}.svg`;
    used.add(name);
    files[name] = strToU8(svg);
  }
  download(new Blob([zipSync(files) as BlobPart], { type: "application/zip" }), "qr-codes.zip");
}

/**
 * Every label laid out on sheets of the printer's size, as SVG files in real millimetres (one per sheet, zipped when
 * there is more than one). Meant for CorelDRAW and the like: open the sheet, send it to the plotter. Nothing is
 * rasterised, so any size stays sharp.
 */
export async function exportSheetSvg(
  items: ExportItem[],
  designId: QrDesignId,
  colors: QrColors,
  opts: LabelOptions & {
    widthMm: number;
    heightMm: number;
    sheet: SheetSpec;
  },
  onProgress?: (done: number) => void,
) {
  const labels = await buildLabels(items, designId, colors, onProgress, opts);
  const { w: wMm, h: hMm } = labelCell(designId, opts.widthMm, opts.heightMm, opts.trim);
  const { sheet } = opts;
  const { cols, perSheet } = sheetGrid(sheet, wMm, hMm);
  const sheets: string[] = [];
  for (let start = 0; start < labels.length; start += perSheet) {
    const chunk = labels.slice(start, start + perSheet);
    const placed = chunk
      .map(({ svg }, n) => {
        const x = sheet.marginMm + (n % cols) * (wMm + sheet.gapMm);
        const y = sheet.marginMm + Math.floor(n / cols) * (hMm + sheet.gapMm);
        const inner = svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
        // The label's own viewBox maps onto its wMm x hMm cell.
        const [vx, vy, vw] = (/viewBox="([^"]+)"/.exec(svg)?.[1] ?? "0 0 1 1")
          .split(" ")
          .map(Number);
        const k = wMm / vw;
        return `<g transform="translate(${+x.toFixed(3)} ${+y.toFixed(3)}) scale(${k.toFixed(6)}) translate(${-vx} ${-vy})">${inner}</g>`;
      })
      .join("");
    sheets.push(
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${sheet.widthMm} ${sheet.heightMm}" width="${sheet.widthMm}mm" height="${sheet.heightMm}mm">${placed}</svg>`,
    );
  }
  if (sheets.length === 1) {
    download(new Blob([sheets[0]], { type: "image/svg+xml" }), "qr-sheet.svg");
    return sheets.length;
  }
  const { zipSync, strToU8 } = await import("fflate");
  const files: Record<string, Uint8Array> = {};
  sheets.forEach((svg, i) => (files[`qr-sheet-${i + 1}.svg`] = strToU8(svg)));
  download(new Blob([zipSync(files) as BlobPart], { type: "application/zip" }), "qr-sheets.zip");
  return sheets.length;
}

/**
 * Vector PDF. `sheet` packs labels onto sheets of the given size (A4, a 280 × 1000 mm roll length, anything); `single` makes one page per label, sized to it. `widthMm` is the
 * printed width of one label.
 */
export async function exportPdf(
  items: ExportItem[],
  designId: QrDesignId,
  colors: QrColors,
  opts: LabelOptions & {
    layout: PdfLayout;
    widthMm: number;
    heightMm: number;
    sheet: SheetSpec;
  },
  onProgress?: (done: number) => void,
) {
  const labels = await buildLabels(items, designId, colors, onProgress, opts);
  const [{ jsPDF }, svgModule] = await Promise.all([import("jspdf"), import("svg2pdf.js")]);
  // The browser build exports it by name; a CommonJS build wraps it, so accept both.
  const wrapped = svgModule as unknown as {
    svg2pdf?: typeof import("svg2pdf.js").svg2pdf;
    default?: unknown;
  };
  const svg2pdf = (wrapped.svg2pdf ??
    (wrapped.default as { svg2pdf?: typeof import("svg2pdf.js").svg2pdf } | undefined)?.svg2pdf ??
    wrapped.default) as typeof import("svg2pdf.js").svg2pdf;
  const { w: wMm, h: hMm } = labelCell(designId, opts.widthMm, opts.heightMm, opts.trim);

  const { sheet } = opts;
  const { cols, perSheet: perPage } = sheetGrid(sheet, wMm, hMm);
  const sheetFormat: [number, number] = [sheet.widthMm, sheet.heightMm];
  const orient = (w: number, h: number) => (w > h ? "l" : "p");

  const doc =
    opts.layout === "single"
      ? new jsPDF({ unit: "mm", format: [wMm, hMm], orientation: orient(wMm, hMm) })
      : new jsPDF({
          unit: "mm",
          format: sheetFormat,
          orientation: orient(sheet.widthMm, sheet.heightMm),
        });

  // svg2pdf reads computed styles, so each label is mounted off-screen while it is drawn.
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-99999px;top:0;width:0;height:0;overflow:hidden";
  document.body.appendChild(host);
  try {
    for (let i = 0; i < labels.length; i++) {
      let x = 0;
      let y = 0;
      if (opts.layout === "sheet") {
        if (i > 0 && i % perPage === 0)
          doc.addPage(sheetFormat, orient(sheet.widthMm, sheet.heightMm));
        const slot = i % perPage;
        x = sheet.marginMm + (slot % cols) * (wMm + sheet.gapMm);
        y = sheet.marginMm + Math.floor(slot / cols) * (hMm + sheet.gapMm);
      } else if (i > 0) {
        doc.addPage([wMm, hMm], wMm > hMm ? "l" : "p");
      }
      host.innerHTML = labels[i].svg;
      const el = host.firstElementChild as SVGElement;
      await svg2pdf(el, doc, { x, y, width: wMm, height: hMm });
    }
  } finally {
    host.remove();
  }
  doc.save(labels.length === 1 ? `${safeName(labels[0].item.code)}.pdf` : "qr-codes.pdf");
}
