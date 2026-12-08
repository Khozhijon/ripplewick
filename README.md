# Ripplewick

**A lantern lights only where two ripples meet on the same beat.**

Play in your browser: https://khozhijon.github.io/ripplewick/

Every winter the fishing boats of Ripplewick come home after dark, steering by lanterns that float on the lake. Old Bram has rung the lake bells for fifty years. Tonight his hands shake too much to hold the rope, so he gives it to you.

## How to play

- Drag each bell onto open water. The number on a bell is how many beats its ripple travels.
- A **lantern** lights only when two ripples reach it on the same beat. The **Great Lantern** needs three.
- **Rocks** block ripples. **Reeds** cost two beats to cross. **Owls** must not be touched. **Silver bells** are fixed in place.
- Tap a bell on the lake to see the beat its ripple reaches each square. Coloured numbers under a lantern show when each ripple arrives. Then ring them all at once.
- Keys: Space ring, Z undo, C clear, H hint, Esc chapters.

30 puzzles in five chapters, each with its own sky and music. Each puzzle was checked by a solver that tries every possible placement: every puzzle has exactly one answer, and every bell, reed and owl in it matters.

## Credits

Lead developer: Khozhijon. I led the project from idea to submission and directed an AI pair-programmer (Claude Code) that helped write the code, which I reviewed and tested.

- Code, art drawn in code, level solver and generator: written with Claude Code (Anthropic).
- Sound: the music, bells, glass, owls and water are synthesised live with the Web Audio API.
- Old Bram's voice: Chatterbox TTS default voice (Resemble AI, MIT licence), a synthesised voice.
- Gameplay video narration: Chatterbox TTS default voice (Resemble AI, MIT licence), a synthesised voice.

Made for the Chroma Awards Season 2, Game Division (Puzzle & Strategy).

No build step: plain HTML, CSS and JavaScript modules. Serve the folder with any static server.

© 2026 Khozhijon. All rights reserved.
