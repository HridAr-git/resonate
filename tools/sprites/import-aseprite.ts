import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { characterName, manifestSchema, readAseprite } from '../../apps/web/src/pixel/types.ts';

const web = resolve(import.meta.dirname, '../../apps/web');
const sources = resolve(web, 'src/pixel');
const publicPixels = resolve(web, 'public/pixel');
const [rawId, pngFile, jsonFile, creditFile] = process.argv.slice(2);
if (!rawId || !pngFile || !jsonFile || !creditFile) {
  throw new Error(
    'Usage: pnpm pixel:import <character-id> <export.png> <export.json> <credit.json>',
  );
}
const id = characterName.parse(rawId);
const animationRows = readAseprite(JSON.parse(await readFile(jsonFile, 'utf8')));
const credit = JSON.parse(await readFile(creditFile, 'utf8')) as Record<string, unknown>;
if (
  typeof credit.author !== 'string' ||
  !credit.author.trim() ||
  typeof credit.source !== 'string' ||
  !credit.source.startsWith('https://') ||
  typeof credit.license !== 'string' ||
  !credit.license.trim()
) {
  throw new Error('Provide an author, HTTPS source, and verified license before importing.');
}
const manifestPath = resolve(sources, 'sheets.json');
const stylesPath = resolve(sources, 'sheets.css');
const creditsPath = resolve(publicPixels, 'CREDITS.json');
const manifest = manifestSchema.parse(JSON.parse(await readFile(manifestPath, 'utf8')));
const previous = manifest.characters.find((character) => character.id === id);
if (!previous) throw new Error(`Unknown character slot ${id}`);
const input = await readFile(pngFile);
const overlays = await Promise.all(
  animationRows.flatMap(({ frames, row }) =>
    frames.map(async ({ frame }, index) => ({
      input: await sharp(input)
        .extract({ left: frame.x, top: frame.y, width: 32, height: 32 })
        .png()
        .toBuffer(),
      left: index * 32,
      top: row * 32,
    })),
  ),
);
const image = await sharp({
  create: {
    width: 256,
    height: animationRows.length * 32,
    channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  },
})
  .composite(overlays)
  .png()
  .toBuffer();
const hash = createHash('sha256').update(image).digest('hex').slice(0, 12);
const file = `characters/${id}-${hash}.png`;
const url = `/pixel/${file}`;
const nextManifest = manifestSchema.parse({
  ...manifest,
  characters: manifest.characters.map((entry) =>
    entry.id === id
      ? {
          ...entry,
          image: url,
          animations: animationRows.map(({ frames, ...row }) => ({
            ...row,
            frames: frames.length,
          })),
        }
      : entry,
  ),
});
const styles = (await readFile(stylesPath, 'utf8'))
  .replace(previous.image, url)
  .split('\n')
  .filter((line) => !line.startsWith(`.px-c-${id}.px-a-`))
  .join('\n');
const customSpeed = animationRows
  .map(({ name, frames, fps }) => `.px-c-${id}.px-a-${name}{--px-duration:${frames.length / fps}s}`)
  .join('\n');
const credits = JSON.parse(await readFile(creditsPath, 'utf8')) as { file: string }[];
await writeFile(resolve(publicPixels, file), image);
await writeFile(manifestPath, JSON.stringify(nextManifest, null, 2) + '\n');
await writeFile(stylesPath, styles.trimEnd() + '\n' + customSpeed + '\n');
await writeFile(
  creditsPath,
  JSON.stringify(
    [
      ...credits.filter((entry) => entry.file !== file),
      { file, author: credit.author, source: credit.source, license: credit.license },
    ],
    null,
    2,
  ) + '\n',
);
console.log(`Imported ${url}. The previous version remains on disk with its credit.`);
