# Pixel art assets

Resonate ships eight original chibis and an original prop atlas generated for this project. The cast includes Mira, Sol, Rin, June, Navi, Noa, Zai, and Emi. Pixelify Sans is the external font asset. Its license is distributed with the font, and its source is recorded in the [credits manifest](../apps/web/public/pixel/CREDITS.json). [Pixelify Sans upstream license](https://github.com/google/fonts/blob/main/ofl/pixelifysans/OFL.txt)

## Regenerate the originals

Run the commands from the repository root.

```sh
pnpm install
pnpm pixel:generate
pnpm pixel:check
```

The [Node generator](../tools/sprites/generate-placeholder-sprites.ts) uses Sharp and the [24-color palette](../apps/web/src/pixel/palette.ts). It writes transparent PNGs, the validated character manifest data, CSS sheet rules, and credits. Run generation before importing replacement art. Regeneration restores the generated originals in the active manifest. Check for unrelated imported changes before regenerating.

Character frames use a 32 × 32 grid and 12 animation rows. Props have their own small cell size and share a single sheet. Keep the outline sharp, preserve transparent edges, and preview the artwork at 2×, 3×, and 4× in the local gallery.

## Import a replacement

1. Draw an original sprite or get permission for the intended use. Record the creator, source, and exact license. For externally licensed work, have the project owner verify commercial use and redistribution before importing.
2. In Aseprite, export a transparent PNG sheet and JSON array or hash. Use untrimmed, unrotated 32 × 32 frames and forward timeline tags. Keep animations in the order below. Use frame durations to set the average animation rate.
3. Create a local credit file with the actual author, source URL, and license, then import it into one of the existing character slots.

```json
{
  "author": "Creator or studio name",
  "source": "https://example.com/source-for-this-work",
  "license": "Exact license name or written permission reference"
}
```

```sh
pnpm pixel:import mira export.png export.json credit.json
pnpm pixel:check
pnpm pixel:test
```

| Animation tag | Frames |
| ------------- | -----: |
| idle          |      4 |
| walk          |      6 |
| dance         |      8 |
| headbang      |      6 |
| cheer         |      6 |
| sad           |      4 |
| wave          |      4 |
| think         |      4 |
| sing          |      6 |
| sleep         |      4 |
| surprised     |      3 |
| heart-eyes    |      4 |

The importer validates the frame metadata, packs a new sheet with a hash in its filename, and updates the active manifest and credits. It keeps the old PNG and credit available for rollback. Check the gallery before committing replacements. Include the PNG, the manifest and CSS rule changes, the credit entry, and any license text the license requires. The asset check verifies credit coverage and hashes and counts old retained images toward the budget.

Gallery references are for style research. Use the creator's approved distribution channel for any replacement and keep runtime artwork in the repo.
