# Saved: the 3D runner

This branch (`archive/3d-runner`, tag `3d-runner-v1`) keeps the 3D character exactly as it was on 2026-12-04,
before trying a 2D pixel-art runner. Nothing here is deleted by later work; check it out to bring it back.

What it contains (web only; phones show the 2D `Avatar`):

- `src/components/Stage3D.web.tsx`: the three.js runner built from smooth lathe shapes (`buildRunner`), the
  Nepali stadium (`variant="stadium"`), the editor turntable and the full-screen studio (`variant="studio"`),
  the idle loop (stand, wave, lap of lane 2, brake, catch breath, turn back), fitness body shapes and
  `renderHeadshot(p, px, focus)` for portraits and item thumbnails.
- `src/components/AvatarEditor.tsx` (`studio` prop): the game-style editor with tabs, 3D item cards, Shuffle,
  Reset and Save.
- `src/avatar/catalog.ts`: all slots including Top, Bottom and the extra hats.

To restore it on another branch:

    git checkout archive/3d-runner -- src/components/Stage3D.web.tsx src/components/Stage3D.tsx \
      src/components/AvatarEditor.tsx src/avatar/catalog.ts src/app/avatar.tsx src/components/HomeHero.tsx

Unused but also kept: `claude/glb-runner` (the downloaded GLB character, rejected 2026-12-04).
