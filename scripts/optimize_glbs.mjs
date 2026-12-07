/**
 * Optimize and Meshopt-compress all GLB assets in assets/ using @gltf-transform.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '../assets');

async function walkGlbs(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) files.push(...(await walkGlbs(full)));
    else if (e.isFile() && e.name.endsWith('.glb')) files.push(full);
  }
  return files;
}

async function main() {
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'meshopt.encoder': MeshoptEncoder,
      'meshopt.decoder': MeshoptDecoder,
    });

  const files = await walkGlbs(ASSETS_DIR);
  console.log(`Optimizing ${files.length} GLB files with Meshopt compression...`);
  let totalBefore = 0;
  let totalAfter = 0;

  for (const file of files) {
    const before = fs.statSync(file).size;
    totalBefore += before;
    const doc = await io.read(file);
    await doc.transform(
      dedup(),
      prune(),
      meshopt({ encoder: MeshoptEncoder, level: 'medium' })
    );
    const outBuf = await io.writeBinary(doc);
    fs.writeFileSync(file, outBuf);
    const after = outBuf.byteLength;
    totalAfter += after;
    const rel = path.relative(ASSETS_DIR, file);
    console.log(`  ${rel}: ${(before / 1024).toFixed(1)} KB -> ${(after / 1024).toFixed(1)} KB`);
  }

  console.log(
    `Total GLB footprint: ${(totalBefore / 1024 / 1024).toFixed(2)} MB -> ${(totalAfter / 1024 / 1024).toFixed(2)} MB`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
