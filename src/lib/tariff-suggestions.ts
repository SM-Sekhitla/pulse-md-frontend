import type { PracticeTariff } from "@/services/tariff";

type InvoiceLike = {
  status?: string | null;
  date?: string | null;
  serviceDate?: string | null;
  tariffCodes?: Array<{ code?: string | null }> | null;
};

const DAY_MS = 86_400_000;
const MAX_CANDIDATES = 500;

/**
 * The distinct tariff codes on these invoices, most recently used first (at most 500).
 * Send them to the tariff lookup to learn which the practice's discipline still has.
 */
export function tariffCodesUsed(invoices: InvoiceLike[]): string[] {
  const latest = new Map<string, number>();
  for (const invoice of invoices) {
    if (invoice.status === "Void") continue;
    const when = Date.parse(invoice.serviceDate || invoice.date || "") || 0;
    for (const item of invoice.tariffCodes ?? []) {
      const code = (item?.code || "").trim();
      if (code) latest.set(code, Math.max(latest.get(code) ?? 0, when));
    }
  }
  return [...latest.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_CANDIDATES)
    .map(([code]) => code);
}

/**
 * Learns which tariff codes a practice bills most and suggests the top few.
 *
 * Scored like the diagnosis suggestions: each invoice carrying a code adds a vote
 * worth 0.5 ^ (age / halfLife), a code counts once per invoice, voided invoices are
 * ignored, and ties go to the higher count, the more recent use, then the code.
 * `valid` holds the codes the practice's discipline lists (from the lookup, keyed by
 * code), so codes that were retired or belong to another discipline are never suggested.
 * When there is little history the list is topped up from `fallback`, the codes the
 * practice has set its own rate for, so a new practice still sees something useful.
 */
export function suggestTariffCodes(
  invoices: InvoiceLike[],
  valid: Map<string, PracticeTariff>,
  options: {
    limit?: number;
    halfLifeDays?: number;
    exclude?: string[];
    fallback?: PracticeTariff[];
    now?: number;
  } = {},
): PracticeTariff[] {
  const { limit = 4, halfLifeDays = 90, exclude = [], fallback = [], now = Date.now() } = options;
  const excluded = new Set(exclude);
  const stats = new Map<string, { score: number; count: number; last: number; entry: PracticeTariff }>();

  for (const invoice of invoices) {
    if (invoice.status === "Void") continue;
    const when = Date.parse(invoice.serviceDate || invoice.date || "");
    const age = Number.isFinite(when) ? Math.max(0, (now - when) / DAY_MS) : halfLifeDays * 4;
    const weight = Math.pow(0.5, age / halfLifeDays);
    const seen = new Set<string>();
    for (const item of invoice.tariffCodes ?? []) {
      const code = (item?.code || "").trim();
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

  const have = new Set(learned.map((entry) => entry.code));
  for (const entry of fallback) {
    if (learned.length >= limit) break;
    if (entry.isActive && !have.has(entry.code) && !excluded.has(entry.code)) {
      learned.push(entry);
      have.add(entry.code);
    }
  }
  return learned;
}
