import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { requireDepartment, getCurrentSchoolId } from "@/lib/auth";
import { currentAcademicYear, computeResult, hasAnyMark, examsForTerm } from "@/lib/results";
import {
  loadClassSection,
  loadMarksByStudent,
  loadExtrasByStudent,
} from "@/app/results/shared";
import { buildMarksheet } from "@/app/results/marksheet";
import { ResultCardPdf } from "@/components/result-card-pdf";
import { isKgClass, computeKgResult, KG_TERMS } from "@/lib/results-kg";
import { buildKgMarksheet } from "@/app/results/kg-marksheet";
import { KgResultCardPdf } from "@/components/kg-result-card-pdf";
import { createZip, type ZipEntry } from "@/lib/zip";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Upper bound on result cards rendered into one ZIP per invocation. Comfortably
// above any real section; guards against a runaway synchronous render batch.
const MAX_BATCH = 120;

// GET /api/results/zip?classId=&section=                  → ZIP of every student
// GET /api/results/zip?classId=&section=&studentId=...    → single inline PDF
// Single-student mode is used by the per-student result page's
// Preview / Download buttons so a teacher can check a card before
// printing the full batch.
export async function GET(req: Request) {
  const profile = await requireDepartment("results");
  const schoolId = await getCurrentSchoolId(profile);
  const url = new URL(req.url);
  const classId = url.searchParams.get("classId") ?? "";
  const section = url.searchParams.get("section") ?? "";
  const singleStudentId = url.searchParams.get("studentId");
  const term = url.searchParams.get("term"); // "1" = half-yearly pack, else overall
  if (!classId || !section) {
    return NextResponse.json({ error: "Missing classId or section" }, { status: 400 });
  }

  const { klass, subjects, students } = await loadClassSection(classId, section, schoolId);
  if (!klass) return NextResponse.json({ error: "Class not found" }, { status: 404 });
  if (students.length === 0) {
    return NextResponse.json({ error: "No students in this section" }, { status: 404 });
  }

  const supabase = await createClient();
  const { data: school } = await supabase
    .from("schools")
    .select("name, location")
    .eq("id", schoolId)
    .maybeSingle();
  const schoolName = school
    ? `${school.name}, ${String(school.location).split(",")[0]}`.toUpperCase()
    : "ADESHWAR PUBLIC SCHOOL";

  const academicYear = currentAcademicYear();
  const studentIds = students.map((s) => s.id);
  const marksByStudent = await loadMarksByStudent(studentIds, academicYear, schoolId);
  const extrasByStudent = await loadExtrasByStudent(studentIds, academicYear, schoolId);

  // Class ranking + highest aggregate, over graded students only. A student
  // with no marks entered isn't ranked (and their card shows "-" for rank),
  // so they never appear as a fabricated last-place / failed result.
  const termExams = examsForTerm(term);
  const gradedStudents = students.filter((s) => hasAnyMark(marksByStudent[s.id] ?? {}));
  const percentById = new Map(
    gradedStudents.map((s) => [s.id, computeResult(subjects, marksByStudent[s.id] ?? {}, termExams).percent])
  );
  const ranked = [...gradedStudents].sort(
    (a, b) => (percentById.get(b.id) ?? 0) - (percentById.get(a.id) ?? 0)
  );
  const rankById = new Map(ranked.map((s, i) => [s.id, i + 1]));
  const highestPercent = ranked.length ? (percentById.get(ranked[0].id) ?? 0) : 0;

  // KG (pre-primary) classes use a different card. Rank + class-highest are
  // computed PER TERM (the KG sheet prints a rank/highest for each terminal),
  // from each student's grand total in that term.
  const kg = isKgClass(klass.display_name);
  const kgRankByTerm = new Map<string, (number | null)[]>();
  const kgHighestByTerm: (number | null)[] = KG_TERMS.map(() => null);
  // Real per-subject max from the stored marks (subjectId → max_marks), so the
  // KG card's max/percentage reflect the data (e.g. Rhymes /100) rather than a
  // name-based guess. Taken as the largest max seen for each subject's terms.
  const subjectMaxById: Record<string, number> = {};
  if (kg) {
    const { data: maxRows } = await supabase
      .from("marks")
      .select("subject_id, max_marks")
      .eq("school_id", schoolId)
      .in("student_id", studentIds)
      .in("exam", KG_TERMS.map((t) => t.key));
    for (const r of (maxRows ?? []) as { subject_id: string; max_marks: number | null }[]) {
      const m = Number(r.max_marks ?? 0);
      if (m > (subjectMaxById[r.subject_id] ?? 0)) subjectMaxById[r.subject_id] = m;
    }
    const kgResultById = new Map(
      students.map((s) => [s.id, computeKgResult(subjects, marksByStudent[s.id] ?? {}, subjectMaxById)]),
    );
    students.forEach((s) => kgRankByTerm.set(s.id, KG_TERMS.map(() => null)));
    KG_TERMS.forEach((_, ti) => {
      const scored = gradedStudents
        .map((s) => ({ id: s.id, v: kgResultById.get(s.id)!.grandTermObtained[ti] }))
        .filter((x): x is { id: string; v: number } => x.v != null)
        .sort((a, b) => b.v - a.v);
      scored.forEach((x, i) => {
        kgRankByTerm.get(x.id)![ti] = i + 1;
      });
      kgHighestByTerm[ti] = scored.length ? scored[0].v : null;
    });
  }

  const safe = (s: string) => s.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");

  const renderCard = (s: (typeof students)[number]) => {
    if (kg) {
      const data = buildKgMarksheet({
        schoolName,
        academicYear,
        className: klass.display_name,
        section,
        studentName: s.full_name,
        subjects,
        marks: marksByStudent[s.id] ?? {},
        subjectMaxById,
        extras: extrasByStudent[s.id] ?? {},
        rankByTerm: kgRankByTerm.get(s.id) ?? KG_TERMS.map(() => null),
        highestByTerm: kgHighestByTerm,
      });
      return renderToBuffer(KgResultCardPdf({ data }) as never);
    }
    const data = buildMarksheet({
      schoolName,
      academicYear,
      className: klass.display_name,
      section,
      studentName: s.full_name,
      subjects,
      marks: marksByStudent[s.id] ?? {},
      extras: extrasByStudent[s.id] ?? {},
      rank: rankById.get(s.id) ?? null,
      highestPercent,
      term,
    });
    return renderToBuffer(ResultCardPdf({ data }) as never);
  };

  // Suffix so a term pack never overwrites / is mistaken for the overall card.
  const termTag = term === "1" ? "term1-" : "";

  // Single-student mode: render ONLY that student's card. Previously this
  // rendered every card in the section just to return one — a huge, needless
  // CPU cost on the (common) per-student Preview/Download path.
  if (singleStudentId) {
    const student = students.find((s) => s.id === singleStudentId);
    if (!student) {
      return NextResponse.json({ error: "Student not in this section" }, { status: 404 });
    }
    const buf = await renderCard(student);
    const filename = `result-${termTag}${safe(student.full_name)}-${academicYear}.pdf`;
    return new NextResponse(buf as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        // Never cache: cards are regenerated live, and a stale browser/CDN copy
        // from before a format change would keep showing the old layout.
        "Cache-Control": "no-store, max-age=0, must-revalidate",
      },
    });
  }

  // Guardrail: the whole section renders synchronously in one invocation
  // (@react-pdf is CPU-bound). A real section is well under this; a larger
  // request would burn a huge amount of function CPU in a single call.
  if (students.length > MAX_BATCH) {
    return NextResponse.json(
      { error: `Too many students (${students.length}) for one batch. Max ${MAX_BATCH}.` },
      { status: 413 }
    );
  }

  // Whole-section mode: render each card (sequential — @react-pdf is CPU-bound
  // on Node's single thread, so parallelising would only raise peak memory).
  const entries: ZipEntry[] = [];
  const used = new Set<string>();
  for (const s of students) {
    const buf = await renderCard(s);
    // Keep filenames unique (two students can share a name).
    let name = `${safe(s.admission_no || s.full_name)}.pdf`;
    let n = 2;
    while (used.has(name)) name = `${safe(s.admission_no || s.full_name)}-${n++}.pdf`;
    used.add(name);
    entries.push({ name, data: new Uint8Array(buf) });
  }

  const zip = createZip(entries);
  const filename = `result-cards-${termTag}${safe(klass.display_name)}-${safe(section)}-${academicYear}.zip`;
  return new NextResponse(zip as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store, max-age=0, must-revalidate",
    },
  });
}
