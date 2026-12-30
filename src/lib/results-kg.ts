// KG (pre-primary) result scheme — a DIFFERENT marksheet from classes 1–12.
// Play Group / Nursery / L.K.G. / U.K.G. are scored on three Terminal exams
// only (no Unit Tests), each subject out of 100 (Rhymes out of 50), with the
// three terms weighted 20% / 30% / 50% into the aggregate. Matches the printed
// KG card (Regularity / Discipline / Punctuality conduct grades at the foot).

import { markKey, resultGradeFor, passSupplyFail, type MarksMap } from "@/lib/results";

// A class is "KG" (uses this scheme) when it has no numeric level — i.e.
// classNumberFor() returned null. We re-test the name here so this module has
// no import cycle with the main scheme's extra-field logic.
export function isKgClass(displayName: string): boolean {
  return /(play\s*group|nursery|k\.?\s*g)/i.test(displayName);
}

// The three KG terms map onto the existing terminal exam keys, so marks entered
// under Terminal I/II/III feed straight in. Weights are the aggregate shares.
export const KG_TERMS = [
  { key: "terminal", label: "TERM - I", weight: 20 },
  { key: "terminal2", label: "TERM - II", weight: 30 },
  { key: "terminal3", label: "TERM - III", weight: 50 },
] as const;

// Per-subject max/min guessed from the NAME, used only as a fallback when the
// real max isn't available from the stored marks. NOTE: Rhymes is NOT universally
// /50 — Nursery (and most branches) mark it /100 — so prefer kgMaxMinFromData.
export function kgSubjectMaxMin(name: string): { max: number; min: number } {
  return /rhyme/i.test(name) ? { max: 50, min: 20 } : { max: 100, min: 35 };
}

// Preferred source of truth: derive max/min from the subject's actual stored
// max_marks. Pass-min is 35 for a /100 subject, 20 for /50, else ~35%.
export function kgMaxMinFromData(max: number): { max: number; min: number } {
  return { max, min: max >= 100 ? 35 : max >= 50 ? 20 : Math.round(max * 0.35) };
}

export type KgSubjectResult = {
  name: string;
  max: number;
  min: number;
  terms: (number | null)[]; // obtained per term [t1, t2, t3]
  agg: number[]; // weighted contribution per term
  total: number; // sum of agg (out of `max`)
};

export type KgResult = {
  subjects: KgSubjectResult[];
  grandMax: number; // Σ subject max (e.g. 450)
  grandMin: number; // Σ subject min (e.g. 160)
  grandTermObtained: (number | null)[]; // Σ obtained per term
  grandAgg: number[]; // Σ weighted per term
  grandAggTotal: number; // Σ subject totals (the aggregate marks)
  termPercent: (number | null)[]; // per-term % of grandMax
  percent: number; // overall aggregate %
  grade: string; // overall letter grade
  failByTerm: number[]; // # subjects below min, per term
  graded: boolean;
};

// Compute one KG student's result from their marks map.
export function computeKgResult(
  subjects: { id: string; name: string }[],
  marks: MarksMap,
  // Real per-subject max from the stored marks (subjectId → max_marks). When
  // present it overrides the name-based guess, so Nursery's /100 Rhymes renders
  // correctly (grand total /500, percentages ≤100) instead of against a /50 max.
  subjectMaxById?: Record<string, number>,
): KgResult {
  let anyMark = false;
  const subjectResults: KgSubjectResult[] = subjects.map((s) => {
    const dataMax = subjectMaxById?.[s.id];
    const { max, min } = dataMax != null && dataMax > 0 ? kgMaxMinFromData(dataMax) : kgSubjectMaxMin(s.name);
    const terms = KG_TERMS.map((t) => {
      const v = marks[markKey(s.id, t.key)];
      if (v !== null && v !== undefined) anyMark = true;
      return v ?? null;
    });
    const agg = KG_TERMS.map((t, i) => ((terms[i] ?? 0) * t.weight) / 100);
    return { name: s.name, max, min, terms, agg, total: agg.reduce((a, b) => a + b, 0) };
  });

  const grandMax = subjectResults.reduce((a, s) => a + s.max, 0);
  const grandMin = subjectResults.reduce((a, s) => a + s.min, 0);
  const grandTermObtained = KG_TERMS.map((_, i) =>
    subjectResults.some((s) => s.terms[i] !== null)
      ? subjectResults.reduce((a, s) => a + (s.terms[i] ?? 0), 0)
      : null,
  );
  const grandAgg = KG_TERMS.map((_, i) => subjectResults.reduce((a, s) => a + s.agg[i], 0));
  const grandAggTotal = subjectResults.reduce((a, s) => a + s.total, 0);
  const termPercent = grandTermObtained.map((v) => (v != null && grandMax ? (v / grandMax) * 100 : null));
  const percent = grandMax ? (grandAggTotal / grandMax) * 100 : 0;
  const failByTerm = KG_TERMS.map(
    (_, i) => subjectResults.filter((s) => s.terms[i] !== null && (s.terms[i] as number) < s.min).length,
  );

  return {
    subjects: subjectResults,
    grandMax,
    grandMin,
    grandTermObtained,
    grandAgg,
    grandAggTotal,
    termPercent,
    percent,
    grade: resultGradeFor(percent),
    failByTerm,
    graded: anyMark,
  };
}

// Convenience re-exports so the builder/route import from one place.
export { resultGradeFor, passSupplyFail };
