# Between Us

## Platform
Web, under `/fantasy`, alongside the separate BollyBrawl fighting game. Plain HTML, CSS and JavaScript with Cloudflare Workers and Durable Objects.

## Users and purpose
Adults play relationship and compatibility question games in one or two couples, using individual devices and a shared room code. Participants answer privately, then see the reveal only after everyone answers. Both partners choose each other in the lobby.

## Confirmed workflows
Two formats: Yes / No / Maybe, and partner-name / Neither. Anyone may skip, pause or close the room. All participants ready up before moving on. An authenticated administrator publishes non-explicit decks from Excel or CSV; visitors can use published questions or a private imported deck.

## Requested iteration
A darker couples-game visual theme, match feedback and celebrations, games divided into 15-question sets, per-couple scores, and saved answers associated with a unique session ID. Preserve the existing admin and Excel import/export workflows, server-side privacy, room reconnects and mobile support. Do not publish the previously supplied explicit workbook.

## Implementation defaults
Inferred defaults: one point per matching non-skipped answer pair, no point for a mismatch or skip; compare game-two answers by the selected person ID. Save private session records for 30 days. A room code alone must never expose answers; access requires the participant's existing session credential. Keep these defaults visible in the game and allow participants to delete saved results.
