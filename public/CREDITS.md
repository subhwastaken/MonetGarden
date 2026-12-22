# Asset credits and licenses

## Character model

`public/models/adventurer.glb` is an ORIGINAL rigged character authored for
Monet Garden by the project's build script `scripts/make-adventurer.mjs`. It is
not derived from any existing game character. Geometry, vertex colors, skeleton
(18 bones), and animation clips (Idle, Walk, Run, Jump) are generated from code
in this repository and covered by the project's license.

## Music

`public/audio/garden-ambient.mp3` is converted (Ogg Vorbis to MP3) from
"Peaceful Tune 2" by Tozan, published on OpenGameArt.org under **CC0 1.0**
(public domain dedication, attribution optional).

- Source: https://opengameart.org/content/peaceful-tune-2
- Author: Tozan — https://opengameart.org/users/tozan
- License: https://creativecommons.org/publicdomain/zero/1.0/

## Sound effects

Footsteps, water splashes, and bloom chimes are synthesized at runtime with the
Web Audio API in `src/game/audio.ts`.
