# Milestone 2: company

Two people on two devices can be in the same café, see each other, sit together and talk.

## What is in this folder

| | |
|---|---|
| `screenshots` | Six scenes at 1920×1080, and the same six at 4:5 in `instagram-4x5` |
| `behind-the-scenes` | How a visitor is put together, eight people from one wardrobe, and the test of a full room |
| `recording` | 37 seconds of two signed-in browsers side by side, and a tall version |

Everyone in the screenshots and the recording is a separate signed-in browser session on the real server, driven by a script. The café never invents visitors. In `03-testing-a-full-room` the people named "Test" are eleven connections made by `scripts/load.mjs` to measure speed.

## How it works

One Node program serves the site, the accounts (`/api`, over HTTP) and the rooms (Socket.IO, over WebSocket).

- **The server decides** who is in which room, where they are, who has which chair, who may talk to whom, and who receives each message. A browser asks; it does not announce.
- **Movement** is sent up to 12 times a second, only while something changes. The server refuses steps that are too fast or go through furniture, using the same room and collision code as the browser. Others are drawn about 180 ms in the past and smoothed in between.
- **A dropped connection** keeps its place and chair for 8 seconds and rejoins by itself. A second window with the same account takes over from the first.
- **Rooms** hold 12. When the front room is full, another opens. Private rooms are reached only by their code or link. Light, rain and music are shared by a room.

## Database

SQLite, in `data/eaveslight.db`. Every query is in `server/db.ts`, and the tables are created by numbered migrations there.

| Table | |
|---|---|
| `users`, `sessions` | Username and scrypt password hash; only hashes of session tokens |
| `profiles`, `avatars` | Name, introduction, interests, status, presence, whether requests are welcome; the look |
| `rooms`, `visits` | Rooms and their codes; who was where. One open visit per person |
| `acquaintances` | People who have agreed to talk at least once. Only they can exchange letters |
| `conversations`, `messages` | Private letters, and room chat |
| `blocks`, `reports` | Blocking works in both directions. Reports are kept for whoever runs the café |

## Who can see what

- People in your room see your name, username, look, status and presence. Your introduction and interests are shown when they open your card.
- Room chat is kept for 12 hours. Nearby conversations are never stored. Letters are kept until either account is closed, and are readable by whoever holds the database file: they are private, not end-to-end encrypted.
- Someone you block cannot ask to talk, write to you, or be heard by you in the room, and you are not heard by them. They still see your figure in a shared public room.

To read reports: `sqlite3 data/eaveslight.db "SELECT * FROM reports WHERE handled_at IS NULL"`, or open the file in any SQLite viewer.

## Putting it on the internet

It needs a host that runs a long-lived Node program with WebSockets and a disk that persists. Static hosting such as GitHub Pages gives the café without company. Put it behind HTTPS and set `TRUST_PROXY=1`. One program holds all live rooms in memory, so run a single copy.
