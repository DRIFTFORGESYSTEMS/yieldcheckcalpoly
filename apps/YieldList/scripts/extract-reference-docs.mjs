/**
 * Reads Office files from Files/FSMS and Files/SOP GAP, writes JSON bundles for the app.
 * Run: npm run extract-docs
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import mammoth from "mammoth";
import WordExtractor from "word-extractor";
import xlsx from "xlsx";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const ROOT = join(__dirname, "..");
const OUT_DIR = join(ROOT, "src", "generated", "reference");

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeOrganizationText(s) {
  return String(s)
    .replace(/\bZendejas\s+Farms\b/gi, "Cal Poly Pomona Farm - Spadra Ranch")
    .replace(/\bJavier\s+Zendejas\b/gi, "Kathleen Blakistone")
    .replace(/\bSpencer\s+Bray\b/gi, "Kathleen Blakistone")
    .replace(/\bCoachella\b/gi, "Spadra");
}

/** Anchor id used in-app (matches docLinks.ts). */
function fsmsAnchorFromFilename(name) {
  const range = name.match(/^SOP FSMS (\d+\.\d+-\d+\.\d+)/i);
  if (range) return `fsms-${range[1].replace(/\./g, "-")}`;
  const single = name.match(/^SOP FSMS (\d+\.\d+[a-z]?)/i);
  if (single) return `fsms-${single[1].replace(/\./g, "-")}`;
  return null;
}

function gapAnchorFromFilename(name) {
  const m = name.match(/^SOP GAP (\d+\.\d+)/i);
  if (m) return `gap-${m[1].replace(/\./g, "-")}`;
  return null;
}

function fsmsSortKey(name) {
  const range = name.match(/^SOP FSMS (\d+)\.(\d+)-(\d+)\.(\d+)/i);
  if (range) return [+range[1], +range[2], 0, +range[3], +range[4], 0];
  const m = name.match(/^SOP FSMS (\d+)\.(\d+)([a-z]?)/i);
  if (!m) return [9999, 0, 0, 0, 0, 0];
  const letter = m[3] ? m[3].toLowerCase().charCodeAt(0) - 96 : 0;
  return [+m[1], +m[2], letter, 0, 0, 0];
}

function gapSortKey(name) {
  const m = name.match(/^SOP GAP (\d+)\.(\d+)/i);
  if (!m) return [9999, 0];
  return [+m[1], +m[2]];
}

function compareKeys(a, b) {
  const ka = a.sortKey;
  const kb = b.sortKey;
  for (let i = 0; i < Math.max(ka.length, kb.length); i++) {
    const da = ka[i] ?? 0;
    const db = kb[i] ?? 0;
    if (da !== db) return da - db;
  }
  return a.name.localeCompare(b.name);
}

async function extractOfficeFile(filePath) {
  const ext = extname(filePath).toLowerCase();
  if (ext === ".docx") {
    const buf = readFileSync(filePath);
    const { value } = await mammoth.convertToHtml({ buffer: buf });
    return value || "<p>(No extractable body.)</p>";
  }
  if (ext === ".xlsx") {
    const buf = readFileSync(filePath);
    const wb = xlsx.read(buf, { type: "buffer" });
    let html = "";
    for (const sheetName of wb.SheetNames) {
      const sheet = wb.Sheets[sheetName];
      if (!sheet) continue;
      html += `<h4 class="ref-sheet-title">Sheet: ${escapeHtml(sheetName)}</h4>`;
      html += xlsx.utils.sheet_to_html(sheet);
    }
    return html || "<p>(Empty workbook.)</p>";
  }
  if (ext === ".doc") {
    const extractor = new WordExtractor();
    const doc = await extractor.extract(filePath);
    const text = doc.getBody();
    return `<pre class="ref-doc-pre">${escapeHtml(text)}</pre>`;
  }
  return "";
}

async function buildBundle(dir, kind) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return { generatedAt: new Date().toISOString(), sections: [] };
  }

  const office = names.filter((n) => {
    const e = extname(n).toLowerCase();
    return e === ".docx" || e === ".xlsx" || e === ".doc";
  });

  const items = office.map((name) => {
    const id =
      kind === "fsms" ? fsmsAnchorFromFilename(name) : gapAnchorFromFilename(name);
    const sortKey = kind === "fsms" ? fsmsSortKey(name) : gapSortKey(name);
    const title = basename(name, extname(name));
    return { name, id, sortKey, title, path: join(dir, name) };
  });

  items.filter((x) => x.id == null).forEach((x) => {
    console.warn(`[extract-docs] Skip (no SOP id in name): ${x.name}`);
  });

  const ok = items.filter((x) => x.id != null).sort(compareKeys);
  const sections = [];

  for (const item of ok) {
    try {
      const html = normalizeOrganizationText(await extractOfficeFile(item.path));
      if (!html.trim()) {
        sections.push({
          id: item.id,
          title: item.title,
          sourceFile: item.name,
          html: `<p class="ref-doc-empty">No content extracted from <strong>${escapeHtml(item.name)}</strong>.</p>`,
        });
        continue;
      }
      sections.push({
        id: item.id,
        title: item.title,
        sourceFile: item.name,
        html,
      });
    } catch (err) {
      console.error(`[extract-docs] ${item.name}:`, err);
      sections.push({
        id: item.id,
        title: item.title,
        sourceFile: item.name,
        html: `<p class="ref-doc-error">Could not read this file: ${escapeHtml(String(err))}</p>`,
      });
    }
  }

  return { generatedAt: new Date().toISOString(), sections };
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const fsmsDir = join(ROOT, "Files", "FSMS");
  const gapDir = join(ROOT, "Files", "SOP GAP");

  const fsms = await buildBundle(fsmsDir, "fsms");
  const gap = await buildBundle(gapDir, "gap");

  writeFileSync(join(OUT_DIR, "fsms.bundle.json"), JSON.stringify(fsms, null, 0), "utf8");
  writeFileSync(join(OUT_DIR, "gap.bundle.json"), JSON.stringify(gap, null, 0), "utf8");

  console.log(
    `[extract-docs] Wrote ${fsms.sections.length} FSMS + ${gap.sections.length} SOP GAP sections → src/generated/reference/`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
