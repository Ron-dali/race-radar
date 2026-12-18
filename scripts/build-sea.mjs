// 用 esbuild 把 src 打成一个 CJS bundle（给 SEA 用）
// 用法：node scripts/build-sea.mjs
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'build');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// 1) bundle src → build/bundle-cli.cjs
await build({
  entryPoints: [path.join(root, 'src', 'cli.mjs')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  outfile: path.join(out, 'bundle-cli.cjs'),
  logLevel: 'info',
  define: { 'import.meta.url': '__importMetaUrl' },
  banner: { js: 'const __importMetaUrl = require("node:url").pathToFileURL(__filename).href;' }
});

// 2) sea-config.json 里的 assets：web/* （SEA 的 assets 字段是 名字→文件路径）
const assets = {};
for (const f of fs.readdirSync(path.join(root, 'web'))) {
  assets['web/' + f] = path.join(root, 'web', f).replace(/\\/g, '\\\\');
}
const seaCfg = {
  main: path.join(out, 'bundle-cli.cjs').replace(/\\/g, '\\\\'),
  output: path.join(out, 'sea-prep.blob').replace(/\\/g, '\\\\'),
  disableExperimentalSEAWarning: true,
  useSnapshot: false,
  useCodeCache: false,
  assets
};
fs.writeFileSync(path.join(out, 'sea-config.json'), JSON.stringify(seaCfg, null, 2), 'utf8');
console.log('bundle done. assets:', Object.keys(assets).join(', '));
