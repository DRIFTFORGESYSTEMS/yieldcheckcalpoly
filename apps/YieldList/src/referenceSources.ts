import type { ReferenceBundleFile, ReferenceSection } from "./referenceTypes";
import fsmsBundle from "./generated/reference/fsms.bundle.json";
import gapBundle from "./generated/reference/gap.bundle.json";

function asBundle(raw: unknown): ReferenceBundleFile {
  if (!raw || typeof raw !== "object") return { generatedAt: "", sections: [] };
  const o = raw as Record<string, unknown>;
  const sections = Array.isArray(o.sections) ? (o.sections as ReferenceSection[]) : [];
  return {
    generatedAt: typeof o.generatedAt === "string" ? o.generatedAt : "",
    sections: sections.filter(
      (s) => s && typeof s.id === "string" && typeof s.title === "string" && typeof s.html === "string"
    ),
  };
}

const fsms = asBundle(fsmsBundle);
const gap = asBundle(gapBundle);

export const FSMS_SECTIONS: ReferenceSection[] = fsms.sections;
export const GAP_SECTIONS: ReferenceSection[] = gap.sections;

export type ReferenceBundle = "fsms" | "gap";

export function sectionsForBundle(bundle: ReferenceBundle): ReferenceSection[] {
  return bundle === "fsms" ? FSMS_SECTIONS : GAP_SECTIONS;
}
