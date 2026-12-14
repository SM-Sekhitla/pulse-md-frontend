import QRCode from "qrcode";

/**
 * The styled QR renderer, ported from smart-clean's backend (services/codes.py): rounded modules, square finders,
 * a two-stop gradient and a cleared centre for a logo, at error correction H. lib/qr/designs.ts recolours and
 * reshapes this SVG by pattern, so keep the element order and attributes.
 *
 * The geometry was measured there against real decoders: rounded squares that still touch (not separated dots) and
 * sharp-cornered finders. Do not restyle either without re-testing that codes still scan.
 */

/** The PulseMD mark, used in the centre when the practice logo is not chosen. */
export const PULSE_MARK =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="512" height="512">' +
      '<rect width="36" height="36" rx="10" fill="#0f1f3d"/>' +
      '<g transform="translate(5.4 5.4) scale(0.7)" fill="none">' +
      '<path d="M3 18H10L13 11L18 25L22 15L25 19H33" stroke="#3B7BF8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="18" cy="25" r="2" fill="#5DEBD7"/></g></svg>',
  );

const BORDER = 4;
/** Share of the code's width the logo spans. */
const LOGO_SCALE = 0.24;
/** Modules of clear margin around the logo. */
const CLEAR_PAD = 1;
const RADIUS = 0.34;

export function renderQrSvg(value: string): string {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: "H" });
  const count = modules.size;
  const size = count + BORDER * 2;
  const center = size / 2;
  const logoSide = count * LOGO_SCALE;
  const clearHalf = logoSide / 2 + CLEAR_PAD;
  const isFinder = (col: number, row: number) =>
    (col < 7 && row < 7) || (col >= count - 7 && row < 7) || (col < 7 && row >= count - 7);

  let dots = "";
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!modules.get(row, col) || isFinder(col, row)) continue;
      const x = col + BORDER;
      const y = row + BORDER;
      if (Math.abs(x + 0.5 - center) <= clearHalf && Math.abs(y + 0.5 - center) <= clearHalf) continue;
      dots += `<rect x="${x}" y="${y}" width="1" height="1" rx="${RADIUS}" ry="${RADIUS}"/>`;
    }
  }

  const fill = "url(#qrg)";
  const finders = [
    [0, 0],
    [count - 7, 0],
    [0, count - 7],
  ]
    .map(([c, r]) => {
      const x = c + BORDER;
      const y = r + BORDER;
      return (
        `<rect x="${x}" y="${y}" width="7" height="7" fill="${fill}"/>` +
        `<rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#ffffff"/>` +
        `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="${fill}"/>`
      );
    })
    .join("");

  const logoAt = (center - logoSide / 2).toFixed(3);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size * 8}" height="${size * 8}">` +
    '<defs><linearGradient id="qrg" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#0f1f3d"/><stop offset="1" stop-color="#1d4ed8"/>' +
    "</linearGradient></defs>" +
    `<rect width="${size}" height="${size}" fill="#ffffff"/>` +
    `<g fill="${fill}">${dots}</g>` +
    finders +
    `<image x="${logoAt}" y="${logoAt}" width="${logoSide.toFixed(3)}" height="${logoSide.toFixed(3)}" href="${PULSE_MARK}" preserveAspectRatio="xMidYMid meet"/>` +
    "</svg>"
  );
}
