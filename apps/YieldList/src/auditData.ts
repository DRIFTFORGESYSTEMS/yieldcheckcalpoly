/**
 * Checklist derived from extractable text in
 * "Module 1 Internal Audit - Coachella MAR 2026.docx".
 * Most requirement wording in the source is embedded as images; prompts here
 * are aligned to the filled responses captured from the document XML.
 */

export type ChecklistChoice = "yes" | "partial" | "no" | "na";

export const CHOICE_LABELS: Record<ChecklistChoice, string> = {
  yes: "Yes — compliant",
  partial: "Partial — action needed",
  no: "No — non-compliant",
  na: "N/A",
};

export interface AuditItem {
  id: string;
  prompt: string;
  /** Verbatim-style note from the completed March 2026 audit */
  referenceResponse: string;
}

export interface AuditSection {
  id: string;
  title: string;
  subtitle?: string;
  items: AuditItem[];
}

export const AUDIT_META = {
  title: "Module 1 Internal Audit",
  location: "Coachella",
  period: "March 2026",
  conductedNote: "Conducted 3/25/26 · Spencer Bray",
};

export const SECTIONS: AuditSection[] = [
  {
    id: "management",
    title: "Management & commitment",
    subtitle: "Policy, structure, and review",
    items: [
      {
        id: "m1",
        prompt:
          "Food safety / FSMS policy is documented, current, and signed by responsible management.",
        referenceResponse:
          "Yes, there is a documented policy, signed by Javier Zendejas, Operations Supervisor.",
      },
      {
        id: "m2",
        prompt: "Current organizational chart is available defining food safety responsibilities.",
        referenceResponse: "Yes, there is an organizational chart.",
      },
      {
        id: "m3",
        prompt:
          "Food safety team or committee exists; meetings and decisions are logged.",
        referenceResponse:
          "Yes, there is a food safety committee and logs of meetings.",
      },
      {
        id: "m4",
        prompt: "Training needs are managed through a defined training system.",
        referenceResponse: "Yes, a training management system is in place.",
      },
      {
        id: "m5",
        prompt:
          "Documented management review occurs at least annually, including resources and changes.",
        referenceResponse:
          "Yes, a documented management review is conducted every 12 months, which includes an evaluation of resources and records of changes made.",
      },
      {
        id: "m6",
        prompt:
          "Applicable regulations and commodity guidelines (e.g. Produce Safety Rule, tomato supply chain) are on file.",
        referenceResponse:
          "Yes, a copy of the Produce Safety Rule is on file, as are the Commodity Specific Food Safety Guidelines for the Fresh Tomato Supply Chain.",
      },
    ],
  },
  {
    id: "documents",
    title: "Document & record control",
    subtitle: "FSMS 2.1 and related records",
    items: [
      {
        id: "d1",
        prompt: "Document control criteria (as applicable to this row in the audit form).",
        referenceResponse: "Yes, documented in SOP FSMS 2.1 Document Control.",
      },
      {
        id: "d2",
        prompt: "Document control criteria (as applicable to this row in the audit form).",
        referenceResponse: "Yes, documented in SOP FSMS 2.1 Document Control.",
      },
      {
        id: "d3",
        prompt: "Document control criteria (as applicable to this row in the audit form).",
        referenceResponse: "Yes, documented in SOP FSMS 2.1 Document Control.",
      },
      {
        id: "d4",
        prompt: "Document control criteria (as applicable to this row in the audit form).",
        referenceResponse: "Yes, documented in SOP FSMS 2.1 Document Control.",
      },
      {
        id: "d5",
        prompt: "Records and test results are reviewed and signed off by authorized personnel.",
        referenceResponse: "Yes, records and test results are signed off by Spencer Bray.",
      },
    ],
  },
  {
    id: "sops",
    title: "Procedures & corrective action",
    subtitle: "SOPs, master copies, and CAPA",
    items: [
      {
        id: "s1",
        prompt: "SOP creation, approval, and master-copy control are defined and followed.",
        referenceResponse:
          "Yes, described in SOP FSMS 3.1-3.2 SOP Creation and Master Copy.",
      },
      {
        id: "s2",
        prompt: "SOP creation, approval, and master-copy control are defined and followed.",
        referenceResponse:
          "Yes, described in SOP FSMS 3.1-3.2 SOP Creation and Master Copy.",
      },
      {
        id: "s3",
        prompt: "Corrective action process is documented and used when required.",
        referenceResponse: "Yes, described in SOP FSMS 3.3 Corrective Action Procedure.",
      },
      {
        id: "s4",
        prompt: "Corrective action records use the approved form / workflow.",
        referenceResponse: "Yes, the Corrective Action Form.",
      },
    ],
  },
  {
    id: "audits",
    title: "Internal audits & inspections",
    subtitle: "FSMS Section 4",
    items: [
      {
        id: "a1",
        prompt: "Internal audit program is defined and executed per procedure.",
        referenceResponse: "Yes, described in SOP FSMS 4.1 Internal Audits.",
      },
      {
        id: "a2",
        prompt: "Regulatory inspections are managed per procedure.",
        referenceResponse: "Yes, described in SOP FSMS 4.2 Regulatory Inspections.",
      },
      {
        id: "a3",
        prompt: "Third-party / contracted inspections are tracked and addressed.",
        referenceResponse: "Yes, prior contracted inspections.",
      },
      {
        id: "a4",
        prompt: "Requirements of SOP FSMS 4.4 are met.",
        referenceResponse: "Yes, documented in SOP FSMS 4.4.",
      },
    ],
  },
  {
    id: "equipment",
    title: "Equipment & monitoring",
    items: [
      {
        id: "e1",
        prompt: "Vehicle / equipment calibration or inspection records are maintained.",
        referenceResponse:
          "Yes, vehicle calibration records are documented on the Monthly Tractor Calibration Inspection.",
      },
    ],
  },
  {
    id: "product",
    title: "Product status & customer issues",
    subtitle: "Release, hold, complaints",
    items: [
      {
        id: "p1",
        prompt: "Product release is controlled per approved procedure.",
        referenceResponse: "Yes, described in SOP FSMS 5.3 Product Release",
      },
      {
        id: "p2",
        prompt: "Preharvest / release documentation is completed as required.",
        referenceResponse: "Yes, product releases are documented on the Daily Preharvest Form.",
      },
      {
        id: "p3",
        prompt: "On-hold and rejected product are managed per procedure.",
        referenceResponse: "Yes, described in SOP FSMS 5.1 On Hold and Rejected Items.",
      },
      {
        id: "p4",
        prompt: "Customer complaints are handled per procedure.",
        referenceResponse: "Yes, described in SOP FSMS 5.5 Customer Complaints.",
      },
    ],
  },
  {
    id: "suppliers",
    title: "Supplier approval & verification",
    subtitle: "FSMS Section 6",
    items: [
      {
        id: "u1",
        prompt: "Approved supplier program is documented and implemented.",
        referenceResponse: "Yes, described in SOP FSMS 6.3 Approved Supplier Program.",
      },
      {
        id: "u2",
        prompt: "Approved supplier list is current and controlled.",
        referenceResponse: "Yes, described in SOP FSMS 6.1 Approved Supplier List.",
      },
      {
        id: "u3",
        prompt: "Approved supplier list is current and controlled.",
        referenceResponse: "Yes, described in SOP FSMS 6.1 Approved Supplier List.",
      },
      {
        id: "u4",
        prompt: "Objective evidence of supplier verification / approval is available.",
        referenceResponse: "Yes, documented evidence is available.",
      },
    ],
  },
  {
    id: "lab",
    title: "Laboratory & testing",
    items: [
      {
        id: "l1",
        prompt: "Product / environmental testing is conducted through an approved laboratory.",
        referenceResponse: "Yes, testing is being conducted by Primus Labs.",
      },
    ],
  },
  {
    id: "trace",
    title: "Traceability & recall",
    subtitle: "FSMS Section 7",
    items: [
      {
        id: "t1",
        prompt: "Traceability system is documented and functional.",
        referenceResponse: "Yes, described in SOP FSMS 7.1 Traceability System.",
      },
      {
        id: "t2",
        prompt: "Recall / withdrawal plan exists and is maintained.",
        referenceResponse: "Yes, described in SOP FSMS 7.2 Recall Plan.",
      },
      {
        id: "t3",
        prompt: "Recall / traceback exercises are performed on schedule.",
        referenceResponse:
          "Testing of recall procedures is conducted every six months. Last traceback exercise was conducted 1/16/26.",
      },
    ],
  },
  {
    id: "defense",
    title: "Food fraud, defense & emergency",
    subtitle: "FSMS Section 8 & GAP",
    items: [
      {
        id: "f1",
        prompt: "Food fraud vulnerability assessment is documented.",
        referenceResponse:
          "Yes, a food fraud vulnerability assessment is available. SOP FSMS 8.1 Food Fraud.",
      },
      {
        id: "f2",
        prompt: "Food defense measures are defined (including GAP references as applicable).",
        referenceResponse: "Yes, described in SOP GAP 6.0 Food Defense",
      },
      {
        id: "f3",
        prompt: "Food defense-related records are maintained.",
        referenceResponse: "Yes, records are maintained.",
      },
      {
        id: "f4",
        prompt: "Emergency contact list is current and available.",
        referenceResponse: "Yes, described in SOP FSMS 8.4 Emergency Contact List.",
      },
      {
        id: "f5",
        prompt: "Visitors and contractors follow food defense / site rules.",
        referenceResponse:
          "Yes, visitors and contractors are required to adhere to food defense procedures.",
      },
    ],
  },
];

export function allItemIds(): string[] {
  return SECTIONS.flatMap((s) => s.items.map((i) => i.id));
}
