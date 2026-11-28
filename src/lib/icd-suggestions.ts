import type { Icd10Code } from "@/lib/medical-aid";

type InvoiceLike = {
  status?: string | null;
  date?: string | null;
  serviceDate?: string | null;
  icd10Codes?: Array<{ code: string; description?: string; category?: string | null }> | null;
};

// Used only to fill the list while a practice has little history.
export const STARTER_ICD_CODES = ["J06", "I10", "A09", "M54"];

const DAY_MS = 86_400_000;

/**
 * Learns which diagnosis codes a practice uses most and suggests the top few.
 *
 * Each invoice that carries a code adds a vote worth 0.5 ^ (age / halfLife),
 * so a code used often and recently outranks one used long ago, and the list
 * follows the practice as its patient mix changes. A code counts once per
 * invoice. Voided invoices are ignored. Ties go to the higher raw count, then
 * the more recent use, then the code itself, so the order is stable.
 * When there is not enough history the list is topped up from a short starter
 * set, so a new practice still sees useful suggestions.
 */
export function suggestIcdCodes(
  invoices: InvoiceLike[],
  catalogue: Icd10Code[],
  options: {
    limit?: number;
    halfLifeDays?: number;
    exclude?: string[];
    now?: number;
  } = {},
): Icd10Code[] {
  const { limit = 4, halfLifeDays = 90, exclude = [], now = Date.now() } = options;
  const excluded = new Set(exclude);
  const known = new Map(catalogue.map((entry) => [entry.code, entry]));
  const stats = new Map<
    string,
    { score: number; count: number; last: number; entry: Icd10Code }
  >();

  for (const invoice of invoices) {
    if (invoice.status === "Void") continue;
    const when = Date.parse(invoice.serviceDate || invoice.date || "");
    const age = Number.isFinite(when) ? Math.max(0, (now - when) / DAY_MS) : halfLifeDays * 4;
    const weight = Math.pow(0.5, age / halfLifeDays);
    const seen = new Set<string>();
    for (const item of invoice.icd10Codes ?? []) {
      const code = (item?.code || "").trim().toUpperCase();
      if (!code || seen.has(code) || excluded.has(code)) continue;
      seen.add(code);
      const entry =
        known.get(code) ??
        ({ code, description: item.description ?? "", category: item.category ?? undefined } as Icd10Code);
      const current = stats.get(code) ?? { score: 0, count: 0, last: 0, entry };
      current.score += weight;
      current.count += 1;
      current.last = Math.max(current.last, Number.isFinite(when) ? when : 0);
      stats.set(code, current);
    }
  }

  const learned = [...stats.values()]
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.count - a.count ||
        b.last - a.last ||
        a.entry.code.localeCompare(b.entry.code),
    )
    .map((item) => item.entry)
    .slice(0, limit);

  if (learned.length >= limit) return learned;
  const have = new Set(learned.map((entry) => entry.code));
  for (const code of STARTER_ICD_CODES) {
    if (learned.length >= limit) break;
    const entry = known.get(code);
    if (entry && !have.has(code) && !excluded.has(code)) learned.push(entry);
  }
  return learned;
}
