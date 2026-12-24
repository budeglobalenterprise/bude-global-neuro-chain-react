// Stages MediaPipe Tasks-Vision assets into public/ so hand tracking runs from
// our own origin (no third-party CDN at runtime). Runs on predev/prebuild.
// Output is gitignored; the wasm stays in sync with the pinned package version,
// and the model is downloaded once and cached.
import { cp, mkdir, access, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const wasmSrc = resolve(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const wasmDest = resolve(root, 'public/mediapipe/tasks-vision/wasm');
const modelDest = resolve(root, 'public/mediapipe/gesture_recognizer.task');
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';

await mkdir(wasmDest, { recursive: true });
await cp(wasmSrc, wasmDest, { recursive: true });
console.log('[mediapipe] copied tasks-vision wasm -> public/mediapipe/tasks-vision/wasm');

const exists = await access(modelDest).then(() => true).catch(() => false);
if (exists) {
  console.log('[mediapipe] model already present, skipping download');
} else {
  console.log('[mediapipe] downloading gesture_recognizer.task ...');
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`model download failed: ${res.status} ${res.statusText}`);
  await writeFile(modelDest, Buffer.from(await res.arrayBuffer()));
  console.log('[mediapipe] model saved -> public/mediapipe/gesture_recognizer.task');
}
