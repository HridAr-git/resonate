# Resonate's pixel world

Start the app with the [README setup guide](../README.md). Open [the pixel gallery](http://localhost:3000/dev/pixel-gallery) in development to see the entire cast, switch scale, and pause the animation. Open [Today](http://localhost:3000/today) to try a fictional compatibility card or [Chat](http://localhost:3000/chat) to try a fictional conversation. Use **Profile → Settings → Pixel animations** to select Full, Reduced, or Off.

## Screen placements

| Screen                           | Pixel artwork and behavior                                                                                                                                                               |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing                          | Rooftop skyline, moon, string lights, guitar player, boombox dancer, and a character with a heart. The brand mark plays an equalizer intro.                                              |
| Phone entry                      | A waving guide holds a phone. The speech bubble uses the same fixed text for every visitor.                                                                                              |
| OTP                              | A clock and waiting guide respond to typing, verification, errors, and lockout. The input and its feedback remain normal page text.                                                      |
| Profile setup                    | Name, age, photos, prompts, and location use a name tag, cake, camera, mic, and map with five distinct guides. Music notes show progress.                                                |
| Face verification                | A visor-wearing guide and decorative corner markers accompany the camera check. A badge and sparkles mark success.                                                                       |
| Connect music                    | Each provider card has an original character. The syncing scene sends notes toward a jukebox and taste results appear as records.                                                        |
| Today                            | Fictional compatibility card with a dancing duo, a shared-genre prop and palette, a reveal burst, a high-five sequence, and a skip farewell. The mini-player drives character reactions. |
| Waiting                          | A DJ tunes a radio beside a sleeping cat and a countdown. The sky includes shooting stars.                                                                                               |
| Chat                             | A small character sits above the conversation. The local demo reacts to sending a message and sharing a sample song. Simulated typing uses a pixel equalizer.                            |
| Your Sound                       | A concert stage and vinyl wall use available taste data. Top genre selects an accessory. The crowd is bounded even when listen counts are high.                                          |
| Profile and settings             | A room with posters, a desk, and records. The safety guide and the two account confirmation previews are contained in Settings.                                                          |
| 404, error, offline, maintenance | An unplugged cable or a rebooting jukebox with a text explanation. Offline and maintenance pages are direct route previews.                                                              |

Today and Chat use fictional client-side data. Chat messages disappear after a reload. The account sheets preview the wording and animation and close without any account action. Offline and maintenance are standalone pages and can be linked from a future service worker or maintenance setup.

## Rendering and music

CSS `steps()` animates the small PNG sheets. A lazy client canvas renders moving scenery at up to 30 fps, snaps artwork to integer pixels, and pauses offscreen or on a hidden tab. Canvas dimensions and entity counts are capped. Sustained frame delays downgrade the current tab to Reduced. The main navigation loads destination pages on click to avoid fetching onboarding code while reading the landing page. CSS handles the short guide transitions and speech reveals. Pixelify Sans is limited to labels and speech bubbles. Artwork uses the shared 24-color palette. See the [asset guide](PIXEL_ASSETS.md) for regeneration and import.

The first-party instrumental preview uses its known tempo of 92 BPM. The playback hook can sample eligible preview media with Web Audio if a future preview supplies no tempo. A 100 BPM pulse covers unavailable analysis. Playback pauses the reaction when the media stops. The hook uses the preview audio element and has no integration with embedded provider players.

## Preferences and privacy

Reduced shows static idle artwork and disables moving scenery and particles. Off removes the pixel canvases and sprite elements. The operating system's reduced-motion preference takes priority over Full. Motion and seasonal settings are stored in the browser. Signed-in preferences are scoped to the local profile setting key. The seasonal map uses the browser calendar, including December snow and spring blossom.

Canvas layers are decorative and let pointer input pass through. June's optional reaction button on Today supports keyboard and pointer activation. Real instructions and status feedback are visible without the artwork. The pixel layer uses same-origin art, local fonts, and no tracking. No CSP change is needed. The pixel cache header applies to hashed PNGs.

## Verification

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm pixel:check
pnpm exec playwright install chromium
pnpm pixel:e2e
pnpm --filter @resonate/web build
pnpm pixel:check --bundle
pnpm dlx @lhci/cli@0.15.1 autorun --config=lighthouserc.pixel.json
```

Playwright launches a separate dev server on port 3200 by default. It uses test-only HTTP fixtures for the onboarding flow, so it can exercise the forms without sending an OTP or using a real account. It captures the 12 screen placements at 390 and 1280 CSS pixels with animation paused. Captures go to `test-results/pixel`. After building the web app, set `PIXEL_PRODUCTION=1` to run the same checks against the production build on port 3201. This skips the dev-only gallery and stores results in `test-results/pixel-production`. To save or update image baselines, set `PIXEL_VISUAL_BASELINES=1` and run `pnpm pixel:e2e --update-snapshots`. Compare baselines using the same operating system and Chromium setup.

The asset check caps total compressed art and font payload at 250 KB. The production check also caps the compressed JavaScript carrying pixel components. Lighthouse CI checks Landing, Today, and Chat with mobile targets of 90 for performance and 95 for accessibility.

The local Windows production run scored 100 for accessibility on all three routes. Median performance was 59 on Landing, 67 on Today, and 92 on Chat. Landing and Today remain below the CI target. The asset check measured 46,896 compressed bytes for the art and font and 37,146 compressed bytes for the production chunks it tracks. Run reports are saved to `test-results/lighthouse`.
