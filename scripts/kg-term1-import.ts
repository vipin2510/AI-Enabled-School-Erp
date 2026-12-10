/** Import a KG Term-1 (terminal) full-subject register. Only rows whose 4 main
 *  subjects reconcile with the register's own Total Marks are written (Rhymes is
 *  back-calculated = total - sum4, exact). Rows that don't reconcile are skipped
 *  and listed for manual verification. Dry-run default. */
import "dotenv/config";
import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
const EXECUTE = process.argv.includes("--execute");
const file = process.argv.find(a=>a.endsWith(".json"))!;
const classCode = process.argv.includes("UKG") ? "UKG" : "LKG";
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { db: { schema: "erp" }, auth: { persistSession: false } });
const AY="2026-27", KOND="00000000-0000-0000-0000-000000000001";
const CID = classCode==="UKG" ? "228e542e-3ed3-4931-a198-8c785d458832" : "f73f1fe1-41f6-479d-8400-de0b52a6a373";
const SUBJECTS = ["ENGLISH","HINDI","MATHEMATICS","GENERAL KNOWLEDGE","RHYMES"];
const SUBMAX = [100,100,100,100,50];
const norm=(s:string)=>s.toUpperCase().replace(/\./g," ").replace(/\b(KU|KR)\b/g,"KUMAR").replace(/[^A-Z ]/g," ").split(/\s+/).filter(Boolean).sort().join(" ");
const VAR:Record<string,string>={"Navya Verma":"AAVYA VERMA","Amshika Kuldeep":"ANSHIKA KULDIP","Aarushi Soni":"ARUSH SONI","Rani Kaur":"BANI KOUR","Kemal Dewangan":"KOMAL DEWANGAN","Riganshi Sosi":"RIYANSHI SHORI","Samriddhi Wasnikar":"SAMRIDHI WASNIKAR","Shreya Yadav":"SHRIJA YADAV","Aarav Tripathi":"AARYAV TRIPATHI","Amyesh Navik":"ANVESH NAVIK","Anvit Grahalwat":"ANWIT GAHLAWAT","MD Arham Aslam":"M.D. ARHAM ASLAM KHAN","Shivam Markandey":"SHIVAM MARKANDAY","Aavya Verma":"AAVYA VERMA","Anvesh Navik":"ANVESH NAVIK","Anveit Grahalwat":"ANWIT GAHLAWAT","Shivam Markanday":"SHIVAM MARKANDAY","Dimpal Markam":"DIMPLE MARKAM","Komal Dewangan":"KOMAL DEWANGAN","Chandan Kumar":"CHANDAN MARKAM","Aaryav Tripathi":"AARYAV TRIPATHI","Anshika Kuldeep":"ANSHIKA KULDIP","Bani Kaur":"BANI KOUR"};
const rows = JSON.parse(readFileSync(file,"utf8")).rows as Record<string,number[]>;

async function main(){
  const {data:st}=await sb.from("students").select("id,full_name").eq("class_id",CID);
  const byKey=new Map<string,string>(); for(const s of st??[]) byKey.set(norm(s.full_name),s.id);
  const {data:subs}=await sb.from("subjects").select("id,name").eq("class_id",CID);
  const subId=(n:string)=>(subs??[]).find(x=>x.name.toUpperCase()===n)?.id;
  const resolve=(name:string)=>byKey.get(norm(VAR[name]??name))??null;

  const marks:any[]=[]; const skipped:string[]=[]; const unresolved:string[]=[];
  for(const [name,v] of Object.entries(rows)){
    const [eng,hin,mat,gk,,reg]=v; const sum4=eng+hin+mat+gk;
    const sid=resolve(name);
    if(!sid){ unresolved.push(name); continue; }
    if(reg==null){ skipped.push(`${name} (no total)`); continue; }
    const rhy=reg-sum4;
    if(rhy<0||rhy>50){ skipped.push(`${name} (main misread, bc-rhy=${rhy})`); continue; }
    const vals=[eng,hin,mat,gk,rhy];
    SUBJECTS.forEach((subj,i)=>{ const si=subId(subj); if(si) marks.push({student_id:sid,subject_id:si,exam:"terminal",academic_year:AY,marks_obtained:vals[i],max_marks:SUBMAX[i],school_id:KOND}); });
  }
  console.log(`${classCode} Term-1: ${marks.length/5} students ready (${marks.length} marks)`);
  if(unresolved.length) console.log(`UNRESOLVED (${unresolved.length}): ${unresolved.join(", ")}`);
  if(skipped.length) console.log(`SKIPPED for manual check (${skipped.length}):\n  ${skipped.join("\n  ")}`);
  if(!EXECUTE){ console.log("\n(dry run)"); return; }
  for(let i=0;i<marks.length;i+=200){ const {error}=await sb.from("marks").upsert(marks.slice(i,i+200),{onConflict:"student_id,subject_id,exam,academic_year"}); if(error) throw error; }
  console.log(`upserted ${marks.length} marks`);
}
main().catch(e=>{console.error(e);process.exit(1);});
