# The man in the badge and the scenes

`figure.webp` is Haidar's own caricature, which he sent on 25 December 2026 to be animated and used in every scene (navy suit, white shirt, dotted tie, hands in his pockets), with its background taken away. `cut.py` cuts it into the parts that move and writes them to `small/`, with `place.json` saying where each one goes in the picture's own pixels (1199 x 1312):

- `head` is his head with a plain face; `face` has his glasses, nose and mouth and moves a little when he looks to a side
- `browL`, `browR`, `smile` and `worry` are laid over the face; the eyes and eyelids are drawn in `motion.mjs`
- `free` is his body without the arm on the viewer's left; `upper` and `fore` are that sleeve. The cuff and the hand are drawn in `motion.mjs`

After a change:

    python3 tools/brand/man/cut.py
    node tools/brand/make-badge.mjs public/brand/live
    node tools/brand/make-scenes.mjs public/brand/scenes
    node tools/brand/make-pictures.mjs app

Then raise the `?v=` number of the brand pictures, so that browsers fetch the new ones. He is not on the link preview cards, at his own request.
