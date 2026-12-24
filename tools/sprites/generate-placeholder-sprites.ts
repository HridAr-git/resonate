import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import {
  animations,
  cast,
  props,
  type Animation,
  type CharacterId,
  type PropId,
} from '../../apps/web/src/pixel/catalog.ts';
import { palette, type Color } from '../../apps/web/src/pixel/palette.ts';

const web = resolve(import.meta.dirname, '../../apps/web');
const root = resolve(web, 'public/pixel');
const pixel = resolve(web, 'src/pixel');
const size = 32;
const columns = 8;
const credits: { file: string; author: string; source: string; license: string }[] = [
  {
    file: 'fonts/pixelify-sans-latin-400.woff2',
    author: 'The Pixelify Sans Project Authors',
    source: 'https://github.com/google/fonts/tree/main/ofl/pixelifysans',
    license: 'SIL Open Font License 1.1',
  },
];

class Surface {
  readonly bytes: Buffer;
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.bytes = Buffer.alloc(width * height * 4);
  }

  painter(originX: number, originY: number, span: number) {
    return (x: number, y: number, width: number, height: number, color: Color) => {
      const rgba = Number.parseInt(palette[color].slice(1), 16) * 256 + 255;
      for (let py = Math.max(0, y); py < Math.min(span, y + height); py++) {
        for (let px = Math.max(0, x); px < Math.min(span, x + width); px++) {
          this.bytes.writeUInt32BE(rgba, ((originY + py) * this.width + originX + px) * 4);
        }
      }
    };
  }
}

type Draw = ReturnType<Surface['painter']>;
const outlined = (draw: Draw, x: number, y: number, w: number, h: number, color: Color) => {
  draw(x, y, w, h, 'ink');
  draw(x + 1, y + 1, w - 2, h - 2, color);
};
const heart = (draw: Draw, x: number, y: number, color: Color) => {
  draw(x + 1, y, 2, 1, color);
  draw(x + 4, y, 2, 1, color);
  draw(x, y + 1, 7, 2, color);
  draw(x + 1, y + 3, 5, 1, color);
  draw(x + 2, y + 4, 3, 1, color);
  draw(x + 3, y + 5, 1, 1, color);
};
const disc = (draw: Draw, x: number, y: number, color: Color, frame = 0) => {
  draw(x + 2, y, 7, 11, 'ink');
  draw(x, y + 2, 11, 7, 'ink');
  draw(x + 2, y + 2, 7, 7, 'shadow');
  draw(x + 4, y + 4, 3, 3, color);
  draw(x + 5, y + 5, 1, 1, 'cream');
  draw(x + 2 + frame * 2, y + 2, 2, 1, 'lavender');
};

function character(draw: Draw, id: CharacterId, anim: Animation, frame: number) {
  const look = cast[id];
  const hop = [0, 1, 3, 4, 3, 0][frame % 6] ?? 0;
  const groove = [0, 1, 1, 0, -1, -1, 0, 1][frame % 8] ?? 0;
  const y =
    anim === 'cheer' || anim === 'surprised'
      ? -hop
      : anim === 'sad' || anim === 'sleep'
        ? 2
        : anim === 'dance'
          ? -Math.abs(groove)
          : 0;
  const lean =
    anim === 'dance' ? groove : anim === 'headbang' ? groove * 2 : anim === 'walk' ? 1 : 0;
  const blink = (anim === 'idle' && frame === 3) || anim === 'sleep' || anim === 'sad';
  draw(8, 30, 16, 1, 'shadow');
  const body = (x: number, posY: number, w: number, h: number, color: Color) =>
    draw(x, posY + y, w, h, color);
  const head = (x: number, posY: number, w: number, h: number, color: Color) =>
    draw(x + lean, posY + y + (anim === 'headbang' ? Math.abs(groove) : 0), w, h, color);
  if (look.style === 'long' || look.style === 'twin') {
    head(5, 9, 5, 15, 'ink');
    head(22, 9, 5, 15, 'ink');
    head(6, 10, 3, 12, look.hair);
    head(23, 10, 3, 12, look.hair);
  }
  const stride = anim === 'walk' || anim === 'dance' ? Math.round(groove) : 0;
  body(10 - stride, 25, 5, 5, 'ink');
  body(17 + stride, 25, 5, 5, 'ink');
  body(11 - stride, 26, 3, 2, look.trim);
  body(18 + stride, 26, 3, 2, look.trim);
  body(9, 19, 14, 8, 'ink');
  body(10, 20, 12, 6, look.coat);
  body(10, 25, 12, 1, 'shadow');
  body(14, 20, 4, 2, look.trim);
  if (look.accessory === 'jacket') {
    body(13, 21, 1, 5, look.trim);
    body(18, 21, 1, 5, look.trim);
  }
  if (look.accessory === 'uniform') {
    body(14, 22, 4, 1, 'white');
    body(15, 23, 2, 2, 'coral');
  }
  const lift =
    anim === 'cheer'
      ? 7 - (frame % 2)
      : anim === 'wave'
        ? 5 + (frame % 2)
        : anim === 'dance'
          ? 3 + groove
          : 0;
  body(6, 20 - (anim === 'cheer' ? lift : 0), 4, 6, 'ink');
  body(7, 21 - (anim === 'cheer' ? lift : 0), 2, 4, look.skin);
  body(22, 20 - lift, 4, 6, 'ink');
  body(23, 21 - lift, 2, 4, look.skin);
  head(9, 3, 14, 1, 'ink');
  head(7, 4, 18, 2, 'ink');
  head(6, 6, 20, 10, 'ink');
  head(8, 16, 16, 3, 'ink');
  head(11, 19, 10, 1, 'ink');
  head(8, 5, 16, 10, look.hair);
  head(7, 7, 18, 7, look.hair);
  head(10, 9, 12, 9, look.skin);
  head(9, 12, 14, 4, look.skin);
  head(12, 18, 8, 1, look.skin);
  head(10, 16, 2, 1, 'blush');
  head(20, 16, 2, 1, 'blush');
  head(9, 8, 6, 3, look.hair);
  head(16, 7, 7, 3, look.hair);
  head(11, 6, 7, 1, look.trim);
  head(8, 7, 2, 1, look.trim);
  if (look.style === 'buns' || look.style === 'twin') {
    head(5, 3, 5, 5, 'ink');
    head(22, 3, 5, 5, 'ink');
    head(6, 4, 3, 3, look.hair);
    head(23, 4, 3, 3, look.hair);
  } else if (look.style === 'cap') {
    head(10, 3, 13, 4, 'ink');
    head(11, 4, 11, 2, 'amber');
    head(12, 7, 15, 2, look.trim);
    head(15, 4, 3, 2, 'cream');
  } else if (look.style === 'shag' || look.style === 'sweep') {
    head(13, 8, 7, 2, look.hair);
    head(16, 10, 4, 3, look.hair);
    if (look.style === 'shag') head(8, 13, 2, 5, look.hair);
    else head(8, 7, 4, 2, 'lavender');
  } else if (look.style === 'curl') {
    head(9, 3, 4, 4, 'ink');
    head(14, 2, 6, 5, 'ink');
    head(20, 3, 4, 4, 'ink');
    head(10, 4, 13, 3, look.hair);
    head(15, 3, 4, 1, look.trim);
  } else if (look.style === 'bob') {
    head(8, 15, 3, 4, look.hair);
    head(22, 13, 3, 6, look.hair);
  }
  if (look.accessory === 'headphones') {
    head(6, 12, 4, 5, 'ink');
    head(22, 12, 4, 5, 'ink');
    head(7, 13, 2, 3, 'mint');
    head(23, 13, 2, 3, 'mint');
  }
  if (look.accessory === 'visor') {
    head(9, 11, 14, 5, 'shadow');
    head(10, 12, 12, 3, 'teal');
    head(11, 12, 3, 1, 'mint');
    head(18, 12, 3, 1, 'sky');
  } else {
    for (const x of anim === 'walk' ? [15, 20] : [12, 19]) {
      head(x, 13, 2, blink ? 1 : 3, 'ink');
      if (!blink) head(x, 13, 1, 1, 'white');
      if (anim === 'heart-eyes') head(x, 13, 2, 2, 'terracotta');
    }
  }
  head(
    15,
    16,
    anim === 'surprised' ? 2 : 3,
    anim === 'sing' || anim === 'surprised' ? 2 : 1,
    'hair',
  );
  if (anim === 'sad') head(20, 15 + (frame % 3), 1, 2, 'sky');
  if (anim === 'sleep') {
    draw(24 + (frame % 2), 3 - (frame % 3), 4, 1, 'lavender');
    draw(26, 4, 1, 2, 'lavender');
  }
  if (anim === 'think')
    for (let dot = 0; dot <= frame % 3; dot++) draw(24 + dot * 2, 2, 1, 1, 'cream');
  if (anim === 'sing' || (look.accessory === 'mic' && anim === 'dance')) {
    body(25, 19, 1, 6, 'ink');
    body(24, 18, 3, 2, 'lavender');
  }
  if (look.accessory === 'guitar' && ['idle', 'dance', 'headbang'].includes(anim)) {
    outlined(body, 17, 22, 8, 6, 'amber');
    body(23, 22, 7, 2, 'gold');
    body(19, 24, 2, 1, 'ink');
  }
  if (look.accessory === 'boombox' && anim === 'idle') {
    outlined(body, 21, 22, 10, 6, 'blue');
    body(23, 24, 2, 2, 'ink');
    body(27, 24, 2, 2, 'ink');
  }
  if (look.accessory === 'vinyl' && anim === 'idle') {
    outlined(body, 21, 21, 9, 8, 'gold');
    body(23, 22, 5, 3, 'shadow');
    body(24, 23, 3, 1, 'coral');
  }
}

function prop(draw: Draw, id: PropId, frame: number) {
  const r = (x: number, y: number, w: number, h: number, color: Color) =>
    outlined(draw, x, y, w, h, color);
  switch (id) {
    case 'vinyl':
    case 'sound-tab':
      disc(draw, 2, 2, 'coral', frame);
      break;
    case 'cassette':
      r(1, 3, 14, 10, 'lavender');
      draw(3, 5, 10, 4, 'cream');
      draw(4, 6, 2, 2, 'plum');
      draw(10, 6, 2, 2, 'plum');
      draw(4, 6 + (frame % 2), 1, 1, 'white');
      draw(11, 7 - (frame % 2), 1, 1, 'white');
      draw(5, 10, 6, 2, 'terracotta');
      break;
    case 'equalizer':
      for (let i = 0; i < 5; i++) {
        const h = 3 + ((i * 3 + frame * 2) % 8);
        draw(i * 3 + 1, 13 - h, 2, h, i % 2 ? 'pink' : 'violet');
      }
      break;
    case 'boombox':
    case 'radio':
      r(1, 5, 14, 9, id === 'radio' ? 'terracotta' : 'blue');
      draw(4, 3, 8, 1, 'ink');
      draw(4, 4, 1, 1, 'ink');
      draw(11, 4, 1, 1, 'ink');
      draw(3, 8, 3, 4, 'ink');
      draw(10, 8, 3, 4, 'ink');
      draw(4, 9, 1 + (frame % 2), 2, 'sky');
      draw(11, 9, 1 + (frame % 2), 2, 'sky');
      draw(7, 7, 2, 3, 'butter');
      break;
    case 'headphones':
      draw(4, 2, 8, 2, 'ink');
      draw(2, 4, 2, 7, 'ink');
      draw(12, 4, 2, 7, 'ink');
      r(1, 8, 5, 6, 'plum');
      r(10, 8, 5, 6, 'plum');
      break;
    case 'guitar':
    case 'violin':
    case 'keytar':
    case 'lightstick':
      r(
        2,
        8,
        id === 'keytar' ? 9 : 6,
        6,
        id === 'guitar' ? 'coral' : id === 'lightstick' ? 'mint' : 'amber',
      );
      draw(8, 6, 6, 2, 'ink');
      draw(11, 4, 3, 2, 'gold');
      draw(3, 10, 6, 1, 'cream');
      draw(4, 9, 1, 3, 'shadow');
      break;
    case 'mic':
      r(7, 2, 5, 6, 'violet');
      draw(8, 3, 2, 1, 'cream');
      draw(8, 7, 1, 7, 'ink');
      draw(5, 13, 7, 1, 'ink');
      break;
    case 'note':
      draw(6, 3, 2, 9, 'plum');
      draw(7, 3, 5, 2, 'violet');
      draw(3, 10, 5, 3, 'plum');
      draw(4, 9, 2, 1, 'coral');
      break;
    case 'jukebox':
    case 'crt':
      r(2, id === 'crt' ? 4 : 2, 12, id === 'crt' ? 9 : 13, id === 'crt' ? 'blue' : 'terracotta');
      r(4, 5, 8, 5, 'teal');
      for (let i = 0; i < 3; i++)
        draw(5 + i * 2, 8 - ((i + frame) % 3), 1, 1 + ((i + frame) % 3), 'mint');
      draw(6, 11, 4, 1, 'butter');
      break;
    case 'heart':
    case 'broken-heart':
      heart(draw, 4, 5, 'terracotta');
      heart(draw, 4, 4, 'coral');
      if (id === 'broken-heart') {
        draw(7, 4, 1, 2, 'cream');
        draw(8, 6, 1, 2, 'cream');
        draw(7, 8, 1, 2, 'cream');
      }
      break;
    case 'letter':
      r(1, 4, 14, 9, 'cream');
      for (let i = 0; i < 5; i++) {
        draw(3 + i, 6 + (i % 3), 1, 1, 'terracotta');
        draw(12 - i, 6 + (i % 3), 1, 1, 'terracotta');
      }
      if (frame > 1) heart(draw, 4, 1, 'coral');
      break;
    case 'boba':
      r(1, 6, 6, 8, 'sand');
      r(9, 6, 6, 8, 'pink');
      draw(5, 3, 6, 1, 'plum');
      draw(5, 3, 1, 4, 'plum');
      draw(10, 3, 1, 4, 'plum');
      draw(3, 11, 2, 1, 'cocoa');
      draw(11, 11, 2, 1, 'cocoa');
      break;
    case 'star':
    case 'firework':
    case 'badge':
      draw(7, 2, 2, 12, 'amber');
      draw(2, 7, 12, 2, 'amber');
      draw(5, 5, 6, 6, 'butter');
      draw(7, 7, 2, 2, 'cream');
      if (id === 'firework') {
        draw(2 + frame, 2, 2, 2, 'pink');
        draw(12 - frame, 12, 2, 2, 'sky');
      }
      break;
    case 'cat':
      r(1, 8, 14, 5, 'gold');
      r(3, 5, 8, 6, 'amber');
      draw(3, 4, 2, 2, 'ink');
      draw(9, 4, 2, 2, 'ink');
      draw(5, 8, 1, 1, 'ink');
      draw(8, 8, 1, 1, 'ink');
      draw(12, 8 - (frame % 2), 2, 1, 'cream');
      break;
    case 'bird':
    case 'ghost':
      r(3, 5, 10, 8, id === 'bird' ? 'sky' : 'lilac');
      draw(5, 7, 1, 2, 'ink');
      draw(9, 7, 1, 2, 'ink');
      if (id === 'bird') {
        draw(13, 7, 2, 2, 'amber');
        draw(3, 8 - (frame % 2), 3, 2, 'blue');
      } else {
        draw(4, 12, 2, 2, 'lavender');
        draw(9, 12, 2, 2, 'lavender');
      }
      break;
    case 'phone':
      r(4, 1, 8, 14, 'shadow');
      draw(6, 3, 4, 8, 'sky');
      draw(7, 12, 2, 1, 'cream');
      break;
    case 'clock':
      r(2, 2, 12, 12, 'cream');
      draw(7, 5, 1, 4, 'plum');
      draw(7, 8, 4 - (frame % 2), 1, 'terracotta');
      break;
    case 'name-tag':
    case 'map':
      r(1, 4, 14, 9, id === 'map' ? 'mint' : 'lavender');
      draw(4, 6, 7, 1, 'plum');
      draw(4, 9, 5, 1, 'terracotta');
      draw(9, 7, 1, 3, 'gold');
      break;
    case 'cake':
      r(2, 7, 12, 7, 'pink');
      draw(3, 8, 10, 2, 'cream');
      draw(7, 4, 1, 3, 'terracotta');
      draw(7, 2, 1, 2, 'butter');
      break;
    case 'camera':
      r(1, 5, 14, 9, 'blue');
      draw(4, 3, 5, 2, 'ink');
      r(6, 7, 5, 5, 'sky');
      draw(3, 7, 2, 1, 'cream');
      break;
    case 'unplugged':
      draw(1, 11, 8, 1, 'plum');
      draw(7, 8, 2, 3, 'plum');
      r(8, 5, 5, 5, 'blue');
      draw(13, 5, 2, 1, 'amber');
      draw(13, 8, 2, 1, 'amber');
      break;
    case 'petal':
    case 'snow':
      draw(6, 6, 4, 3, id === 'snow' ? 'cream' : 'pink');
      draw(5, 5, 3, 1, id === 'snow' ? 'sky' : 'blush');
      break;
    case 'hat':
      draw(6, 3, 4, 2, 'terracotta');
      draw(4, 5, 8, 4, 'terracotta');
      draw(3, 9, 10, 2, 'cream');
      draw(9, 2, 2, 2, 'cream');
      break;
    case 'home-tab':
      draw(6, 2, 4, 2, 'plum');
      draw(4, 4, 8, 2, 'plum');
      r(2, 6, 12, 8, 'lavender');
      draw(7, 9, 3, 4, 'ink');
      break;
    case 'chat-tab':
      r(2, 3, 12, 9, 'lavender');
      draw(4, 12, 2, 2, 'ink');
      for (const x of [4, 7, 10]) draw(x, 7, 1, 1, 'plum');
      break;
    case 'profile-tab':
      r(5, 2, 6, 6, 'sand');
      r(3, 9, 10, 5, 'lavender');
      break;
    case 'high-five':
      r(1 + frame, 5, 5, 7, 'sand');
      r(10 - frame, 5, 5, 7, 'bronze');
      draw(7, 3, 2, 2, 'butter');
      break;
    case 'dhol':
      r(2, 5, 12, 7, 'amber');
      draw(3, 6, 2, 5, 'cream');
      draw(11, 6, 2, 5, 'cream');
      draw(7, 6, 1, 5, 'terracotta');
      break;
  }
}

async function save(surface: Surface, kind: string, name: string) {
  const encoded = await sharp(surface.bytes, {
    raw: { width: surface.width, height: surface.height, channels: 4 },
  })
    .png()
    .toBuffer();
  const hash = createHash('sha256').update(encoded).digest('hex').slice(0, 12);
  const file = `${kind}/${name}-${hash}.png`;
  await writeFile(resolve(root, file), encoded);
  credits.push({
    file,
    author: 'Resonate',
    source: 'tools/sprites/generate-placeholder-sprites.ts',
    license: 'Original project artwork',
  });
  return `/pixel/${file}`;
}

await Promise.all(
  ['characters', 'props'].map((kind) => mkdir(resolve(root, kind), { recursive: true })),
);
const rows = Object.entries(animations).map(([name, [frames, fps, loop]], row) => ({
  name,
  row,
  frames,
  fps,
  loop,
}));
const characters = [];
const css = ['/* Generated by pnpm pixel:generate. */'];
for (const id of Object.keys(cast) as CharacterId[]) {
  const sheet = new Surface(columns * size, rows.length * size);
  for (const { name, row, frames } of rows) {
    for (let frame = 0; frame < frames; frame++)
      character(sheet.painter(frame * size, row * size, size), id, name as Animation, frame);
  }
  const image = await save(sheet, 'characters', id);
  characters.push({
    id,
    name: cast[id].name,
    image,
    frameSize: size,
    columns,
    paletteTags: [cast[id].trim, cast[id].coat],
    anchor: [16, 30],
    hitbox: [6, 3, 20, 26],
    animations: rows,
  });
  css.push(`.px-c-${id}{background-image:url('${image}')}`);
}
for (const { name, row, frames, fps } of rows) {
  css.push(`.px-a-${name}{--px-row:${row};--px-frames:${frames};--px-duration:${frames / fps}s}`);
}
const atlas = new Surface(64, props.length * 16);
for (const [row, id] of props.entries()) {
  for (let frame = 0; frame < 4; frame++) prop(atlas.painter(frame * 16, row * 16, 16), id, frame);
  css.push(`.px-p-${id}{--px-prop-row:${row}}`);
}
const propImage = await save(atlas, 'props', 'objects');
css.push(`.px-prop{background-image:url('${propImage}');--px-prop-count:${props.length}}`);
await writeFile(resolve(pixel, 'sheets.css'), css.join('\n') + '\n');
await writeFile(
  resolve(pixel, 'sheets.json'),
  JSON.stringify({ characters, propImage }, null, 2) + '\n',
);
const creditsPath = resolve(root, 'CREDITS.json');
const previousCredits = await readFile(creditsPath, 'utf8')
  .then((contents) => JSON.parse(contents) as typeof credits)
  .catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
const generated = new Set(credits.map(({ file }) => file));
await writeFile(
  creditsPath,
  JSON.stringify(
    [...credits, ...previousCredits.filter(({ file }) => !generated.has(file))],
    null,
    2,
  ) + '\n',
);
