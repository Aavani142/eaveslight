# Eaveslight

A small café you can walk into, alone or with other people. A timber hall under low eaves, beside a canal, in the rain.

Take a seat, order from the menu, and stay a while: at a table Ava takes the order and brings it, and at the bar Josh does. Talk to either of them. There is a notebook to write in and two games to play.

Make an account, choose how you look, and you share the room with whoever else is there: walk up to someone, sit at the same table, talk to the room or just to each other. Open a room of your own and send the link to a friend.

## Run it

    npm install
    npm run dev

Open the address it prints. There is nothing else to install: accounts and live rooms run on a small local stand-in for Supabase, with real Postgres inside. What it keeps is in `data/local-supabase`, which is never committed. `npm start` does the same with the built site, on port 4173.

**With two people:** open the café in two browsers (or one normal and one private window), make an account in each, and enter. On two devices on the same Wi-Fi, open the *Network* address that is printed. Windows may ask you to allow Node through the firewall.

**On the internet** the site is static (Vercel, built with `npm run build:live`) and Supabase does the rest. See `docs/milestone-2` for setting it up.

| Setting | |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY` | The Supabase project and its publishable key, read when the site is built. Without them a built site is a café for one, and `npm run dev` uses the stand-in |
| `EAVESLIGHT_DB` | Another folder for the local database |
| `PORT` | For `npm start` |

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
    npm run test:company              several signed-in browsers against the local stand-in: meeting, rooms, safety, phone
    node scripts/load.mjs             a full room: frame rate and number of live messages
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
| `supabase/migrations` | The database: accounts, live rooms, who may talk to whom. Browsers can call one function in it, `public.cafe`, and touch no tables |
| `supabase/local.mjs` | The stand-in for Supabase used on this computer |
| `src/net` | What browser and database say to each other (`protocol.ts`), the line to Supabase (`supabase.ts`), and smoothing of other people's steps |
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
- Something new to share: add it to `src/net/protocol.ts`, decide it in `cafe.handle` in a new migration, show it from `src/net/useNet.ts`.
- What staff say: `config/talk.ts`. Answers are written in advance and matched to what is typed; nothing is sent anywhere.
- More dishes: add a line in `config/menu.ts`.
- Moving or adding chairs: put `seatsSql()` from `supabase/seats.ts` in a new migration. A test says when this is needed.
- New things to use: add an entry in `systems/interactions.ts` and handle it in `useCafe.interact`.
