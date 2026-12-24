import { createHash } from 'node:crypto';
import console from 'node:console';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

const web = resolve(import.meta.dirname, '../../apps/web');
const root = join(web, 'public', 'pixel');
const sources = join(web, 'src', 'pixel');
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

export function checkCredits(files, credits) {
  if (!Array.isArray(credits)) throw new Error('CREDITS.json must contain an array.');
  const indexed = new Map();
  for (const credit of credits) {
    if (
      !credit ||
      !['file', 'author', 'source', 'license'].every(
        (key) => typeof credit[key] === 'string' && credit[key].trim().length > 0,
      )
    )
      throw new Error('Every pixel credit needs a file, author, source, and license.');
    if (indexed.has(credit.file)) throw new Error(`Duplicate credit for ${credit.file}`);
    if (credit.license !== 'Original project artwork' && !credit.source.startsWith('https://')) {
      throw new Error(`External artwork needs an HTTPS source for ${credit.file}`);
    }
    indexed.set(credit.file, credit);
  }
  for (const file of files)
    if (!indexed.has(file)) throw new Error(`Missing pixel artwork credit for ${file}`);
  for (const file of indexed.keys())
    if (!files.includes(file)) throw new Error(`Credit points to a missing file ${file}`);
}

async function verify() {
  const files = [];
  for (const folder of ['characters', 'props']) {
    for (const entry of await readdir(join(root, folder), { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.png')) files.push(`${folder}/${entry.name}`);
    }
  }
  const font = 'fonts/pixelify-sans-latin-400.woff2';
  checkCredits([...files, font], await readJson(join(root, 'CREDITS.json')));
  const manifest = await readJson(join(sources, 'sheets.json'));
  const css = await readFile(join(sources, 'sheets.css'));
  if (manifest.characters.length !== 8)
    throw new Error('The shipped cast must contain eight characters.');
  for (const url of [...manifest.characters.map(({ image }) => image), manifest.propImage]) {
    if (!files.includes(url.replace(/^\/pixel\//, '')) || !css.includes(url))
      throw new Error(`Unresolved atlas ${url}`);
  }
  let bytes = gzipSync(await readFile(join(sources, font))).length;
  bytes += gzipSync(css).length;
  for (const file of files) {
    const contents = await readFile(join(root, file));
    const hash = createHash('sha256').update(contents).digest('hex').slice(0, 12);
    if (!file.endsWith(`-${hash}.png`)) throw new Error(`Stale atlas fingerprint ${file}`);
    bytes += gzipSync(contents).length;
  }
  if (bytes >= 250_000) throw new Error(`Pixel assets exceed 250 KB gzipped: ${bytes}`);
  console.log(
    `Verified pixel credits and fingerprints. Entire art/font pack: ${bytes} bytes gzipped.`,
  );
  if (process.argv.includes('--bundle')) {
    const chunks = join(web, '.next', 'static', 'chunks');
    const paths = await readdir(chunks, { recursive: true });
    let total = 0;
    for (const entry of paths) {
      if (!entry.endsWith('.js')) continue;
      const body = await readFile(join(chunks, entry));
      if (
        body.includes('resonate.pixel.mode') ||
        body.includes('data-pixel-slot') ||
        body.includes('Pixel art could not load.')
      )
        total += gzipSync(body).length;
    }
    if (!total || total > 170_000)
      throw new Error(`Unexpected pixel-bearing bundle size: ${total} bytes gzipped`);
    console.log(`Pixel-bearing production chunks: ${total} bytes gzipped (170 KB ceiling).`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await verify();
