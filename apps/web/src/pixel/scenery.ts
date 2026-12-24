import { palette } from './palette';
import { seededRandom } from './motion';

export const width = 224;
export const height = 80;
export type Scene = 'skyline' | 'room' | 'concert' | 'waiting' | 'shop' | 'rain' | 'sakura';
type Brush = (x: number, y: number, w: number, h: number, color: string) => void;

export function scenery(box: Brush, scene: Scene, time: number) {
  const random = seededRandom(7253);
  const outdoor = ['skyline', 'waiting', 'sakura'].includes(scene);
  box(0, 0, width, height, outdoor ? '#2e2449' : '#47345f');
  if (outdoor) {
    for (let i = 0; i < 35; i++) {
      box(
        Math.floor(random() * width),
        3 + Math.floor(random() * 37),
        i % 7 === 0 ? 2 : 1,
        1,
        i % 5 ? '#8872a6' : '#ffdb9b',
      );
    }
    const moon = 151 + (Math.floor(time * 1.5) % 26);
    box(moon + 3, 9, 13, 4, '#ffda97');
    box(moon, 13, 20, 10, '#ffda97');
    box(moon + 4, 23, 12, 4, '#ffda97');
    box(moon + 11, 10, 10, 10, '#2e2449');
    box(moon + 13, 19, 7, 3, '#2e2449');
    for (const [layer, color] of [
      [0, '#3d335b'],
      [1, '#524069'],
    ] as const) {
      const drift = Math.floor(time * (layer + 1)) % 24;
      for (let i = -1; i < 11; i++) {
        const x = i * 24 - drift;
        const top = 29 + Math.floor(random() * 19) + layer * 7;
        box(x, top, 20, 56 - top, color);
        for (let row = top + 4; row < 53; row += 6) {
          for (let col = 3; col < 17; col += 5) {
            if (random() > 0.56) box(x + col, row, 2, 3, layer ? '#de957f' : '#786590');
          }
        }
      }
    }
    box(0, 57, width, 2, '#85709b');
    if (scene === 'skyline') {
      const train = ((Math.floor(time * 9) + 62) % 300) - 72;
      box(train, 52, 60, 5, '#725786');
      for (let i = 0; i < 7; i++) box(train + 3 + i * 8, 53, 4, 2, '#edab83');
    }
  } else if (scene === 'concert') {
    box(0, 1, width, 7, '#2c2046');
    for (let x = 16; x < width; x += 36) {
      box(x, 8, 8, 4, '#e7a792');
      box(x - 4, 14, 16, 21, '#533d71');
      box(x - 10, 35, 28, 20, '#5b427b');
    }
    for (let x = 2; x < width; x += 8) {
      box(x, 45 + Math.floor(random() * 9), 5, 12, x % 3 ? '#34294d' : '#826091');
    }
  } else {
    for (let x = 0; x < width; x += 24) box(x, 0, 1, 59, '#55416d');
    const windowX = scene === 'rain' ? 91 : 146;
    box(windowX, 8, 57, 40, '#302745');
    box(windowX + 2, 10, 53, 35, '#6b648a');
    box(windowX + 27, 10, 2, 35, '#302745');
    box(windowX + 2, 26, 53, 2, '#302745');
    if (scene === 'rain') {
      for (let i = 0; i < 19; i++)
        box(
          windowX + 4 + ((i * 13) % 48),
          11 + ((i * 5 + Math.floor(time * 28)) % 30),
          1,
          3,
          '#b0c9ec',
        );
    }
    for (const top of [15, 34, 51]) {
      box(12, top, 58, 2, '#a58694');
      for (let i = 0; i < 12; i++) {
        const colors = [palette.terracotta, palette.lavender, palette.teal, palette.gold];
        box(14 + i * 4, top - 7, 3, 7, colors[i % colors.length] ?? palette.plum);
      }
    }
    if (scene === 'shop') {
      box(90, 49, 40, 15, '#9b6374');
      box(93, 51, 34, 2, '#e3a288');
    }
  }
  box(0, 59, width, 21, '#584269');
  box(0, 60, width, 2, '#95778f');
  for (let x = 0; x < width; x += 21) box(x, 74, 14, 1, '#705578');
  if (scene === 'skyline' || scene === 'waiting') {
    for (let x = 17; x <= 150; x += 13)
      box(x, 35 + Math.round(3 * Math.sin(x / 25)), 2, 2, '#ffc591');
  }
}
