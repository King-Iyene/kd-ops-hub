# House roof pictures

The roofs of the office's houses (department offices and Campus North rooms) are pictures of 3D models drawn offline with three.js.

    node tools/houses/serve.cjs      # then open http://localhost:8131/ and wait for "done"

The list of houses and their looks (dome, cone, dishes, gable, hip, crystal, tech, bell) is at the top of `render.html`; sizes are in tiles and
must match the roof of the zone (the room plus one tile of wall each side). The pictures are written to `public/crew/houses/`.
At runtime `src/features/office/world/houseArt.ts` loads them; a missing picture falls back to the plain roof.
