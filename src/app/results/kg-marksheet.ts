import { extraKey, type MarksMap, type ExtrasMap } from "@/lib/results";
import {
  computeKgResult,
  resultGradeFor,
  passSupplyFail,
  KG_TERMS,
} from "@/lib/results-kg";
import type { KgMarksheetData, KgGenericRow } from "@/components/kg-result-card-pdf";

export type BuildKgArgs = {
  schoolName: string;
  academicYear: string;
  className: string;
  section: string;
  studentName: string;
  subjects: { id: string; name: string }[];
  marks: MarksMap;
  // Real per-subject max from stored marks (subjectId → max_marks); overrides
  // the name-based max guess so Rhymes-/100 classes render correctly.
  subjectMaxById?: Record<string, number>;
  extras: ExtrasMap;
  // Per-term rank and per-term class-highest grand total (the KG sheet prints
  // these per term, unlike the 1–12 card which ranks overall). Computed by the
  // route across the whole section.
  rankByTerm: (number | null)[];
  highestByTerm: (number | null)[];
};

// Assemble one KG student's marksheet (terminal-only, 20/30/50 aggregate).
export function buildKgMarksheet(args: BuildKgArgs): KgMarksheetData {
  const r = computeKgResult(args.subjects, args.marks, args.subjectMaxById);
  const g = r.graded;
  const blank3 = [null, null, null] as (number | null)[];

  const subjects = r.subjects.map((s) => ({
    name: s.name,
    max: s.max,
    min: s.min,
    terms: s.terms,
    agg: g ? s.agg : blank3,
    total: g ? s.total : null,
  }));

  const rows: KgGenericRow[] = [];

  rows.push({
    label: "GRAND TOTAL",
    bold: true,
    maxCell: r.grandMax,
    minCell: r.grandMin,
    terms: r.grandTermObtained,
    agg: g ? r.grandAgg : blank3,
    total: g ? r.grandAggTotal : null,
  });

  rows.push({
    label: "PERCENTAGE",
    terms: r.termPercent.map((p) => (p != null ? p.toFixed(2) : "")),
    total: g ? r.percent.toFixed(2) : "",
  });

  rows.push({
    label: "GRADE",
    terms: r.termPercent.map((p) => (p != null ? resultGradeFor(p) : "")),
    total: g ? r.grade : "",
  });

  rows.push({ label: "RANK", terms: args.rankByTerm.map((v) => (v ? String(v) : "")) });

  rows.push({
    label: "RESULT (P/S/F)",
    terms: KG_TERMS.map((_, i) =>
      g && r.grandTermObtained[i] != null ? passSupplyFail(r.failByTerm[i]) : "",
    ),
  });

  const extraTerms = (field: string) =>
    KG_TERMS.map((t) => args.extras[extraKey(field, t.key)] ?? "");
  rows.push({ label: "NO OF WORKING DAYS", terms: extraTerms("working_days") });
  rows.push({ label: "NO OF DAYS PRESENT", terms: extraTerms("days_present") });
  rows.push({ label: "HIGHEST MARKS IN CLASS", terms: args.highestByTerm });

  return {
    schoolName: args.schoolName,
    academicYear: args.academicYear,
    className: args.className,
    section: args.section,
    studentName: args.studentName,
    subjects,
    rows,
    // Conduct grades are entered once per year; read from extras if present
    // (no entry UI yet → blank by default).
    conduct: {
      regularity: args.extras[extraKey("regularity", "terminal3")] ?? "",
      discipline: args.extras[extraKey("discipline", "terminal3")] ?? "",
      punctuality: args.extras[extraKey("punctuality", "terminal3")] ?? "",
    },
  };
}
