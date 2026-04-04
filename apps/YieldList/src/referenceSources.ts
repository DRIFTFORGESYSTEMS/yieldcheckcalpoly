import fsmsRaw from "../Files/FSMS/FSMS-reference.md?raw";
import gapRaw from "../Files/SOP GAP/SOP-GAP-reference.md?raw";
import { parseBundledMarkdown, type ReferenceSection } from "./parseReferenceMarkdown";

export const FSMS_SECTIONS: ReferenceSection[] = parseBundledMarkdown(fsmsRaw);
export const GAP_SECTIONS: ReferenceSection[] = parseBundledMarkdown(gapRaw);

export type ReferenceBundle = "fsms" | "gap";

export function sectionsForBundle(bundle: ReferenceBundle): ReferenceSection[] {
  return bundle === "fsms" ? FSMS_SECTIONS : GAP_SECTIONS;
}
