// Guard: nothing that could enable fraud or identity theft may be published by this app.
// Tax IDs (EIN/TIN/PTIN), federal registration numbers (UEI, D-U-N-S, DLN, FRN), the founder's NPN or home address,
// PO boxes, and legal documents (IRS notices, licenses, certificates, patent applications, contracts) stay private.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SKIP = new Set(['node_modules', '.git', 'dist', 'dev-dist', 'tests', 'android', 'ios', 'preview']);
const TEXT = new Set(['.ts', '.tsx', '.js', '.mjs', '.json', '.html', '.css', '.txt', '.svg', '.webmanifest']);
const DOC_NAME = /(EIN_COPY|CP.?575|SS-?4|W-?9|W-?12|PTIN|Insurance_License|Broker_cert|passport|drivers?_licen[cs]e|Patent_Application|patent__|Licensing_and_Management_System|contract|agreement|Vince)/i;
const PATTERNS: [RegExp, string][] = [
  // One exception: One Stop Rehabilitation Center's EIN. It is a 501(c)(3) taking donations (Givebutter), its EIN is
  // public by law, and donors need it for their tax records.
  [/\b(?!85-3488624\b)\d{2}-\d{7}\b/, 'a tax ID (EIN/TIN) number'],
  [/\b\d{3}-\d{2}-\d{4}\b/, 'a Social Security number'],
  [/\bP0\d{7}\b/, 'a PTIN'],
  [/\b(UEI|D-U-N-S|DUNS|DLN|FRN)\s*(Number|#|:)?\s*:?\s*#?[A-Z0-9]{9,14}\b/, 'a federal registration number'],
  [/7916345/, 'the founder\'s NPN'],
  [/Saint Marys|St\.? Marys St/i, 'the founder\'s home address'],
  [/PO Box 7191/i, 'a private mailing address'],
];

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name) || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p); else yield p;
  }
}

test('no tax IDs, registration numbers, private addresses or legal documents are published', () => {
  const found: string[] = [];
  for (const f of files(ROOT)) {
    const rel = f.slice(ROOT.length);
    if (/(^|\/)(public|assets|content)\//.test(rel) && DOC_NAME.test(rel)) found.push(`${rel}: a legal document in a public folder`);
    if (!TEXT.has(extname(f)) || /WHATS_NEW|CHECKLIST|INVENTORY|FINDINGS/.test(rel)) continue;
    const s = readFileSync(f, 'utf8');
    for (const [re, what] of PATTERNS) if (re.test(s)) found.push(`${rel}: ${what}`);
  }
  assert.deepEqual(found, []);
});
