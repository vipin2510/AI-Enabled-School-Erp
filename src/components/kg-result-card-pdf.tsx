import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";

// KG (pre-primary) marksheet — a distinct, simpler layout from the 1–12 card:
// three Terminal columns only (no Unit Tests), per-subject Max/Min, a 20/30/50
// aggregate block, and Regularity / Discipline / Punctuality conduct grades at
// the foot. A dumb renderer; `kg-marksheet.ts` fills the rows.

export type KgSubjectRow = {
  name: string;
  max: number;
  min: number;
  terms: (number | null)[]; // [t1, t2, t3]
  agg: (number | null)[]; // weighted [20%, 30%, 50%]
  total: number | null;
};

export type KgGenericRow = {
  label: string;
  bold?: boolean;
  maxCell?: string | number | null;
  minCell?: string | number | null;
  terms?: (string | number | null)[]; // under TERMINAL EXAMINATION
  agg?: (string | number | null)[]; // under AGGREGATE term columns
  total?: string | number | null; // TOTAL AGGRIGATE
};

export type KgMarksheetData = {
  schoolName: string;
  academicYear: string;
  className: string;
  section: string;
  studentName: string;
  subjects: KgSubjectRow[];
  rows: KgGenericRow[];
  conduct: { regularity: string; discipline: string; punctuality: string };
};

const F = { name: 3.0, max: 0.95, min: 0.95, t: 1.25, a: 1.15, total: 1.5 };
const TERM_BLOCK = F.t * 3;
const AGG_BLOCK = F.a * 3 + F.total;

const styles = StyleSheet.create({
  page: { padding: 20, fontSize: 8, fontFamily: "Helvetica", color: "#111827" },
  outer: { borderWidth: 1, borderColor: "#111827" },
  titleRow: { borderBottomWidth: 1, borderBottomColor: "#111827", paddingVertical: 4, alignItems: "center" },
  title: { fontSize: 11, fontWeight: 700, letterSpacing: 0.3 },
  subtitle: { fontSize: 9, fontWeight: 700, marginTop: 1 },
  infoRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#111827" },
  nameCell: {
    flexGrow: 1, flexBasis: 0, paddingHorizontal: 6, paddingVertical: 5,
    fontSize: 9, fontWeight: 700, borderRightWidth: 1, borderRightColor: "#111827",
  },
  classCell: { width: 190, paddingHorizontal: 6, paddingVertical: 5, fontSize: 9, fontWeight: 700 },
  row: { flexDirection: "row", alignItems: "stretch" },
  cell: {
    borderRightWidth: 1, borderRightColor: "#111827", borderBottomWidth: 1, borderBottomColor: "#111827",
    paddingVertical: 2.5, paddingHorizontal: 2, textAlign: "center", justifyContent: "center",
  },
  headCell: { backgroundColor: "#f3f4f6", fontWeight: 700, fontSize: 7 },
  groupCell: { backgroundColor: "#e5e7eb", fontWeight: 700, fontSize: 8, letterSpacing: 0.3 },
  nameColCell: { textAlign: "left", paddingLeft: 5 },
  bold: { fontWeight: 700 },
  conductRow: { flexDirection: "row", justifyContent: "space-around", paddingTop: 16, paddingHorizontal: 8 },
  conductBox: { alignItems: "center", width: 150 },
  conductLabel: { fontSize: 8, fontWeight: 700, marginBottom: 3 },
  conductVal: { fontSize: 9, fontWeight: 700, borderWidth: 1, borderColor: "#111827", paddingVertical: 2, paddingHorizontal: 18 },
  sigRow: { flexDirection: "row", justifyContent: "space-between", paddingTop: 20, paddingHorizontal: 8 },
  sig: { fontSize: 8, fontWeight: 700 },
});

function fmt(v: number | string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "-";
  if (typeof v === "string") return v;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

function Cell({ children, flex, style }: { children?: React.ReactNode; flex: number; style?: object }) {
  return (
    <View style={[styles.cell, { flexGrow: flex, flexBasis: 0 }, style ?? {}] as never}>
      <Text>{children}</Text>
    </View>
  );
}

export function KgResultCardPdf({ data }: { data: KgMarksheetData }) {
  return (
    <Document>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <View style={styles.outer}>
          {/* Title */}
          <View style={styles.titleRow}>
            <Text style={styles.title}>{data.schoolName}</Text>
            <Text style={styles.subtitle}>YEAR {data.academicYear}</Text>
          </View>

          {/* Name + Class */}
          <View style={styles.infoRow}>
            <Text style={styles.nameCell}>NAME OF STUDENT :- {data.studentName}</Text>
            <Text style={styles.classCell}>
              Class - {data.className} {data.section ? `'${data.section}'` : ""}
            </Text>
          </View>

          {/* Group header */}
          <View style={styles.row}>
            <Cell flex={F.name} style={[styles.groupCell, styles.nameColCell]}>MAIN SUBJECT</Cell>
            <Cell flex={F.max} style={styles.headCell}>Max.{"\n"}Marks</Cell>
            <Cell flex={F.min} style={styles.headCell}>Min.{"\n"}Marks</Cell>
            <Cell flex={TERM_BLOCK} style={styles.groupCell}>TERMINAL EXAMINATION</Cell>
            <Cell flex={AGG_BLOCK} style={[styles.groupCell, { borderRightWidth: 0 }]}>AGGREGATE</Cell>
          </View>

          {/* Sub header */}
          <View style={styles.row}>
            <Cell flex={F.name} style={[styles.headCell, styles.nameColCell]}> </Cell>
            <Cell flex={F.max} style={styles.headCell}> </Cell>
            <Cell flex={F.min} style={styles.headCell}> </Cell>
            <Cell flex={F.t} style={styles.headCell}>TERM - I{"\n"}Marks Obtd.</Cell>
            <Cell flex={F.t} style={styles.headCell}>TERM - II{"\n"}Marks Obtd.</Cell>
            <Cell flex={F.t} style={styles.headCell}>TERM - III{"\n"}Marks Obtd.</Cell>
            <Cell flex={F.a} style={styles.headCell}>TERM - I{"\n"}20%</Cell>
            <Cell flex={F.a} style={styles.headCell}>TERM - II{"\n"}30%</Cell>
            <Cell flex={F.a} style={styles.headCell}>TERM - III{"\n"}50%</Cell>
            <Cell flex={F.total} style={[styles.headCell, { borderRightWidth: 0 }]}>TOTAL{"\n"}AGGRIGATE</Cell>
          </View>

          {/* Subject rows */}
          {data.subjects.map((s, i) => (
            <View key={i} style={styles.row}>
              <Cell flex={F.name} style={[styles.nameColCell, styles.bold]}>{s.name}</Cell>
              <Cell flex={F.max}>{fmt(s.max)}</Cell>
              <Cell flex={F.min}>{fmt(s.min)}</Cell>
              <Cell flex={F.t}>{fmt(s.terms[0])}</Cell>
              <Cell flex={F.t}>{fmt(s.terms[1])}</Cell>
              <Cell flex={F.t}>{fmt(s.terms[2])}</Cell>
              <Cell flex={F.a}>{fmt(s.agg[0])}</Cell>
              <Cell flex={F.a}>{fmt(s.agg[1])}</Cell>
              <Cell flex={F.a}>{fmt(s.agg[2])}</Cell>
              <Cell flex={F.total} style={{ borderRightWidth: 0 }}>{fmt(s.total)}</Cell>
            </View>
          ))}

          {/* Generic rows below */}
          {data.rows.map((r, i) => {
            const cs = r.bold ? styles.bold : {};
            const terms = r.terms ?? [];
            const agg = r.agg ?? [];
            return (
              <View key={i} style={styles.row}>
                <Cell flex={F.name} style={[styles.nameColCell, cs]}>{r.label}</Cell>
                <Cell flex={F.max} style={cs}>{fmt(r.maxCell)}</Cell>
                <Cell flex={F.min} style={cs}>{fmt(r.minCell)}</Cell>
                <Cell flex={F.t} style={cs}>{fmt(terms[0])}</Cell>
                <Cell flex={F.t} style={cs}>{fmt(terms[1])}</Cell>
                <Cell flex={F.t} style={cs}>{fmt(terms[2])}</Cell>
                <Cell flex={F.a} style={cs}>{fmt(agg[0])}</Cell>
                <Cell flex={F.a} style={cs}>{fmt(agg[1])}</Cell>
                <Cell flex={F.a} style={cs}>{fmt(agg[2])}</Cell>
                <Cell flex={F.total} style={[cs, { borderRightWidth: 0 }]}>{fmt(r.total)}</Cell>
              </View>
            );
          })}
        </View>

        {/* Conduct grades */}
        <View style={styles.conductRow}>
          {[
            ["Regularity", data.conduct.regularity],
            ["Discipline", data.conduct.discipline],
            ["Punctuality", data.conduct.punctuality],
          ].map(([label, val]) => (
            <View key={label} style={styles.conductBox}>
              <Text style={styles.conductLabel}>{label}</Text>
              <Text style={styles.conductVal}>{val || "-"}</Text>
            </View>
          ))}
        </View>

        {/* Signatures */}
        <View style={styles.sigRow}>
          <Text style={styles.sig}>Signature of Class Teacher</Text>
          <Text style={styles.sig}>Signature of Exam In Charge</Text>
          <Text style={styles.sig}>Signature of Principal</Text>
        </View>
      </Page>
    </Document>
  );
}
