/** Import KG marks (upsert, idempotent). Dry-run default; --execute to write.
 *  Resolves register names to DB students via exact-normalized match + a
 *  confirmed spelling-variant map. Reports any unresolved names. */
import "dotenv/config";
import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
const EXECUTE = process.argv.includes("--execute");
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { db: { schema: "erp" }, auth: { persistSession: false } });
const AY = "2026-27";
const LKG = "f73f1fe1-41f6-479d-8400-de0b52a6a373", UKG = "228e542e-3ed3-4931-a198-8c785d458832";
const SUBJ_MAX: Record<string,number> = {"ENGLISH":100,"HINDI":100,"MATHEMATICS":100,"GENERAL KNOWLEDGE":100,"RHYMES":50};
// Normalise names but keep "Ku/Kumar" as KUMAR (don't drop it) so that e.g.
// "Shivansh Netam" and "Shivansh Ku Netam" stay DISTINCT children.
const norm = (s:string)=>s.toUpperCase().replace(/\./g," ").replace(/\b(KU|KR)\b/g,"KUMAR").replace(/[^A-Z ]/g," ").split(/\s+/).filter(Boolean).sort().join(" ");
// register name -> DB spelling (keep DB record, don't duplicate)
const VAR: Record<string,string> = {"Aagya Saud":"AAGYA SOUD","Yeewan Dewangan":"YEEVAN DEWANGAN","Purvansh Gayakwad":"PURVANSH GAYAKAND","Love Ku Suryavanshi":"LOVE KUMAR SURYVANSHI","Navya Verma":"AAVYA VERMA","Amshika Kuldeep":"ANSHIKA KULDIP","Aarushi Soni":"ARUSH SONI","Rani Kaur":"BANI KOUR","Kemal Dewangan":"KOMAL DEWANGAN","Riganshi Sosi":"RIYANSHI SHORI","Samriddhi Wasnikar":"SAMRIDHI WASNIKAR","Shreya Yadav":"SHRIJA YADAV","Aarav Tripathi":"AARYAV TRIPATHI","Amyesh Navik":"ANVESH NAVIK","Anvit Grahalwat":"ANWIT GAHLAWAT","MD Arham Aslam":"M.D. ARHAM ASLAM KHAN","Shivam Markandey":"SHIVAM MARKANDAY"};
const data = JSON.parse(readFileSync("/private/tmp/claude-501/-Users-vipinkumargautam/4b0d8824-2ae1-468f-9c5d-585bc377a31a/scratchpad/kg-marks.json","utf8"));

async function main(){
  const { data: st } = await sb.from("students").select("id,full_name,class_id").in("class_id",[LKG,UKG]);
  const byKey = new Map<string,string>(); for(const s of st??[]) byKey.set(`${s.class_id}|${norm(s.full_name)}`, s.id);
  const { data: subs } = await sb.from("subjects").select("id,name,class_id").in("class_id",[LKG,UKG]);
  const subId = (cid:string,name:string)=> (subs??[]).find(x=>x.class_id===cid && x.name.toUpperCase()===name)?.id;
  const resolve = (cid:string,name:string)=> byKey.get(`${cid}|${norm(VAR[name]??name)}`) ?? null;

  const rows:any[]=[]; const unresolved:string[]=[]; const srcOf = new Map<string,string>();
  const conflicts:string[]=[];
  const add = (cid:string, name:string, subject:string, exam:string, val:number)=>{
    const sid = resolve(cid,name); const subjectId = subId(cid, subject);
    if(!sid){ unresolved.push(`${name} [${cid===LKG?'LKG':'UKG'}]`); return; }
    if(!subjectId){ console.log("  !! no subject", subject, cid); return; }
    const dkey = `${sid}|${subjectId}|${exam}`;
    if(srcOf.has(dkey) && srcOf.get(dkey)!==name){ conflicts.push(`${name} ↔ ${srcOf.get(dkey)} (same DB student, ${subject} ${exam})`); return; }
    srcOf.set(dkey, name);
    rows.push({ student_id:sid, subject_id:subjectId, exam, academic_year:AY, marks_obtained:val, max_marks:SUBJ_MAX[subject]??100, school_id:"00000000-0000-0000-0000-000000000001" });
  };
  // ---- TERM 2 ----
  for(const sec of ["A","B"]) for(const [nm,v] of Object.entries<number>(data.lkg_english[sec])) add(LKG, nm, "ENGLISH", "terminal2", v);
  for(const [nm,v] of Object.entries<number>(data.ukg_hindi)) add(UKG, nm, "HINDI", "terminal2", v);

  console.log(`Term-2 marks to upsert: ${rows.length}`);
  if(unresolved.length){ console.log(`\nUNRESOLVED names (${unresolved.length}) — need creating/mapping:\n  ${unresolved.join("\n  ")}`); }
  if(conflicts.length){ console.log(`\nCOLLISIONS (${conflicts.length}) — two register names hit one DB student:\n  ${conflicts.join("\n  ")}`); }
  if(!EXECUTE){ console.log("\n(dry run — pass --execute)"); return; }
  if(conflicts.length || unresolved.length){ console.log("\nABORT: resolve conflicts/unresolved before writing."); return; }
  for(let i=0;i<rows.length;i+=200){ const {error}=await sb.from("marks").upsert(rows.slice(i,i+200),{onConflict:"student_id,subject_id,exam,academic_year"}); if(error) throw error; }
  console.log(`upserted ${rows.length} marks`);
}
main().catch(e=>{console.error(e);process.exit(1);});
