export interface ReferenceSection {
  id: string;
  /** Full document title (usually the source filename without extension). */
  title: string;
  sourceFile?: string;
  /** Extracted HTML from Word / tables from Excel / text from .doc */
  html: string;
}

export interface ReferenceBundleFile {
  generatedAt: string;
  sections: ReferenceSection[];
}
