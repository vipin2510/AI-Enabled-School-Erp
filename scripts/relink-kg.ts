/**
 * Re-link the LKG/UKG students that were orphaned to class_id = NULL when the
 * old KG class rows were deleted (FK is ON DELETE SET NULL). SAFE: only touches
 * Kondagaon students whose class_id IS NULL and whose name matches the roster
 * xlsx. Never moves a student who already has a real class. Dry-run by default.
 *   npx tsx scripts/relink-kg.ts            # dry run
 *   npx tsx scripts/relink-kg.ts --execute  # write
 */
import "dotenv/config";
import * as XLSX from "xlsx";
import { createClient } from "@supabase/supabase-js";
const EXECUTE = process.argv.includes("--execute");
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { db: { schema: "erp" }, auth: { persistSession: false } });
const KOND = "00000000-0000-0000-0000-000000000001";
const CLASS_IDS: Record<string,string> = { LKG: "f73f1fe1-41f6-479d-8400-de0b52a6a373", UKG: "228e542e-3ed3-4931-a198-8c785d458832" };
const norm = (s:any)=>String(s??"").trim().replace(/\s+/g," ").toUpperCase();

function roster(): Map<string,{cls:"LKG"|"UKG"; section:string|null}> {
  const wb = XLSX.readFile("KONDAGAON KG SECTION (LKG AND UKG).xlsx");
  const m = new Map<string,{cls:"LKG"|"UKG"; section:string|null}>();
  for (const sh of wb.SheetNames) {
    const cls = norm(sh) as "LKG"|"UKG"; if (!CLASS_IDS[cls]) continue;
    const grid:any[][] = XLSX.utils.sheet_to_json(wb.Sheets[sh],{header:1,blankrows:false});
    const h = grid.findIndex(r=>(r||[]).some((c:any)=>norm(c).includes("NAME OF STUDENT")));
    if (h<0) continue;
    const hdr = (grid[h] as any[]).map(norm);
    const cName = hdr.findIndex(x=>x.replace(/\s+/g,"").includes("NAMEOFSTUDENT")||x==="NAME");
    const cSec = hdr.findIndex(x=>x.includes("SECTION"));
    for (let i=h+1;i<grid.length;i++){
      const nm = norm(grid[i]?.[cName]); if(!nm) continue;
      const sec = cSec>=0 ? (String(grid[i]?.[cSec]??"").trim()||null) : null;
      if(!m.has(nm)) m.set(nm,{cls,section:sec});
    }
  }
  return m;
}

async function main() {
  const r = roster();
  console.log(`Roster: ${r.size} names (LKG ${[...r.values()].filter(v=>v.cls==="LKG").length}, UKG ${[...r.values()].filter(v=>v.cls==="UKG").length})`);
  const { data: orphans } = await sb.from("students").select("id, full_name, section").eq("school_id",KOND).is("class_id",null);
  console.log(`Kondagaon orphans (class_id NULL): ${orphans?.length ?? 0}`);

  const plan: {id:string; name:string; cls:"LKG"|"UKG"; section:string}[] = [];
  const matchedNames = new Set<string>();
  for (const o of orphans ?? []) {
    const hit = r.get(norm(o.full_name));
    if (!hit) continue;
    matchedNames.add(norm(o.full_name));
    plan.push({ id:o.id, name:o.full_name, cls:hit.cls, section: hit.section || o.section || "A" });
  }
  const lkg = plan.filter(p=>p.cls==="LKG").length, ukg = plan.filter(p=>p.cls==="UKG").length;
  console.log(`\nWill RE-LINK ${plan.length} students  (LKG ${lkg}, UKG ${ukg})`);
  const rosterUnmatched = [...r.keys()].filter(n=>!matchedNames.has(n));
  console.log(`Roster names with NO orphan match (likely already placed or genuinely new): ${rosterUnmatched.length}`);
  const orphanUnmatched = (orphans??[]).filter(o=>!r.get(norm(o.full_name)));
  console.log(`Orphans NOT in roster (left as NULL, need manual review): ${orphanUnmatched.length}`);

  if (!EXECUTE) { console.log(`\n(dry run — pass --execute to write)`); return; }
  console.log(`\n=== EXECUTING ===`);
  let n=0;
  for (const p of plan) {
    const { error } = await sb.from("students").update({ class_id: CLASS_IDS[p.cls], section: p.section }).eq("id", p.id);
    if (error) throw error;
    n++;
  }
  console.log(`Re-linked ${n} students.`);
  for (const cid of Object.values(CLASS_IDS)) {
    const { count } = await sb.from("students").select("*",{count:"exact",head:true}).eq("class_id",cid);
    console.log(`  class ${cid}: ${count} students now`);
  }
}
main().catch(e=>{console.error(e);process.exit(1);});
