import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'node_modules', 'stockfish', 'src');
const outDir = path.join(root, 'public', 'engine');

if (!fs.existsSync(srcDir)) {
  console.error('[copy-stockfish] node_modules/stockfish/src not found. Run npm install first.');
  process.exit(1);
}

const files = fs.readdirSync(srcDir);
const jsFile = files.find((f) => /^stockfish-.*lite-single.*\.js$/.test(f));
const wasmFile = files.find((f) => /^stockfish-.*lite-single.*\.wasm$/.test(f));

if (!jsFile || !wasmFile) {
  console.error('[copy-stockfish] Could not find lite-single Stockfish files in:', files);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
fs.copyFileSync(path.join(srcDir, jsFile), path.join(outDir, 'stockfish.js'));
fs.copyFileSync(path.join(srcDir, wasmFile), path.join(outDir, 'stockfish.wasm'));

console.log(`[copy-stockfish] Copied ${jsFile} -> public/engine/stockfish.js`);
console.log(`[copy-stockfish] Copied ${wasmFile} -> public/engine/stockfish.wasm`);
