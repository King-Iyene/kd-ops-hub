# Character pictures for the office

The executives in the Office are drawn from small pictures (walking, standing, sitting, facing four ways) made from
free Mixamo characters. The big FBX files never go in the app, only the finished pictures in `public/crew/figures/`.

## Add characters
1. On mixamo.com pick a character, Download, **FBX Binary**, **T-pose**, With Skin. Save it into `mixamo-drop/` (any file name).
2. Animations (once, shared by all): `Start Walking.fbx` and `Unarmed Idle 01.fbx` (Without Skin) in the same folder.
   Also `Walking.fbx` (a looping walk) and `Sitting Idle.fbx`; without a sitting file the pose is built from the skeleton.
3. `node tools/figures/serve.cjs` and open http://localhost:8130/ — it renders every character and saves
   `public/crew/figures/<id>.png` plus `figures.json`. Commit those.

A character's id is the code in its mesh names (for example `ch22`).
