import type { CharacterId } from './catalog';
import { manifestSchema } from './types';
import raw from './sheets.json';

const checked = manifestSchema.safeParse(raw);
export const pixelManifest = checked.success ? checked.data : null;

export function characterSheet(id: CharacterId) {
  return pixelManifest?.characters.find((entry) => entry.id === id);
}
