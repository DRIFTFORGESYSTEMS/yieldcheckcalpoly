import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const htmlPath = path.join(root, 'index.html');
const raw = fs.readFileSync(htmlPath, 'utf8');
const lines = raw.split(/\r?\n/);

/** Legacy tool: only run when index.html is a monolith with inline &lt;style&gt; / script blocks at historical line offsets. */
if (!raw.includes('<style>') || lines.length < 1200) {
  console.warn(
    'split-partner.mjs: index.html is the multi-file shell (external partner.css / partner.js). No monolith to split — exiting without changes.'
  );
  process.exit(0);
}

const css = lines.slice(8, 1255).join('\n') + '\n';
const js = lines.slice(1906, 2956).join('\n') + '\n';
const head = lines.slice(0, 7).join('\n');
const mid = lines.slice(1256, 1904).join('\n');
const html =
  head +
  '\n    <link rel="stylesheet" href="./partner.css">\n' +
  mid +
  '\n    <script src="./index.js"></script>\n    <script src="./partner.js" defer></script>\n</body>\n</html>\n';

fs.writeFileSync(path.join(root, 'partner.css'), css, 'utf8');
fs.writeFileSync(path.join(root, 'partner.js'), js, 'utf8');
fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');
console.log('Wrote partner.css, partner.js, index.html');
