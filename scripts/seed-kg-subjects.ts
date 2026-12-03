/**
 * Seed LKG + UKG subjects (Adeshwar Kondagaon) from the KG marksheet:
 * English, Hindi, Mathematics, General Knowledge, Rhymes.
 * Clones the exact rows already defined for Nursery for consistency.
 * Idempotent (skips a subject that already exists for the class).
 *   npx tsx scripts/seed-kg-subjects.ts            # dry run
 *   npx tsx scripts/seed-kg-subjects.ts --execute  # write
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
const EXECUTE = process.argv.includes("--execute");
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { db: { schema: "erp" }, auth: { persistSession: false } });
const KOND = "00000000-0000-0000-0000-000000000001";
const NURSERY = "7d1754f3-93bb-4790-bd12-e40c699918ef";
const TARGETS = { LKG: "f73f1fe1-41f6-479d-8400-de0b52a6a373", UKG: "228e542e-3ed3-4931-a198-8c785d458832" };

async function main() {
  const { data: nur } = await sb.from("subjects").select("name, category, sort_order").eq("class_id", NURSERY).order("sort_order").order("name");
  console.log("Nursery subjects (template):", JSON.stringify(nur));
  if (!nur || !nur.length) throw new Error("no Nursery subjects to clone");

  for (const [code, cid] of Object.entries(TARGETS)) {
    const { data: existing } = await sb.from("subjects").select("name").eq("class_id", cid);
    const have = new Set((existing ?? []).map((r) => String(r.name).toUpperCase().trim()));
    const toAdd = nur.filter((s) => !have.has(String(s.name).toUpperCase().trim()))
      .map((s) => ({ school_id: KOND, class_id: cid, name: s.name, category: s.category ?? "scholastic", sort_order: s.sort_order }));
    console.log(`\n${code} (${cid}): has ${have.size}, will add ${toAdd.length} -> ${toAdd.map((t) => t.name).join(", ") || "(none)"}`);
    if (EXECUTE && toAdd.length) {
      const { error } = await sb.from("subjects").insert(toAdd);
      if (error) throw error;
      console.log(`  inserted ${toAdd.length}`);
    }
  }
  if (!EXECUTE) console.log("\n(dry run — pass --execute to write)");
}
main().catch((e) => { console.error(e); process.exit(1); });
