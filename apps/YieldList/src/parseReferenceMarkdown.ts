export interface ReferenceSection {
  id: string;
  title: string;
  body: string;
}

/**
 * Parses markdown produced with `<!-- id:slug -->` section markers and `## Title` lines.
 */
export function parseBundledMarkdown(raw: string): ReferenceSection[] {
  const lines = raw.split(/\r?\n/);
  const out: ReferenceSection[] = [];
  let id = "intro";
  let title = "Introduction";
  const body: string[] = [];
  let seenSectionMarker = false;

  const flush = () => {
    const b = body.join("\n").trim();
    body.length = 0;
    out.push({ id, title, body: b });
  };

  for (const line of lines) {
    const idLine = line.match(/^<!--\s*id:([\w-]+)\s*-->$/);
    if (idLine) {
      if (seenSectionMarker) flush();
      seenSectionMarker = true;
      id = idLine[1]!;
      title = id;
      continue;
    }
    const h2 = line.match(/^##\s+(.+)/);
    if (h2) {
      title = h2[1]!.trim();
      continue;
    }
    body.push(line);
  }
  if (seenSectionMarker) flush();
  return out;
}

export function formatReferenceBody(body: string): string[] {
  return body.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
}
