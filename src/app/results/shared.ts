import { createClient } from "@/lib/supabase/server";
import { markKey, extraKey, type MarksMap, type ExtrasMap } from "@/lib/results";

// PostgREST returns at most ~1000 rows per request. A whole section's marks
// (students × subjects × exams) can exceed that — e.g. 27 students × 6 subjects
// × 7 exams = 1134 — and the overflow was silently dropped, so the students
// past row 1000 rendered BLANK result cards (and were miscounted in ranking).
// Page through every row with an explicit, stable order.
const PAGE_SIZE = 1000;
async function fetchAllRows<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await build(from, from + PAGE_SIZE - 1);
    if (error || !data || data.length === 0) break;
    out.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return out;
}

export type StudentRow = {
  id: string;
  full_name: string;
  admission_no: string | null;
  father_name: string | null;
};

export type SubjectRow = { id: string; name: string };

// Class + section header info plus the subjects offered and the students
// enrolled (active, in that section), ready for the marks workspace.
// Subjects are split: scholastic ones get numeric marks; co-curricular ones
// get a single A–E grade.
export async function loadClassSection(classId: string, section: string, schoolId: string) {
  const supabase = await createClient();
  const [{ data: klass }, { data: subjectRows }, { data: students }] = await Promise.all([
    supabase.from("classes").select("id, display_name").eq("school_id", schoolId).eq("id", classId).single(),
    supabase.from("subjects").select("id, name, category").eq("school_id", schoolId).eq("class_id", classId).order("sort_order").order("name"),
    supabase
      .from("students")
      .select("id, full_name, admission_no, father_name")
      .eq("school_id", schoolId)
      .eq("class_id", classId)
      .eq("section", section)
      .neq("status", "alumni")
      .order("full_name"),
  ]);

  const all = (subjectRows ?? []) as (SubjectRow & { category: string })[];
  return {
    klass: (klass ?? null) as { id: string; display_name: string } | null,
    subjects: all.filter((s) => s.category !== "co_curricular").map(({ id, name }) => ({ id, name })),
    coCurricular: all
      .filter((s) => s.category === "co_curricular")
      .map(({ id, name }) => ({ id, name })),
    students: (students ?? []) as StudentRow[],
  };
}

// Co-curricular grades for a set of students in one year, as
// student_id → { subject_id → grade }.
export async function loadGradesByStudent(
  studentIds: string[],
  academicYear: string,
  schoolId: string
): Promise<Record<string, Record<string, string>>> {
  const result: Record<string, Record<string, string>> = {};
  if (studentIds.length === 0) return result;

  const supabase = await createClient();
  const rows = await fetchAllRows<{
    student_id: string;
    subject_id: string;
    grade: string | null;
  }>((from, to) =>
    supabase
      .from("co_curricular_grades")
      .select("student_id, subject_id, grade")
      .eq("school_id", schoolId)
      .in("student_id", studentIds)
      .eq("academic_year", academicYear)
      .order("student_id")
      .range(from, to)
  );

  for (const row of rows) {
    if (row.grade) (result[row.student_id] ??= {})[row.subject_id] = row.grade;
  }
  return result;
}

// All marks for a set of students in one academic year, as a per-student map
// keyed "subjectId:exam".
export async function loadMarksByStudent(
  studentIds: string[],
  academicYear: string,
  schoolId: string
): Promise<Record<string, MarksMap>> {
  const result: Record<string, MarksMap> = {};
  if (studentIds.length === 0) return result;

  const supabase = await createClient();
  const rows = await fetchAllRows<{
    student_id: string;
    subject_id: string;
    exam: string;
    marks_obtained: number | null;
  }>((from, to) =>
    supabase
      .from("marks")
      .select("student_id, subject_id, exam, marks_obtained")
      .eq("school_id", schoolId)
      .in("student_id", studentIds)
      .eq("academic_year", academicYear)
      .order("student_id")
      .range(from, to)
  );

  for (const row of rows) {
    (result[row.student_id] ??= {})[markKey(row.subject_id, row.exam)] =
      row.marks_obtained;
  }
  return result;
}

// Extra report-card values (dictation/handwriting marks, moral-science /
// drawing / SUPW grades, attendance days) for a set of students in one year,
// as student_id → ExtrasMap keyed "field:exam". Tolerant of the table not
// being migrated yet — returns empty maps rather than throwing.
export async function loadExtrasByStudent(
  studentIds: string[],
  academicYear: string,
  schoolId: string
): Promise<Record<string, ExtrasMap>> {
  const result: Record<string, ExtrasMap> = {};
  if (studentIds.length === 0) return result;

  const supabase = await createClient();
  // fetchAllRows stops on error too, so a not-yet-migrated table just yields []
  const rows = await fetchAllRows<{
    student_id: string;
    exam: string;
    field: string;
    value: string | null;
  }>((from, to) =>
    supabase
      .from("report_extras")
      .select("student_id, exam, field, value")
      .eq("school_id", schoolId)
      .in("student_id", studentIds)
      .eq("academic_year", academicYear)
      .order("student_id")
      .range(from, to)
  );

  for (const row of rows) {
    if (row.value === null || row.value === "") continue;
    (result[row.student_id] ??= {})[extraKey(row.field, row.exam)] = row.value;
  }
  return result;
}
