# BollyBrawl — ring-side controls and physical combat

Scope: `/`, independent of the Between Us interface documented in DESIGN.md.

- Player/task: keyboard desktop fighting at 1280×720, touch landscape at 844×390. Portrait remains gated before the game appears.
- Focus/action: selected fighters occupy the stage; choose the matchup, then Fight. During combat, opposing health bars and the central clock frame the action.
- Baseline: preserve the existing fighter roster, three arenas, CPU/online/training modes, controls, logo, entrances and signatures. Quality settings stay secondary at the top-right.
- Direction: a cinematic street-fight broadcast with readable controls, grounded weight shifts and visible contact, rather than a collection of dashboard panels.
- Type/color: existing self-hosted Archivo Black display and Barlow condensed UI families; dark blue-grey surfaces, lime player selection, cyan opponent selection, red opposing health. Character and arena art remain the visual identity.
- Motion/state: hips lead strikes, knees chamber and extend through two-bone IK, the support foot stays planted, and contact pauses last 3–4 simulation ticks. Damage trails settle after the immediate health change. Reduced-motion preferences suppress camera shake and hover movement.

## Rendering choices

The existing detailed rigged models and PBR arena diffuse/normal/roughness maps are retained. No artificial mesh subdivision was added. Studio image-based lighting uses a PMREM-filtered RoomEnvironment. ACES tone mapping and soft shadows remain; Balanced adds restrained thresholded bloom, while Cinematic adds higher-resolution shadows and a small planar wet-floor reflection in Monsoon Cinema. Performance is the default on touch devices and omits post-processing and planar reflections. The quality selection is saved on the device.

## Physics boundary

Authoritative combat stays deterministic at 60 Hz, including online matches: contact range, grounded/airborne regions, guard, damage, impulses, body separation, combos and signature timing. Jolt WASM supplies cosmetic spring-tethered torso bodies and floor-colliding debris; Effekseer supplies contact rings and the shader particle pool renders sparks with GPU motion. This is a hybrid fighting-game controller, not a fully dynamic ragdoll or motion-capture replacement. WASM failure keeps the match playable with authored animation and GPU sparks.

## Verification

Keyboard contact, particles, Jolt body creation, and all three quality modes were exercised in a real browser. Touch landscape checks cover 844×390, 932×430 and 667×300, including portrait gating, room dialog fit and configurable controls. Process screenshots live outside the shipped application under `.local-tools` and the local temporary folder.

Independent UI review identified three points: align kick contact with torso recoil, balance long fighter names in selection panels, and improve phone action-label clarity. The kick now aims higher with greater knee extension, abdominal kicks fold the receiver forward while upper punches recoil backward, and effect positions match those contact heights. Name sizing/insets and touch labels were adjusted without expanding controls into the fighting area.
