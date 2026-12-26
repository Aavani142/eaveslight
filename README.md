# Eaveslight

A small café you can walk into. A timber hall under low eaves, beside a canal, in the rain.

Take a seat, order from the menu, and stay a while: at a table Ava takes the order and brings it, and at the bar Josh does. Talk to either of them. There is a notebook to write in and two games to play.

## Run it

    npm install
    npm run dev

Open the address it prints. For a production build: `npm run build`, then `npm run preview`.

| | |
|---|---|
| See yourself, or look through your own eyes | V |
| Walk | W A S D or arrows, Shift to go faster |
| Look | Click the room to look with the mouse, Esc to let go; or drag. Scroll zooms when you can see yourself |
| At a table | Q menu, 1 sip, 2 bite, N notebook, G games |
| Talk to staff when close | T |
| In a game | Click, or arrows and Enter; Esc puts it away |
| Use something, stand up | E |
| Look out from a window seat | F |
| Mute or unmute | M |

On a phone: left pad walks, drag looks, pinch zooms, buttons appear when something is in reach.

## Check it

    npm test                          room layout, collisions, game rules, and staff routes to every seat
    npm run test:e2e                  real keyboard, mouse and touch in Chrome or Edge
    npm run test:e2e -- seats         one group only: desktop, visit, seats or mobile
    npm run screenshots               retakes everything in screenshots/milestone-1
    npm run screenshots:behind        retakes everything in screenshots/behind-the-scenes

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
| `src/config/menu.ts`, `people.ts` | What is served, and who can visit or works here |
| `src/character` | Loading people, blending their movements, the visitor and the staff |
| `src/systems/service.ts`, `nav.ts` | Taking and bringing orders, and finding a way between the tables |
| `src/games` | Rules for draughts and pairs |
| `scripts/people` | How the people were converted from the original files (needs Blender) |
| `src/audio` | Synthesised sound |
| `src/state` | App state, what is on the table, the games. Notes, view and visitor are kept in the browser's local storage |

### Choices

- **React Three Fiber, Three.js, TypeScript, Vite, zustand.** `postprocessing` provides bloom and ambient occlusion.
- **Three.js is held at 0.187** because `postprocessing` does not support 0.188 yet.
- **No physics engine.** Walking happens on a floor plan, so a small tested 2D solver is enough.
- **The café is generated in code**: room, furniture, food, textures and sound, all original to this project. The fonts, Grenze and Grenze Gotisch, are under the SIL Open Font License.
- **The people are not.** They and their movements are adapted from the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox), under the MIT License. Keep `public/people/LICENSE.txt` with them.

### Where later milestones attach

- Multiplayer: `systems/player.ts` holds everything another client needs to draw a person.
- More people: add a file to `public/people` and a line in `config/people.ts`; everyone shares the same two sets of movements.
- What staff say: `config/talk.ts`. Answers are written in advance and matched to what is typed; nothing is sent anywhere.
- More dishes: add a line in `config/menu.ts`.
- New things to use: add an entry in `systems/interactions.ts` and handle it in `useCafe.interact`.
