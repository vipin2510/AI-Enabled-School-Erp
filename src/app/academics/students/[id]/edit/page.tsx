import Link from "next/link";
import { notFound } from "next/navigation";
import { requireDepartment, getCurrentSchoolId } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadClassesAndSections } from "../../../shared";
import { updateStudent } from "../../actions";
import StudentForm from "../../student-form";

export const dynamic = "force-dynamic";

export default async function EditStudentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const profile = await requireDepartment("academics");
  const schoolId = await getCurrentSchoolId(profile);
  const { id } = await params;
  const supabase = await createClient();

  // The student row and the class/section dropdowns are independent, so load
  // them together rather than one after the other.
  const [{ data: student }, { classes, sectionsByClass }] = await Promise.all([
    supabase
      .from("students")
      .select(
        "id, full_name, admission_no, class_id, section, gender, blood_group, date_of_birth, father_name, father_mobile, mother_name, mother_mobile, contact_number, alt_contact, address, is_hosteller, is_new_admission, category, status, student_photo_url, parent_photo_url, bus_fee_amount"
      )
      .eq("school_id", schoolId)
      .eq("id", id)
      .single(),
    loadClassesAndSections(schoolId),
  ]);

  if (!student) notFound();

  // Bind the student id into the update action so the form signature stays
  // (prevState, formData). `.bind` keeps it a real Server Action, which is
  // required to pass it across into the client <StudentForm>.
  const action = updateStudent.bind(null, id);

  return (
    <div className="max-w-3xl">
      <header className="mb-6">
        <Link href="/academics/students" className="text-sm text-stone-600 hover:underline">
          ← Students
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Edit Student</h1>
      </header>
      <div className="card p-6">
        <StudentForm
          action={action}
          classes={classes}
          sectionsByClass={sectionsByClass}
          submitLabel="Save changes"
          initial={{
            full_name: student.full_name ?? "",
            admission_no: student.admission_no ?? "",
            class_id: student.class_id ?? "",
            section: student.section ?? "",
            gender: student.gender ?? "",
            blood_group: student.blood_group ?? "",
            date_of_birth: student.date_of_birth ?? "",
            father_name: student.father_name ?? "",
            father_mobile: student.father_mobile ?? "",
            mother_name: student.mother_name ?? "",
            mother_mobile: student.mother_mobile ?? "",
            contact_number: student.contact_number ?? "",
            alt_contact: student.alt_contact ?? "",
            address: student.address ?? "",
            is_hosteller: student.is_hosteller ?? false,
            is_new_admission: student.is_new_admission ?? false,
            category: (student.category ?? "regular") as "regular" | "rte" | "staff_child",
            status: student.status ?? "active",
            student_photo_url: student.student_photo_url ?? "",
            parent_photo_url: student.parent_photo_url ?? "",
            bus_fee_amount: student.bus_fee_amount ?? null,
          }}
        />
      </div>
    </div>
  );
}
