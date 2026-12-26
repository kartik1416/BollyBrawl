# Between Us — Enchanted Hall

Scope: `/fantasy` and its deck editor. BollyBrawl at `/` keeps its own visual system.

## Direction
The user's gothic romantic reference is the visual anchor: an adult couple in a vaulted violet hall, burgundy roses, antique gold, ornate tarot cards, candlelight and stained glass. The entrance uses an original widescreen adaptation. Gameplay brings that world into a framed question card, without putting ornate artwork behind the readable question itself.

The physical scene is a quiet late-night game on individual phones or laptops. Deep violet carries the environment; warm ivory carries text; antique gold signals selections, primary actions and matching answers. Match feedback is celebratory, never a judgment about the relationship. Different answers invite conversation; skips are respected and do not score.

## Tokens and typography
- Canvas `#15111e`; primary panel `#211a2d`; raised panel `#2d223b`.
- Text `#f6eddf`; secondary `#c1afc7`; gold `#e4bd79`; rose `#c78099`; connected status `#abcfb9`.
- Following the user's readability correction, all live interface text uses self-hosted Karla with a system sans-serif fallback. Headings, questions, answers, names and scores use clear medium or semibold weights. No italic or decorative serif is used for live text; the ornamental lettering belongs only to the background artwork. Font licenses are retained.
- Body copy and inputs use 16px; ordinary labels and statuses use 14px (13px for a few compact phone navigation/meta roles). Question text uses 25–32px with 1.45–1.5 line-height. Headings use normal tracking and no italics. Phone inputs remain 16px to prevent automatic browser zoom.
- Main content max-width 1360px; 40px desktop gutters, 18px mobile gutters. Framed 18px-radius surfaces deliberately echo the reference's tarot-game objects rather than dashboard chrome.

## State and interaction inventory
| Object | Action | Visible states and feedback |
| --- | --- | --- |
| Private room | Create, join, choose partner | Mutual pairing, presence, disconnect pause, code, separate private session ID |
| Question card | Answer or pass | Independent locked choice; no early answer reveal; shared reveal after all players respond |
| Pair match | Compare the two selected answers | One point and short gold/rose confetti for equal non-skipped choices; encouraging feedback for different choices; neutral feedback for passes |
| Fifteen-card set | All players ready up | Progress marks, set scorecard, final shorter set when fewer cards remain |
| Private notebook | Open from the original device | Authenticated reveals and scores, own pending answer only, Excel export, 30-day expiry, deletion for every participant |

The mobile gameplay card comes before secondary player/score information; lobby pairing retains its original order. Controls remain keyboard accessible, text never enters the DOM as HTML, and reduced-motion settings disable confetti and transitions while preserving the game outcome.

## Verification and review
Screenshots checked on desktop and 390px mobile. Oil UI's screenshot check found no console errors, horizontal overflow or broken artwork. The intentional framed tarot/form grouping is retained to match the user's reference. An independent Oil UI review scored the initial redesign 8/10; its two issues (inactive-answer contrast and mobile question spacing) were corrected. The user's ornate serif reference justifies the detector's stylistic italic-display warning.

Artwork provenance and final image prompt are in `fantasy/assets/ART.md`. Process screenshots and review tools are kept outside the shipped application.

## Mode cards, live controls and soundtrack extension

The two supplied illustrated mode cards anchor selection. Their upper illustration is cropped into a compact image area, with the functional title and accurate answer choices rendered separately in clear Karla text below; this avoids overlapping baked lettering. A consistent gold border and Selected badge identify the active choice. An independent screenshot review found title overlap and excess card spacing; both were corrected.

During a session, a compact two-game strip makes switching discoverable without leaving the table. Switching is a shared consent dialog, retaining both games' progress and private answers. Stable answer nodes and immediate sending feedback keep taps predictable without revealing unconfirmed answers. Four name-game choices form a two-by-two grid.

Music is a secondary header control opening a small desktop panel or a phone sheet. It never starts automatically. Admin uploading, previewing, ordering and publishing remain separate from the public player's volume and playlist controls. The intentional framed tarot/form grouping remains; screenshots show no horizontal overflow or broken artwork.
