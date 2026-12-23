/**
 * Zero-dependency bundler that compiles the modular ES2022 web/ app into a single
 * self-contained HTML file with per-module scope isolation (preventing any identifier collisions)
 * and built-in JS syntax validation.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const WEB_DIR = path.join(ROOT, 'web');
const OUT_FILE = process.argv[2] || path.join(ROOT, 'dist', 'hk-drivesim-web.html');

const MODULE_ORDER = [
  'js/core/hkCoords.js',
  'js/core/routeGeometry.js',
  'js/data/hkFallbackData.js',
  'js/services/transportBridge.js',
  'js/services/hkDataService.js',
  'js/services/routeService.js',
  'js/services/youtubeAndAiService.js',
  'js/components/MapRenderer.js',
  'js/components/StreetViewPanel.js',
  'js/components/ParkingPanel.js',
  'js/app.js'
];

function resolveModId(fromRel, importPath) {
  const joined = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), importPath));
  return joined;
}

function transformEsModule(code, modId) {
  const exportsList = [];

  // Transform `import { a, b as c } from './rel.js';`
  let out = code.replace(
    /^\s*import\s*\{([\s\S]*?)\}\s*from\s*['"]([^'"]+)['"];?\s*$/gm,
    (_m, specifiers, rel) => {
      const targetId = resolveModId(modId, rel);
      const destructured = specifiers
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.replace(/\s+as\s+/, ': '))
        .join(', ');
      return `const { ${destructured} } = __req(${JSON.stringify(targetId)});`;
    }
  );

  // Transform `export async function foo`, `export function foo`, `export class Foo`, `export const FOO`
  out = out.replace(
    /^\s*export\s+(async\s+)?(function|class|const|let|var)\s+([A-Za-z0-9_$]+)/gm,
    (_m, asyncKw = '', declKw, name) => {
      exportsList.push(name);
      return `${asyncKw}${declKw} ${name}`;
    }
  );

  const exportFooter = exportsList.map((n) => `__exp.${n} = ${n};`).join('\n');
  return `  ${JSON.stringify(modId)}: function(__req, __exp) {\n${out}\n${exportFooter}\n  }`;
}

async function build() {
  const html = await fs.readFile(path.join(WEB_DIR, 'index.html'), 'utf-8');
  const tokensCss = await fs.readFile(path.join(WEB_DIR, 'styles', 'tokens.css'), 'utf-8');
  const appCss = await fs.readFile(path.join(WEB_DIR, 'styles', 'app.css'), 'utf-8');

  const factories = [];
  for (const rel of MODULE_ORDER) {
    const src = await fs.readFile(path.join(WEB_DIR, rel), 'utf-8');
    factories.push(transformEsModule(src, rel));
  }

  const bundledJs = `(function() {
'use strict';
const __factories = {
${factories.join(',\n')}
};
const __cache = {};
function __req(id) {
  if (__cache[id]) return __cache[id];
  const exp = {};
  __cache[id] = exp;
  if (!__factories[id]) throw new Error('Unknown module: ' + id);
  __factories[id](__req, exp);
  return exp;
}
__req("js/app.js");
})();`;

  // Compile-check bundled JS syntax via Node's vm.Script
  new vm.Script(bundledJs, { filename: 'hk-drivesim-bundle.js' });

  const standalone = html
    .replace('<link rel="stylesheet" href="./styles/tokens.css" />', `<style>\n${tokensCss}\n</style>`)
    .replace('<link rel="stylesheet" href="./styles/app.css" />', `<style>\n${appCss}\n</style>`)
    .replace('<script type="module" src="./js/app.js"></script>', `<script>\n${bundledJs}\n</script>`);

  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  await fs.writeFile(OUT_FILE, standalone, 'utf-8');
  console.log(`Built & syntax-verified standalone HTML bundle: ${OUT_FILE} (${Math.round(standalone.length / 1024)} KB)`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
