/** Import Kondagaon NURSERY Term-II (exam=terminal2) subject totals from the
 *  handwritten register (two photos, S.No 1-43). Each subject is out of 100,
 *  grand total out of 500. A row is written only if its 5 subject totals sum to
 *  the register's printed grand total (self-checksum); non-reconciling rows are
 *  skipped and listed. Existing terminal2 values are compared and shown as
 *  NEW / SAME / CONFLICT so nothing is silently overwritten. Dry-run by default;
 *  pass --execute to upsert.
 *
 *    npx tsx scripts/kg-nursery-term2-import.ts            # dry run
 *    npx tsx scripts/kg-nursery-term2-import.ts --execute  # write
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const EXECUTE = process.argv.includes("--execute");
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { db: { schema: "erp" }, auth: { persistSession: false } });

const AY = "2026-27";
const KOND = "00000000-0000-0000-0000-000000000001";
const CID = "7d1754f3-93bb-4790-bd12-e40c699918ef"; // Nursery, Kondagaon
const EXAM = "terminal2";
const MAX = 100;

// Register column order -> DB subject name. Literacy=English, Numeracy=Maths.
const SUBJECT_ORDER = ["ENGLISH", "MATHEMATICS", "HINDI", "Rhymes", "GENERAL KNOWLEDGE"] as const;
// data tuple order: [literacy(Eng), numeracy(Math), hindi, rhymes, gk]

// sno, sheetName, [literacy, numeracy, hindi, rhymes, gk], printedGrandTotal
const DATA: [number, string, number[], number][] = [
  [1, "Akansha Vyke", [97, 96, 100, 97, 90], 480],
  [2, "Aarvi Jha", [99, 96, 97, 100, 100], 492],
  [3, "Chestha Thakur", [98, 100, 100, 99, 100], 497],
  [4, "Gitanshi Dewangan", [89, 94, 87, 95, 80], 445],
  [5, "Goutmi Sahu", [78, 70, 75, 75, 70], 368],
  [6, "Harshita Vishwas", [93, 98, 93, 100, 96], 480],
  [7, "Isha Mandavi", [95, 95, 88, 85, 94], 457], // GK read as 84/94 -> 94 reconciles
  [8, "Kenisha Baghel", [84, 78, 91, 95, 90], 438],
  [9, "Kashvi Marai", [85, 98, 99, 90, 80], 452],
  [10, "Lavanya Dadra", [98, 94, 96, 100, 100], 488],
  [11, "Mayra Jain", [95, 100, 98, 100, 100], 493],
  [12, "Niharika Naik", [86, 97, 93, 91, 80], 447],
  [13, "Pihu Korram", [70, 80, 75, 100, 100], 425],
  [14, "Ritvika Dewangan", [100, 100, 98, 100, 100], 498],
  [15, "Samiksha Ghatode", [99, 100, 97, 100, 100], 496],
  [16, "Shriti Tandan", [93, 94, 100, 100, 90], 477],
  [17, "Atharv Shrivastav", [89, 98, 90, 75, 70], 422],
  [18, "Aayansh Kaushik", [97, 98, 95, 77, 90], 457],
  [19, "Bhavishya Nag", [63, 70, 70, 60, 60], 323],
  [20, "Chhayansh Marai", [97, 100, 97, 100, 100], 494],
  [21, "Drishya Chopra", [100, 100, 100, 100, 100], 500],
  [22, "Divyansh Netam", [97, 80, 91, 95, 100], 463],
  [23, "Geetansh Soni", [81, 94, 88, 100, 90], 453],
  [24, "Hardik Ray", [83, 80, 87, 95, 70], 415],
  [25, "Jivansh Korram", [68, 30, 72, 100, 80], 350], // Numeracy AB(absent) -> 30 in register total
  [26, "Keshav Pawar", [100, 98, 100, 100, 80], 478],
  [27, "Khiyansh Dewangan", [100, 88, 88, 100, 80], 456],
  [28, "Likhit Markam", [98, 94, 97, 80, 94], 463],
  [29, "Nushant Sharma", [65, 78, 72, 80, 66], 361],
  [30, "Pranshu Manikpuri", [66, 71, 77, 60, 60], 334],
  [31, "Pranshu Banjare", [90, 87, 93, 77, 80], 427],
  [32, "Pranit Jain", [94, 94, 87, 100, 80], 455],
  [33, "Pranshu Tejashvi", [69, 75, 72, 60, 60], 336],
  [34, "Parth Netam", [100, 100, 93, 93, 60], 446], // GK read as 100/60 -> 60 reconciles
  [35, "Reyansh Dewangan", [63, 69, 82, 65, 76], 355],
  [36, "Shivansh Dahiya", [99, 98, 97, 100, 100], 494],
  [37, "Shreyansh Kashyap", [100, 88, 93, 100, 100], 481], // GK read as 80/100 -> 100 reconciles
  [38, "Saket Sarkar", [74, 88, 95, 90, 100], 447],
  [39, "Sarthak Sana", [82, 90, 80, 90, 100], 442],
  [40, "Shihit Rao", [77, 71, 77, 60, 60], 345],
  [41, "Shaurya Baghel", [85, 73, 78, 75, 60], 371],
  [42, "Tanish Netam", [82, 85, 88, 80, 60], 395],
  [43, "Utkarsh Patel", [85, 80, 86, 80, 70], 401],
];

// Rows whose handwriting was ambiguous and only resolved via checksum — surfaced
// so they can be eyeballed against the photo even though they "pass".
const VERIFY = new Set([7, 34, 37, 13, 25, 26]);

// sheet name -> exact roster full_name (where norm() alone won't match)
const VAR: Record<string, string> = {
  "Akansha Vyke": "AKANKSHA UYKE",
  "Goutmi Sahu": "GAUTAMI SAHU",
  "Harshita Vishwas": "HARSHITA VISHVAS",
  "Divyansh Netam": "DIVYAANSH NETAM",
  "Lavanya Dadra": "LAVNYA DADRA",
  "Atharv Shrivastav": "ATHARV SHRIVASTAVA",
  "Samiksha Ghatode": "SAMIKSHA LOKESH GHATODE",
  "Saket Sarkar": "SHAKET SARKAR",
  "Shihit Rao": "SHIHIT RAO PATEL",
  "Pranshu Tejashvi": "PRANSHU TEJASHWI MARKAM",
  "Pranshu Manikpuri": "Purvansh Manikpuri", // UNCERTAIN name match
};

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z ]/g, " ").split(/\s+/).filter(Boolean).sort().join(" ");

async function main() {
  const { data: st } = await sb.from("students").select("id,full_name").eq("class_id", CID);
  const byKey = new Map<string, { id: string; full_name: string }>();
  for (const s of st ?? []) byKey.set(norm(s.full_name), s);

  const { data: subs } = await sb.from("subjects").select("id,name").eq("class_id", CID);
  const subId = (n: string) => (subs ?? []).find((x) => x.name.toUpperCase() === n.toUpperCase())?.id;
  const subjectIds = SUBJECT_ORDER.map((n) => ({ name: n, id: subId(n) }));
  const missingSub = subjectIds.filter((s) => !s.id);
  if (missingSub.length) { console.log("MISSING SUBJECTS:", missingSub.map((s) => s.name).join(", ")); return; }

  // existing terminal2 values: `${student_id}|${subject_id}` -> obtained
  const sids = (st ?? []).map((s) => s.id);
  const { data: existing } = await sb.from("marks").select("student_id,subject_id,marks_obtained").in("student_id", sids).eq("academic_year", AY).eq("exam", EXAM);
  const exMap = new Map<string, number | null>();
  for (const m of existing ?? []) exMap.set(`${m.student_id}|${m.subject_id}`, m.marks_obtained == null ? null : Number(m.marks_obtained));

  const upserts: {
    student_id: string; subject_id: string; exam: string;
    academic_year: string; marks_obtained: number; max_marks: number; school_id: string;
  }[] = [];
  const unresolved: string[] = [];
  const checksumFail: string[] = [];
  let cNew = 0, cSame = 0; const conflicts: string[] = [];

  for (const [sno, name, vals, total] of DATA) {
    const sum = vals.reduce((a, b) => a + b, 0);
    if (sum !== total) { checksumFail.push(`#${sno} ${name}: Σ${sum} ≠ printed ${total}  [${vals.join(",")}]`); continue; }
    const student = byKey.get(norm(VAR[name] ?? name));
    if (!student) { unresolved.push(`#${sno} ${name}`); continue; }
    subjectIds.forEach((s, i) => {
      const key = `${student.id}|${s.id}`;
      const prev = exMap.get(key);
      const now = vals[i];
      if (prev === now) { cSame++; return; } // already correct — leave untouched
      if (prev != null) { conflicts.push(`#${sno} ${name} ${s.name}: stored ${prev} -> sheet ${now} (kept stored)`); return; } // never overwrite existing
      cNew++; // blank -> fill
      upserts.push({ student_id: student.id, subject_id: s.id, exam: EXAM, academic_year: AY, marks_obtained: now, max_marks: MAX, school_id: KOND });
    });
  }

  console.log(`\nNursery Term-II (terminal2) import — ${EXECUTE ? "EXECUTE" : "DRY RUN"}`);
  console.log(`Rows reconciled: ${DATA.length - checksumFail.length - unresolved.length}/${DATA.length}`);
  console.log(`Cells: will WRITE ${upserts.length} blank cells  |  NEW(filling)=${cNew}  SAME(already correct, skipped)=${cSame}  CONFLICT(kept stored, skipped)=${conflicts.length}`);
  if (checksumFail.length) console.log(`\nCHECKSUM FAILED — NOT imported (${checksumFail.length}):\n  ${checksumFail.join("\n  ")}`);
  if (unresolved.length) console.log(`\nNAME UNRESOLVED — NOT imported (${unresolved.length}):\n  ${unresolved.join("\n  ")}`);
  if (conflicts.length) console.log(`\n⚠ CONFLICTS — kept the already-stored value, NOT overwritten (${conflicts.length}):\n  ${conflicts.join("\n  ")}`);
  const verifyRows = DATA.filter(([sno]) => VERIFY.has(sno)).map(([sno, name]) => `#${sno} ${name}`);
  console.log(`\nEYEBALL vs photo (ambiguous handwriting, reconciled by checksum): ${verifyRows.join(", ")}`);

  if (!EXECUTE) { console.log("\n(dry run — nothing written; re-run with --execute)"); return; }
  for (let i = 0; i < upserts.length; i += 200) {
    const { error } = await sb.from("marks").upsert(upserts.slice(i, i + 200), { onConflict: "student_id,subject_id,exam,academic_year" });
    if (error) throw error;
  }
  console.log(`\nupserted ${upserts.length} marks`);
}
main().catch((e) => { console.error(e); process.exit(1); });
