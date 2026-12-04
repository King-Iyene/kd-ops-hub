# Agent art: style guide and prompts

Goal: painted, realistic-fantasy-adjacent portraits like the village characters (soft painterly light, rich materials, believable faces). Not cartoon, not flat vector, not emoji-like.

Files the app will look for (square portrait 768x768 PNG, standing figure transparent PNG about 512x768):
`public/crew/avatars/<id>.png` and `public/crew/avatars/<id>-figure.png`
ids: hale, charles, edmund, arthur, amelia, charlotte, henry, margaret.

## Shared style (paste at the start of every prompt)

Painterly digital illustration, semi-realistic, soft key light from upper left with a thin warm rim light, rich fabric and skin texture, subtle film grain, muted refined colour, dark neutral studio background with a faint glow behind the head, head and shoulders, three-quarter view, calm confident expression, adult professional, no text, no logo, no frame. Consistent style across the whole cast. Portrait: square. Figure version: full body standing, plain transparent or flat dark background.

## Per agent (append after the shared style)

| id | Prompt |
|---|---|
| hale | Hale Stone, chief of staff. Dark brown skin, short cropped black hair, early 40s, charcoal three-piece suit, brass pocket watch chain, composed dry half-smile. Background glow: warm gold. |
| charles | Charles Bennett, finance director. Pale skin, swept-back silver hair, early 60s, navy double-breasted suit, small reading glasses on a cord, exact measured gaze. Background glow: sea green. |
| edmund | Edmund Whitcombe, controller. Fair skin, balding with neat brown hair at the sides, round wire glasses, 50s, brown tweed jacket, ink-stained cuff, slightly pedantic raised eyebrow. Background glow: warm copper. |
| arthur | Arthur Hargreaves, engineering lead. Medium tan skin, short dark beard, late 30s, forest-green work jacket over a plain shirt, rolled sleeves, tired but sharp eyes. Background glow: soft violet. |
| amelia | Amelia Foster, NDI lead. Warm brown skin, natural dark curls, mid 30s, mustard wrap jacket, small gold earrings, warm direct smile. Background glow: amber. |
| charlotte | Charlotte Reeves, marketing. Fair freckled skin, long auburn hair, early 30s, deep teal blazer, bright quick expression. Background glow: coral. |
| henry | Henry Ashford, operations. Olive tan skin, short dark brown hair, mid 40s, rust-coloured utility jacket, steady practical look. Background glow: slate blue. |
| margaret | Margaret Doyle, people. Light skin, silver bob haircut, late 50s, plum cardigan with a cameo brooch, gentle careful kindness. Background glow: lilac. |

## Wing state (not baked into the art)
The app draws the state glow itself: idle green, working purple, needs-you orange, offline grey. Keep the portrait background dark and neutral so the glow reads.
