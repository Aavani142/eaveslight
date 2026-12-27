# Eaveslight

A small café you can walk into, alone or with other people. A timber hall under low eaves, beside a canal, in the rain.

Take a seat, order from the menu, and stay a while: at a table Ava takes the order and brings it, and at the bar Josh does. Talk to either of them. There is a notebook to write in and two games to play.

Make an account, choose how you look, and you share the room with whoever else is there: walk up to someone, sit at the same table, talk to the room or just to each other. Open a room of your own and send the link to a friend.

## Run it

    npm install
    npm run dev

Open the address it prints. For a production build: `npm run build`, then `npm start` (port 4173).

Both run the accounts and live rooms too; there is nothing else to install. Everything is kept in `data/eaveslight.db`, which is never committed. To back it up, stop the café and copy the `data` folder.

**With two people:** open the café in two browsers (or one normal and one private window), make an account in each, and enter. On two devices on the same Wi-Fi, open the *Network* address that is printed. Windows may ask you to allow Node through the firewall. For people elsewhere it has to be hosted: see `docs/milestone-2`.

| Setting | |
|---|---|
| `PORT` | 4173 unless set |
| `EAVESLIGHT_DB` | where the database file is |
| `TRUST_PROXY=1` | only behind a proxy that sets `X-Forwarded-For` and `X-Forwarded-Proto`, such as a host's HTTPS |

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
| Ask someone near you to talk | R, or click them for their card |
| Chat, gestures | C, B |

On a phone: left pad walks, drag looks, pinch zooms, buttons appear when something is in reach.

## Check it

    npm test                          room layout, collisions, game rules, and staff routes to every seat
    npm run test:e2e                  real keyboard, mouse and touch in Chrome or Edge
    npm run test:e2e -- seats         one group only: desktop, visit, seats or mobile
    npm run test:company              several signed-in browsers against the real server: meeting, rooms, safety, phone
    node scripts/load.mjs             a full room: frame rate and traffic
    npm run screenshots               retakes everything in screenshots/milestone-1
    npm run screenshots:behind        retakes everything in screenshots/behind-the-scenes
    npm run screenshots:company       retakes everything in docs/milestone-2 (needs ffmpeg and ImageMagick)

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
| `src/config/menu.ts`, `people.ts` | What is served, and who works here |
| `src/character` | Loading people, blending their movements, the visitor and the staff |
| `src/systems/service.ts`, `nav.ts` | Taking and bringing orders, and finding a way between the tables |
| `src/games` | Rules for draughts and pairs |
| `scripts/people` | How the people were converted from the original files (needs Blender) |
| `server` | Accounts, database, live rooms. `rooms.ts` decides who is where and who may talk to whom; `db.ts` holds every query |
| `src/net` | What browser and server say to each other (`protocol.ts`), the connection, and smoothing of other people's steps |
| `src/config/avatar.ts` | Every hairstyle, outfit, colour and accessory |
| `src/character/Others.tsx` | Draws everyone else in the room |
| `src/audio` | Synthesised sound |
| `src/state` | App state, what is on the table, the games. Notes, view and visitor are kept in the browser's local storage |

### Choices

- **React Three Fiber, Three.js, TypeScript, Vite, zustand.** `postprocessing` provides bloom and ambient occlusion.
- **Three.js is held at 0.187** because `postprocessing` does not support 0.188 yet.
- **No physics engine.** Walking happens on a floor plan, so a small tested 2D solver is enough.
- **The café is generated in code**: room, furniture, food, textures and sound, all original to this project. The fonts, Grenze and Grenze Gotisch, are under the SIL Open Font License.
- **The people are not.** They and their movements are adapted from the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox), under the MIT License. Keep `public/people/LICENSE.txt` with them.

### Where later milestones attach

- More looks: add the files to `public/people/parts` and a line in `config/avatar.ts`; every head fits every outfit of the same build.
- Something new to share: add it to `src/net/protocol.ts`, decide it in `server/rooms.ts`, show it from `src/net/useNet.ts`.
- What staff say: `config/talk.ts`. Answers are written in advance and matched to what is typed; nothing is sent anywhere.
- More dishes: add a line in `config/menu.ts`.
- New things to use: add an entry in `systems/interactions.ts` and handle it in `useCafe.interact`.
