# Resonate build assumptions

## Foundation

- The project begins with a working public preview and API liveness check. Onboarding, authentication, matching, and messaging require later phases. The preview makes no external network requests for fonts or imagery.
- `APP_NAME` defaults to Resonate. Round cadence defaults to 24 hours, with a minimum of 20 music items. The API validates these values at startup. The scheduler and music importer will consume them when implemented.
- Next.js remains on the requested 15.x line, with React 19. Its published maintenance window for security releases currently ends January 31, 2027. Plan an upgrade before that boundary. [Next.js support policy](https://nextjs.org/support-policy)
- Local development has two entry points. The direct web listener can forward API requests on the same origin. Caddy supplies a local HTTPS origin for the eventual secure-cookie and camera flows. Loopback is the default without a root environment file.
- Phase 1 has no third-party provider adapters. Confirm official capabilities, quotas, and account requirements at the start of each integration phase.

## Decisions for upcoming phases

- Server-side onboarding state controls access to each step. Demo face verification and dev SMS must have explicit production guards.
- Treat a user's first keep action as an awaiting-reciprocity substate of an active conversation. The participant retains chat access through that substate. When both keep, transition to ongoing. Preserve the first action for audit and make all mutations idempotent.
- Only expire matches with zero messages at the round boundary. A pair with messages remains active until a terminal action or both participants keep it.
- Validate round assignment and forbidden rematches using database constraints and transaction boundaries. A worker being retried must not assign a second partner or create a duplicate round.
- Specify vendor data retention and approval requirements before using real music accounts, SMS, or biometric services.

## Phone sign-in

- OTP requests use a sliding database-backed limit per phone, device, and IP. One-time codes are HMAC-protected, expire in five minutes, and are consumed atomically. Session rotation uses the same site cookie and tracks spent tokens until the session is removed.
- Production requires Twilio Verify custom codes on the service and Cloudflare Turnstile. The application verifies its own code and treats Twilio as the delivery provider. Credentials are supplied through the environment. [Twilio Verify](https://www.twilio.com/docs/verify/api/verification) · [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/get-started/)
- `TRUSTED_PROXY` must name only the actual ingress address or subnet when forwarding client IPs. It is disabled by default. SQL ownership and retention jobs are later hardening tasks.

## Profile and photos

- Location uses a small in-app city catalog. Geolocation is opt-in and coordinates stay in the browser. The server receives only the selected city ID. Distance display belongs to matching.
- The default mock stores images under the ignored `.local` directory. An optional private S3-compatible bucket receives constrained signed PUTs. Configure the bucket's CORS for the exact web origin, block public access, and expire abandoned incoming objects on the storage side.
- Photo processing accepts single-frame JPEG, PNG, and WebP, bounds pixel count, re-encodes to two JPEG sizes, and strips metadata. Production moderation uses Rekognition and fails closed on service errors. The dev mock accepts valid test photos. [AWS signed uploads](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/javascript_s3_code_examples.html) · [Sharp metadata handling](https://sharp.pixelplumbing.com/api-output/)
- Prototype terms and privacy acceptance are tracked by version. Production wording and consent flows require review before launch.

## Face verification

- The keyless check shows a local camera preview and also offers a clearly labeled simulation for devices without a camera. Only the simulated verdict is retained. The demo provider is disabled in production.
- In production, the Amplify client streams directly to Rekognition using a short-lived role restricted to the streaming action. The API requests movement-based liveness without S3 output or audit images, compares the transient reference image against up to three approved profile photos, and clears the reference buffer. The persisted verdict has a provider, status, timestamp, and confidence band. [Rekognition Face Liveness workflow](https://docs.aws.amazon.com/rekognition/latest/dg/face-liveness-programming-api.html) · [Amplify Face Liveness](https://ui.docs.amplify.aws/react/connected-components/liveness)
- The 90-point liveness and similarity cutoffs are provisional. Real testing, AWS regional and retention settings, and a staffed review and appeals process are launch dependencies. Set `SUPPORT_EMAIL` for the user-facing help link. [Rekognition Face Matching service card](https://docs.aws.amazon.com/ai/responsible-ai/rekognition-face-matching/overview.html)

## Music connections

- Spotify's standard developer policy prohibits derived listening metrics and user profiling. The OAuth adapter stays disabled unless the operator has approval for this use. Spotify renamed Development Mode to Personal and Extended Quota Access to Business in December 2026. The February Personal-tier rules introduced a Premium developer account and an allowance of five authorized users. The prototype uses supported top, saved, recently played, and playlist APIs. It requires no audio features, recommendations, related artists, or preview URLs. Spotify has no app-facing revocation endpoint for these tokens. Resonate deletes its copies on disconnect and points the user to Spotify account settings. [Developer Policy](https://developer.spotify.com/policy) · [February access rules](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security) · [December changes](https://developer.spotify.com/personal/documentation/web-api/references/changes/december-2026) · [Token lifecycle](https://developer.spotify.com/personal/documentation/web-api/concepts/access-token)
- The YouTube adapter uses the official YouTube Data API v3 with read-only Google OAuth. Music likes are selected by category locally after reading the authorized list. YouTube's standard developer terms prohibit derived data and metrics. The adapter stays disabled unless the operator has approval for this use. [YouTube Data API](https://developers.google.com/youtube/data/reference/rest/v3/videos/list) · [Developer policies](https://developers.google.com/youtube/terms/developer-policies)
- Last.fm uses the public username API for top artists, top tracks, and loved tracks. Public username import does not establish ownership of the Last.fm account. Account-authorized access can be added separately. Apple Music uses a fictional catalog stub. [Last.fm API](https://www.last.fm/api) · [Last.fm API terms](https://www.last.fm/api/tos) · [Apple MusicKit](https://developer.apple.com/musickit/)
- The initial sample profile produces 24 unique artists and tracks. Sync uses bounded pages, retains the previous successful data when some collections fail, and supports daily refreshes through BullMQ with Redis. The round-start integration point will be called by Phase 6. Hidden artist and playlist keys stay separate from weighted taste inputs. The future match card must apply those visibility controls to its public output.
