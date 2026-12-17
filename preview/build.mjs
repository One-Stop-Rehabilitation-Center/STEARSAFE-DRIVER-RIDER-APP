// Builds the self-contained preview into preview/dist: index.html, app.js, app.css and the billboard images.
// Usage (from the app folder): node preview/build.mjs   — needs esbuild, react, react-dom and tailwindcss.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..');
const out = path.join(here, 'dist');
const NODE_PATH = process.env.PREVIEW_NODE_PATH || path.join(root, 'node_modules');
const require = createRequire(path.join(NODE_PATH, 'x.js'));
const { build } = require('esbuild');
const { compile } = require('tailwindcss');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const shim = (f) => path.join(here, 'shims', f);
const alias = {
  'html5-qrcode': shim('html5-qrcode.ts'),
  'lucide-react': shim('lucide-react.tsx'),
  'firebase/app': shim('firebase-app.ts'),
  'firebase/auth': shim('firebase-auth.ts'),
  'firebase/firestore': shim('firebase-firestore.ts'),
  '@capacitor/core': shim('capacitor-core.ts'),
  '@capacitor/geolocation': shim('capacitor-geolocation.ts'),
  '@capacitor/local-notifications': shim('capacitor-local-notifications.ts'),
  '@capacitor-community/bluetooth-le': shim('bluetooth-le.ts'),
  qrcode: shim('qrcode.ts'),
};
const env = { BASE_URL: './', VITE_FIREBASE_API_KEY: 'preview', VITE_FIREBASE_PROJECT_ID: 'preview', VITE_FIREBASE_APP_ID: 'preview', VITE_FIREBASE_AUTH_DOMAIN: 'preview', VITE_TEARS_FEED_URL: '/api/tears-feed', VITE_TEARS_CHANNEL_STREAM: 'tears-preview.mp4', VITE_TEARS_CHANNEL_YOUTUBE: 'https://www.youtube.com/@T.E.A.R.S.Channel-h3u' };

await build({
  entryPoints: [path.join(here, 'main.tsx')],
  bundle: true,
  outfile: path.join(out, 'app.js'),
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  jsx: 'automatic',
  minify: true,
  nodePaths: [NODE_PATH],
  define: { 'import.meta.env': JSON.stringify(env), 'process.env.NODE_ENV': '"production"' },
  plugins: [{
    name: 'preview-alias',
    setup(b) {
      b.onResolve({ filter: /^(lucide-react|firebase\/(app|auth|firestore)|@capacitor\/(core|geolocation|local-notifications)|@capacitor-community\/bluetooth-le|qrcode|html5-qrcode)$/ }, (a) => ({ path: alias[a.path] }));
      b.onResolve({ filter: /^react(-dom)?(\/.*)?$/ }, (a) => ({ path: require.resolve(a.path) }));
    },
  }],
  logLevel: 'warning',
});

// Tailwind v4: compile the app's stylesheet with every class name that appears in the app's source.
const twDir = path.dirname(require.resolve('tailwindcss/package.json'));
const sources = [];
const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(tsx?|jsx?)$/.test(f.name)) sources.push(fs.readFileSync(p, 'utf8')); } };
walk(path.join(root, 'src', 'v1'));
walk(path.join(root, 'src', 'components'));
walk(here);
const candidates = new Set();
for (const s of sources) for (const t of s.split(/[\s"'`{}<>()=,;]+/)) if (t && t.length < 120) candidates.add(t);
const compiler = await compile(fs.readFileSync(path.join(root, 'src', 'index.css'), 'utf8'), {
  base: root,
  loadStylesheet: async (id) => {
    const file = id === 'tailwindcss' ? path.join(twDir, 'index.css') : path.join(twDir, id.replace(/^tailwindcss\//, '') + (id.endsWith('.css') ? '' : '.css'));
    return { path: file, base: path.dirname(file), content: fs.readFileSync(file, 'utf8') };
  },
});
const css = compiler.build([...candidates]) + '\n' + fs.readFileSync(path.join(here, 'preview.css'), 'utf8');
fs.writeFileSync(path.join(out, 'app.css'), css);

for (const img of ['billboard-home.jpg', 'billboard-home-sm.jpg', 'tears-logo-512.png']) fs.copyFileSync(path.join(root, 'public', img), path.join(out, img));
fs.copyFileSync(path.join(here, 'tears-preview.mp4'), path.join(out, 'tears-preview.mp4'));
fs.copyFileSync(path.join(root, '..', 'tears-channel-v2', 'preview', 'media', 'radio-sample.mp3'), path.join(out, 'tea-radio-sample.mp3'));
fs.writeFileSync(path.join(out, 'index.html'), `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>STEARSafe app preview</title>
<link rel="stylesheet" href="app.css" />
</head>
<body>
<div id="root"></div>
<script src="app.js"></script>
</body>
</html>
`);
console.log('Preview built:', fs.readdirSync(out).map((f) => `${f} ${(fs.statSync(path.join(out, f)).size / 1024).toFixed(0)} KB`).join(', '));
