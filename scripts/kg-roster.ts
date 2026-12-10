/** Create LKG section B + the new 2026-27 KG students, idempotent. Dry-run default. */
import "dotenv/config";
import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
const EXECUTE = process.argv.includes("--execute");
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { db: { schema: "erp" }, auth: { persistSession: false } });
const KOND = "00000000-0000-0000-0000-000000000001";
const LKG = "f73f1fe1-41f6-479d-8400-de0b52a6a373";
const UKG = "228e542e-3ed3-4931-a198-8c785d458832";
const data = JSON.parse(readFileSync("/private/tmp/claude-501/-Users-vipinkumargautam/4b0d8824-2ae1-468f-9c5d-585bc377a31a/scratchpad/kg-marks.json","utf8"));
const norm = (s:string)=>s.toUpperCase().replace(/\./g," ").replace(/\b(KU|KUMAR|KR)\b/g," ").replace(/[^A-Z ]/g," ").split(/\s+/).filter(Boolean).sort().join(" ");
// Variant register-names that ALREADY exist in DB under a different spelling — do NOT create.
const VARIANTS = new Set(["Aagya Saud","Yeewan Dewangan","Purvansh Gayakwad","Love Ku Suryavanshi","Navya Verma","Amshika Kuldeep","Aarushi Soni","Rani Kaur","Kemal Dewangan","Riganshi Sosi","Samriddhi Wasnikar","Shreya Yadav","Aarav Tripathi","Amyesh Navik","Anvit Grahalwat","MD Arham Aslam","Shivam Markandey"].map(norm));
// Students who were ABSENT in the term-2 sheet (no mark) but still need a record.
const ABSENT = [["Pushkar Tiwari",LKG,"A"],["Rohitaksha Sonkar",LKG,"A"],["Nabhy Lilhare",LKG,"B"]] as [string,string,string][];

async function main(){
  // roster rows to resolve: [name, classId, section]
  const roster: [string,string,string][] = [];
  for (const [nm] of Object.entries(data.lkg_english.A)) roster.push([nm,LKG,"A"]);
  for (const [nm] of Object.entries(data.lkg_english.B)) roster.push([nm,LKG,"B"]);
  for (const [nm] of Object.entries(data.ukg_hindi)) roster.push([nm,UKG,"A"]);
  roster.push(...ABSENT);

  const { data: dbSt } = await sb.from("students").select("full_name,class_id").in("class_id",[LKG,UKG]);
  const existing = new Set((dbSt??[]).map(s=>`${s.class_id}|${norm(s.full_name)}`));
  const { data: secs } = await sb.from("sections").select("name,class_id").eq("class_id",LKG);
  const hasB = (secs??[]).some(s=>s.name==="B");

  const toCreate: {full_name:string;class_id:string;section:string;school_id:string;is_new_admission:boolean}[] = [];
  const seen = new Set<string>();
  for (const [name,cid,sec] of roster){
    const key = `${cid}|${norm(name)}`;
    if (existing.has(key) || VARIANTS.has(norm(name)) || seen.has(key)) continue;
    seen.add(key);
    toCreate.push({ full_name:name.replace(/\bKu\b/,"Kumar"), class_id:cid, section:sec, school_id:KOND, is_new_admission:true });
  }
  const lkgNew = toCreate.filter(s=>s.class_id===LKG), ukgNew = toCreate.filter(s=>s.class_id===UKG);
  console.log(`LKG section B exists: ${hasB}${hasB?"":" -> will create"}`);
  console.log(`New students to create: ${toCreate.length}  (LKG ${lkgNew.length}, UKG ${ukgNew.length})`);
  console.log("  LKG:", lkgNew.map(s=>`${s.full_name}[${s.section}]`).join(", "));
  console.log("  UKG:", ukgNew.map(s=>s.full_name).join(", "));

  if(!EXECUTE){ console.log("\n(dry run — pass --execute)"); return; }
  if(!hasB){ const {error}=await sb.from("sections").insert({class_id:LKG,name:"B",school_id:KOND}); if(error) throw error; console.log("created LKG section B"); }
  if(toCreate.length){ const {error}=await sb.from("students").insert(toCreate); if(error) throw error; console.log(`created ${toCreate.length} students`); }
}
main().catch(e=>{console.error(e);process.exit(1);});
