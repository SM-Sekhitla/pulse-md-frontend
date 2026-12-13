import type { Icd10Code } from "@/lib/medical-aid";

type InvoiceLike = {
  status?: string | null;
  date?: string | null;
  serviceDate?: string | null;
  icd10Codes?: Array<{ code: string; description?: string; category?: string | null }> | null;
};

// Used only to fill the list while a practice has little history. All are valid
// main diagnoses in the SA ICD-10 Master Industry Table.
export const STARTER_ICD_CODES: Icd10Code[] = [
  { code: "J06.9", description: "Acute upper respiratory infection, unspecified", category: "J00-J06" },
  { code: "I10", description: "Essential (primary) hypertension", category: "I10-I15" },
  { code: "A09.9", description: "Gastroenteritis and colitis of unspecified origin", category: "A00-A09" },
  { code: "M54.59", description: "Low back pain, site unspecified", category: "M40-M54" },
];

const DAY_MS = 86_400_000;
const MAX_CANDIDATES = 500;

/**
 * The distinct codes on these invoices, most recently used first (at most 500).
 * Send them to the ICD-10 lookup to learn which are still valid.
 */
export function icdCodesUsed(invoices: InvoiceLike[]): string[] {
  const latest = new Map<string, number>();
  for (const invoice of invoices) {
    if (invoice.status === "Void") continue;
    const when = Date.parse(invoice.serviceDate || invoice.date || "") || 0;
    for (const item of invoice.icd10Codes ?? []) {
      const code = (item?.code || "").trim().toUpperCase();
      if (code) latest.set(code, Math.max(latest.get(code) ?? 0, when));
    }
  }
  return [...latest.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_CANDIDATES)
    .map(([code]) => code);
}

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
 *
 * `valid` holds the codes the SA ICD-10 list accepts (from the lookup, keyed by
 * code). Codes not in it, such as "E11" from older invoices, are never suggested.
 */
export function suggestIcdCodes(
  invoices: InvoiceLike[],
  valid: Map<string, Icd10Code>,
  options: {
    limit?: number;
    halfLifeDays?: number;
    exclude?: string[];
    /** Top up from the generic starter list when there is little history (default true). */
    starters?: boolean;
    now?: number;
  } = {},
): Icd10Code[] {
  const { limit = 4, halfLifeDays = 90, exclude = [], starters = true, now = Date.now() } = options;
  const excluded = new Set(exclude);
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
      const entry = valid.get(code);
      if (!entry || seen.has(code) || excluded.has(code)) continue;
      seen.add(code);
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

  if (learned.length >= limit || !starters) return learned;
  const have = new Set(learned.map((entry) => entry.code));
  for (const entry of STARTER_ICD_CODES) {
    if (learned.length >= limit) break;
    if (!have.has(entry.code) && !excluded.has(entry.code)) learned.push(entry);
  }
  return learned;
}
