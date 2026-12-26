# Eaveslight

A small café you can walk into. A timber hall under low eaves, beside a canal, in the rain.

This is milestone 1: the place itself, one visitor, and the things in the room you can use.

## Run it

    npm install
    npm run dev

Open the address it prints. For a production build: `npm run build`, then `npm run preview`.

| | |
|---|---|
| Walk | W A S D or arrows, Shift to go faster |
| Look, zoom | Drag, scroll |
| Use something, stand up | E |
| Look out from a window seat | F |
| Mute or unmute | M |

On a phone: left pad walks, drag looks, pinch zooms, buttons appear when something is in reach.

## Check it

    npm test                          room layout and collision logic
    npm run test:e2e                  real keyboard, mouse and touch in Chrome or Edge
    npm run test:e2e -- seats         one group only: desktop, seats or mobile
    npm run screenshots               retakes everything in screenshots/milestone-1

Add `?quality=high`, `balanced` or `low` to the address to fix the quality level. Add `?debug` to expose live state as `window.__cafe`.

## How it is put together

| Folder | What lives there |
|---|---|
| `src/config` | Name, colours, light recipes, the books. Rename the café in `brand.ts`. |
| `src/world/plan.ts` | Room dimensions, windows, lamp positions |
| `src/world/layout.ts` | Which furniture stands where. Moving a piece moves its collider, seats and steam. |
| `src/world/furniture` | Furniture builders |
| `src/world/materials`, `effects` | Surfaces painted in code; rain, glass, steam and fire shaders |
| `src/world/lampVolume.ts` | All lamps baked into one 3D texture, so extra lamps cost nothing per frame |
| `src/systems` | Input, collision, seating, interactions, camera, quality |
| `src/character` | Avatar description (`avatar.ts`), rig, poses, player |
| `src/audio` | Synthesised sound |
| `src/state/useCafe.ts` | App state |

### Choices

- **React Three Fiber, Three.js, TypeScript, Vite, zustand.** `postprocessing` provides bloom and ambient occlusion.
- **Three.js is held at 0.187** because `postprocessing` does not support 0.188 yet.
- **No physics engine.** Walking happens on a floor plan, so a small tested 2D solver is enough.
- **No model, texture or audio files.** Everything is generated in code and original to this project. The fonts, Grenze and Grenze Gotisch, are under the SIL Open Font License.

### Where later milestones attach

- Multiplayer: `systems/player.ts` holds everything another client needs to draw a person.
- Avatar customisation: edit an `AvatarLook`; the rig and animation do not change.
- New things to use: add an entry in `systems/interactions.ts` and handle it in `useCafe.interact`.
