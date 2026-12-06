// Month maths shared by the build (tape layout) and the browser (tape head, terminal).
// A date is the number of months since year 0, so dates sort and subtract as plain numbers.

export const ym = (year: number, month: number) => year * 12 + (month - 1);

/** "2021-02" is February 2021. A bare year ("2021") has no month, so it lands mid-year. */
export function parseYm(s: string): number {
  const [y, m] = s.split("-").map(Number);
  return ym(y, m ?? 7);
}

/** First month after the entry. "2021-12" includes December; a bare year ends mid-year. */
export const endOf = (s: string) => (s.includes("-") ? parseYm(s) + 1 : parseYm(s));

export const fmtYm = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;

/** 17 → "1 yr 5 mos" */
export function fmtSpan(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  const parts = [y && `${y} yr${y > 1 ? "s" : ""}`, m && `${m} mo${m > 1 ? "s" : ""}`].filter(Boolean);
  return parts.join(" ") || "under a month";
}
