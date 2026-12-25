# His face

`calm.webp`, `smile.webp` and `blink.webp` are a cartoon made from Haidar's own portraits (picture C, the one with his glasses, which he chose on 25 December 2026). `smile` is laid over the mouth and `blink` over the eyes; `place.json` says where, measured on the man's own scale (feet at 600). `small/` holds the same three at 60 per cent for the scenes, where he is drawn small.

To change the face: replace the three pictures at the same size, or change `place.json` with them, make `small/` again, then run

    node tools/brand/make-badge.mjs public/brand/live
    node tools/brand/make-scenes.mjs public/brand/scenes
    node tools/brand/make-pictures.mjs app
    node tools/make-og-v320.mjs

The suit, arms and hands are drawn in `tools/brand/motion.mjs`. The portraits themselves are not kept here.
