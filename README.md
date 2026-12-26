# BollyBrawl

## Between Us questionnaire game

Open `/fantasy` for the separate questionnaire game. The fighting game stays at `/`.

### Fantasy theme, sets and private session notebook

The gothic violet-and-gold theme uses an original widescreen adaptation of the user's romantic fantasy reference. The optimized background is `fantasy/assets/enchanted-hall.webp`; art provenance is alongside it. Bodoni Moda and Karla are bundled with their font licenses. Matching reveals have a short confetti moment; reduced-motion preferences disable its animation without changing outcomes.

Games play the selected deck in sets of up to **15 cards**. Each confirmed couple earns one point when both select the same non-skipped answer. In Game 2, this means the same person's ID (or both choosing Both, or Neither), rather than both choosing their own names. Different or skipped answers earn zero points. Each set has a scorecard; everyone must be ready before the next set starts. The final set can contain fewer than 15 cards. Percentages exclude skipped comparisons and are a game statistic, not a relationship assessment.

New rooms require every participant to agree to saving their answers. **Your sessions** stores access credentials on the original devices, while the answer records live in the existing `FANTASY` Durable Objects. Records are retained for 30 days from session creation, including after a room closes or expires. A saved record includes the unique session ID, participants, revealed questions and answers, set numbers and scores. Any unfinished question reveals only the requesting player's own pending answer; other pending answers remain hidden. Legacy rooms created before this consent flow do not gain long-term retention automatically.

The room code or session ID alone cannot read results: `/api/fantasy/results` also requires a valid participant bearer token. Do not log request bodies, expose tokens in result URLs, or add a public answer listing. Clearing browser storage removes that device's saved access key, so export agreed results first. Participants can permanently delete the saved record for everyone after closing the room. Expiry alarms remove active rooms and expired saved records separately. Answer rows are stored in bounded chunks, preserving compatibility with large imported decks; no new database, paid service or schema migration is needed.

The local Node server supports the same sets, scores and notebook API, but stores records only in memory. Restarting it clears local rooms and saved results; the deployed Cloudflare backend is persistent.

### Public question library and admin editor

Open `/fantasy/admin` and sign in with the question-editor credentials supplied for this installation. This login is separate from the fighting game's media editor. Password verification runs server-side with a salted PBKDF2 verifier; the browser receives an HttpOnly, SameSite session cookie lasting eight hours. Login attempts are rate limited. Publishing requires the same request origin and the current library version to prevent accidental overwrites from another editor.

Import the Excel/CSV template, choose **Replace draft** or **Merge by ID**, review the rows, and enable or disable questions. Imports only change the draft. Review the publication checklist and click **Publish enabled questions**, then confirm. Only enabled rows appear in the public API. Drafts are held in page memory; export a backup before leaving. **Reload published deck** discards the current draft and loads the live version.

Public decks and newly created rooms are limited to non-explicit relationship and compatibility questions. Conservative server-side keyword screening supplements the administrator's review; it is not comprehensive semantic moderation and may reject ambiguous wording. The previously supplied explicit workbook is not included or published.

All visitors automatically load the published library at `/api/question-library` when opening the game, without importing anything. The public starter deck has 60 neutral cards: 30 per format, or two complete 15-card sets each. The **Question deck** selector also allows a private browser import or the demo. Public updates apply to newly loaded games; existing rooms retain their own decks. Private imports are never published automatically. The shared deck persists in the existing `CONTENT` Durable Object under separate `qlib:` keys; no new database or migration is needed.

Use the deployed Worker or root `wrangler dev` for the editor backend. `npm start` serves only a neutral public starter deck locally. Run the local publishing integration check with `QUESTION_ADMIN_PASSWORD` provided through the environment and `node cloudflare/question-library.test.mjs`; it refuses production URLs because it temporarily replaces the test library.

1. Open **Question library** and download the Excel template. Fill the **Questions** sheet, keeping the six headers: `id`, `game`, `question`, `category`, `enabled`, `sort_order`. The **Examples** and **Instructions** sheets are guidance only.
2. Use `game=1` for Yes / No / Maybe, or `game=2` for partner-name / Both / Neither choices. Each question needs a unique ID. Set `enabled=FALSE` to leave it out of new rooms. Optional name tokens are `{me}`, `{partner}`, `{person_a}` and `{person_b}`; A/B follow join order within each couple.
3. Import `.xlsx` or UTF-8 `.csv`, review validation, then merge by ID or replace the library. Export Excel or CSV backups whenever needed. Maximum: 5,000 rows and 4 MB per import. Formulas are rejected; paste plain values.
4. Create a room for two or four adults, choose a format, and share its code or invite link. Each player chooses a display name and both partners select each other. The host starts when everyone is connected and paired.
5. Answers lock when submitted and stay private until everyone answers. Everyone must tap Ready before the next card or set. Players may skip, pause, or close the room for everyone. A disconnect pauses play until everyone reconnects and resumes. Closing preserves the consented private notebook for 30 days; participants may delete that saved session separately.

Private imported libraries are stored in that browser, so keep exported backups. Profiles are temporary room seats, not permanent accounts. Active rooms expire after 12 hours. Closing deletes their unplayed deck and active state; consented session results remain privately accessible for 30 days or until a participant deletes them. The public question library remains available to other visitors. This app does not promise anonymity from other participants; use only questions everyone agrees to share.

The public starter library contains 60 neutral relationship questions. A separate six-card demo remains available. Import additional non-explicit questions to play longer sessions. Do not add private information about anyone without their consent.

`npm start` serves the game and local rooms at `http://127.0.0.1:4173/fantasy`. Local rooms are in memory and disappear when the server restarts. The root Cloudflare Worker uses the `FANTASY` Durable Object binding and migration `v3` for persistent, reconnectable rooms; no separate database setup is required. The old Pages-only adapter does not provide this game backend.

Validation:

```sh
npm test
node fantasy/room.test.mjs
# For the root Worker runtime:
# FANTASY_TEST_URL=http://127.0.0.1:8812 node fantasy/room.test.mjs
```

Browser-based HTML, JavaScript and Three.js fighting game. Six fighters, three arenas (Film City Backlot, Dhobi Pachad Akhada and Cinema), CPU, training and two-player rooms.

## Hosting: Cloudflare Workers Builds (current deployment), no Docker required

The connected build runs `npx wrangler deploy`, which is Workers Builds, not Pages. The root `wrangler.jsonc` explicitly deploys the game from `dist/`, the room API and its SQLite-backed Durable Object together. No separate Worker deployment or manual ROOMS binding is needed in this mode.

- Root directory: repository root
- Deploy command: `npx wrangler deploy`
- Build command: may be blank; Wrangler runs `node build.mjs` automatically
- Worker name in the dashboard: `bollybrawl` (must match root Wrangler configuration)
- Production branch: `main`

If the dashboard Worker already has a different name, set `name` in root `wrangler.jsonc` to that existing Worker name before deployment. This does not change the website/game title. Custom domains are managed on that Worker's Settings → Domains & Routes.

The `functions/` adapter below is retained only for the alternative Pages deployment. Workers uses `cloudflare/site-worker.js` directly, so it does not need to migrate or auto-detect Pages Functions.

## Alternative: Cloudflare Pages

The browser downloads static JavaScript, textures, models and audio. There is no application server required for CPU or training. Docker is optional for running the included Node room server elsewhere; it is not required or used by Cloudflare Pages.

Connect `kartik1416/BollyBrawl`, production branch `main`:

- Framework: None
- Build command: `npm run build`
- Build output: `dist`
- Root directory: repository root
- Node: 22 or later

Root files are also directly deployable if the existing Pages project uses no build command and `/` as its output. The root `functions/` directory is deployed by Pages alongside the static build. The placeholder index is replaced by the game; the old test page is removed.

Every published asset is below Pages' 25 MiB per-file limit. The release uses local Draco WASM decoders, compressed models and MP3 entrance tracks. Original authoring models, original entrance WAVs and inspection files are excluded from Git and the build.

## Online room service on Cloudflare

Static Pages alone cannot run `server.mjs`. CPU and training work without a backend. For room codes, deploy the supplied authoritative room Worker once:

```sh
npx wrangler deploy --config cloudflare/wrangler.jsonc
```

Then in the Pages project, Settings → Bindings → Durable Object, add:

- Variable name: `ROOMS`
- Worker: `bollybrawl-rooms`
- Class: `BollyRoom`

Add the production binding (and preview binding if wanted), then redeploy Pages. Durable Objects must be deployed as a separate Worker before Pages can bind them. Until connected, the game gives an explicit online-service-unavailable message; CPU and training remain available. No Cloudflare API credential is stored in the repository.

Each code gets one room, two seats, authenticated WebSocket input and the same fixed-step combat simulation used locally. Disconnection pauses the match. Rooms expire after three hours. Tokens are temporary bearer credentials, not user accounts. The SQLite-backed Durable Object stores only the temporary room snapshot; it is not an analytics or match-history database. Active simulation consumes Worker resources; free-tier quotas apply.

## Do we need a database?

| Data | Current storage / requirement |
| --- | --- |
| Models, textures, portraits, audio | Static files on Pages; never put these binaries in SQL |
| CPU and training sessions | Browser memory; no database |
| Two-player room and current match | Room Worker / Durable Object shared state |
| Fighting-game accounts, rankings, replay history | Not implemented; the separate questionnaire game has its own private 30-day session results |
| Future large media | R2 object storage if needed; not necessary for this release |

No persistent fighting-player tracking or analytics is enabled. Reloading CPU play starts a new session. The separate couples questionnaire game stores consented private results as described above. Future fighting replay/media files should use object storage rather than the questionnaire notebook.

## Local development

```sh
npm start
# http://localhost:4173
npm test
npm run build
```

The included Node server supports rooms locally and on a self-hosted Node host. On Pages, the room client instead uses the Durable Object WebSocket transport. Test the Cloudflare backend with:

```sh
npx wrangler dev --config cloudflare/wrangler.jsonc
node cloudflare/rooms.test.mjs
```

## Assets

User-provided characters, reference art and audio are included as supplied/derived assets. Their inclusion does not grant third-party likeness, music or trademark rights. Material and font license/attribution files are retained in their asset folders. Three.js and Draco licenses are under `vendor/`. All three arenas are generated from the game's authored scene geometry rather than the removed Braithwaite scan.

## Media editor

Open `/admin` on the deployed Worker and sign in with the Admin credentials supplied for this installation. The password is verified server-side with a salted PBKDF2 verifier; no plaintext password is in the browser bundle. Sessions use an HttpOnly cookie and expire after eight hours. Login attempts are rate limited and mutation requests require the same origin.

Select an audio or image slot, choose a replacement, preview it and click **Save replacement**. **Restore original** removes the override. Supported files: MP3/WAV/OGG and PNG/JPEG/WebP, up to 8 MB per slot. SVG/HTML uploads are not accepted. Updates apply when players next reload the game. Model GLBs and skeletons cannot be replaced through this editor.

Uploads and slot settings persist in the `CONTENT` SQLite-backed Durable Object; migration `v2` provisions it with the normal Worker deployment. There is no additional R2 or D1 setup for these bounded media slots. Large media libraries should move to object storage later. The Pages-only adapter does not currently include this editor backend; use the root Worker deployment.

Character templates now load through a queue with four download/decode attempts, download timeouts and GLB validation. Existing previews remain visible until the requested pair is ready, and the fighter roster warms its cache in the background. A permanent network outage can still prevent new downloads, but transient requests no longer fail on the first interruption.

Editor backend integration check (against local Wrangler):

```sh
CONTENT_TEST_URL=http://127.0.0.1:8802 ADMIN_TEST_PASSWORD=<configured-password> node cloudflare/content.test.mjs
```

## Mobile controls and domain routing

Mobile play is landscape-only. The startup gate is applied before the loading artwork paints. Landscape fills the visual viewport (including ultrawide phones), with safe-area spacing for notches. The room drawer and settings dialogs scroll within the usable screen rather than extending off it.

Tap **TOUCH** to change button size/opacity, swap movement and attack sides, or request full screen. Preferences are saved on that device. iPhone browser full-screen limitations are handled with an Add to Home Screen hint.

The root Worker config preserves custom-domain routing for both `aajabhidle.com` and `www.aajabhidle.com`. Both hosts serve the same game. DNS migrations can leave older resolver answers cached until their TTL expires; this cannot be fixed by changing the game code.

## Switching games and the public soundtrack

New sessions keep both formats from the selected deck. Use the two game buttons above the table to propose a switch; every connected player must agree. Each format retains its own card, locked answers, 15-card sets and scores, including after completing a format. Saved results and exports include both formats with game labels and a combined session score. Decks containing only one format show the other as unavailable. Existing rooms created before this update retain their original single-format deck.

Answer and ready actions use the authenticated live WebSocket when connected, with HTTP fallback. Controls immediately show pending feedback, while only server-confirmed choices are locked or revealed. Request IDs prevent repeated WebSocket actions, revisions reject older screen updates, and game/card guards reject stale inputs. Peer updates preserve answer button nodes during a tap.

At `/fantasy/admin`, the soundtrack section accepts multiple MP3, WAV or OGG files, up to 12 tracks of 120 MB each. Uploads are excluded from the public playlist until an admin enables them, confirms publishing rights and selects **Publish playlist**. Titles and order can be edited, individual files previewed, tracks disabled, or files removed. Version checks prevent overwriting another editor's playlist changes. Files reuse the existing content storage and media range-streaming service; no new database or binding is required.

Every visitor can open **Music** to play the published playlist, choose a track, pause, skip, shuffle or adjust volume. Playback starts only after their own tap, defaults to 20% volume, and stays on that device. No music is bundled by this update. The operator supplies audio they have permission to publish.

Additional local integration checks: `node fantasy/live-actions.test.mjs` against the local Worker, and `QUESTION_ADMIN_PASSWORD=... node cloudflare/music-library.test.mjs`. The latter uses short silent WAV fixtures, publishes them only on localhost, and removes them afterwards.

## Physical combat and visual quality

BollyBrawl uses a deterministic 60 Hz combat controller with contact range/height checks, mass-weighted separation and mass-scaled knockback impulses. A short contact pause preserves queued follow-up inputs. Original hip/torso sequencing and two-bone leg IK coordinate chambering, extension, support-foot planting and recovery. Jolt WASM provides secondary torso reactions and debris-floor collisions; Effekseer provides hit rings, alongside a bounded GPU spark pool. These visual simulations do not determine online damage or replace the rig with a full ragdoll.

Choose **Visuals → Performance / Balanced / Cinematic**. Touch defaults to Performance. Balanced adds bloom and Cinematic increases shadow resolution and enables a small planar reflection at Monsoon Cinema. Existing PBR textures, roughness maps and detailed models are retained, with PMREM image-based studio lighting and ACES tone mapping. Licenses and versions are documented in `vendor/COMBAT-RUNTIMES.md`.

Fantasy soundtrack uploads now accept **120 MB per track**, through authenticated 1 MB resumable parts. The browser shows byte progress and retries temporary failures. Reselect the same file in the same browser tab to resume; upload handles survive page reloads in that tab for up to a day. Files remain outside the public playlist until published. Serving uses bounded streaming reads and HTTP ranges instead of buffering an entire large file. Abandoned upload parts expire after a day and are cleaned on the next upload. No new service binding is required. `cloudflare/music-large.test.mjs` exercises a full 120 MB silent fixture locally and removes it afterwards.
