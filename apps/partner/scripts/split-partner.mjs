import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const htmlPath = path.join(root, 'partner.html');
const lines = fs.readFileSync(htmlPath, 'utf8').split(/\r?\n/);

const css = lines.slice(8, 1255).join('\n') + '\n';
const js = lines.slice(1906, 2956).join('\n') + '\n';
const head = lines.slice(0, 7).join('\n');
const mid = lines.slice(1256, 1904).join('\n');
const html =
  head +
  '\n    <link rel="stylesheet" href="partner.css">\n' +
  mid +
  '\n    <script src="partner.js" defer></script>\n</body>\n</html>\n';

fs.writeFileSync(path.join(root, 'partner.css'), css, 'utf8');
fs.writeFileSync(path.join(root, 'partner.js'), js, 'utf8');
fs.writeFileSync(path.join(root, 'partner.html'), html, 'utf8');
console.log('Wrote partner.css, partner.js, partner.html');
