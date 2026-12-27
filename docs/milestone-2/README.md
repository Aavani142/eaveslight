# Milestone 2: company

Two people on two devices can be in the same café, see each other, sit together and talk.

## What is in this folder

| | |
|---|---|
| `screenshots` | Six scenes at 1920×1080, and the same six at 4:5 in `instagram-4x5` |
| `behind-the-scenes` | How a visitor is put together, eight people from one wardrobe, and the test of a full room |
| `recording` | 37 seconds of two signed-in browsers side by side, and a tall version |

Everyone in the screenshots and the recording is a separate signed-in browser session, driven by a script. The café never invents visitors. In `03-testing-a-full-room` the people named "Test" are eleven connections made by a script to measure speed. The pictures were taken when a room held twelve and the café had its own server; it now runs on Supabase and a room holds six.

## How it works

The site is a set of static files. Supabase does the rest: Postgres for accounts and rooms, Realtime for everything live.

- **The database decides** who is in which room, where they are, who has which chair, who may talk to whom, and who receives each message. A browser asks, through one function, `public.cafe(what, q, win)`; it cannot read or write a table. Requests that change a room run one at a time, so two people cannot take one chair.
- **News** (arrivals, chat, requests to talk) is sent by the database over a private channel that only one window of one signed-in browser may hear.
- **Walking** goes from browser to browser, because asking the database for every step would be slow and use up the free plan. Each visitor has a private channel that only they may send on and only people in the same room may hear. A bundle of steps goes out twice a second, and others are drawn about 0.7 seconds in the past, which keeps the path smooth. Once a second the database hears where you are and refuses jumps; browsers ignore steps that go through walls or furniture.
- **A dropped connection:** every window knocks each 5 seconds. After 12 seconds of silence the others see you as away; after 25 your chair is free. Closing the page says goodbye at once. A second window with the same account takes over from the first.
- **Rooms** hold 6. When the front room is full, another opens. Private rooms are reached only by their code or link. Light, rain and music are shared by a room.
- **Signing in:** usernames and passwords are the café's own (bcrypt), so no email address is needed. Supabase gives each browser an anonymous identity, and logging in ties it to an account for 30 days.

## Database

Postgres, created by the numbered files in `supabase/migrations`. Everything is in a schema called `cafe`, which is closed to browsers. Never edit a file that has been applied: add another.

| Table | |
|---|---|
| `users`, `sessions` | Username and password hash; which browser belongs to which account |
| `profiles` | Name, introduction, interests, status, presence, whether requests are welcome, and the look |
| `rooms`, `places`, `seats` | Rooms and their codes; who is inside right now, and where; the chairs |
| `talks`, `asks` | Nearby conversations, and requests waiting for an answer |
| `acquaintances` | People who have agreed to talk at least once. Only they can exchange letters |
| `conversations`, `messages` | Private letters, and room chat |
| `blocks`, `reports` | Blocking works in both directions. Reports are kept for whoever runs the café |
| `allowances` | How often someone may do something |

## Who can see what

- People in your room see your name, username, look, status and presence. Your introduction and interests are shown when they open your card.
- Room chat is kept for 12 hours. Nearby conversations are not kept by the café, but Supabase holds everything sent over its live channels, room chat and nearby conversations included, for about three days. Letters are kept until either account is closed, and are readable by whoever runs the Supabase project: they are private, not end-to-end encrypted.
- Someone you block cannot ask to talk, write to you, or be heard by you in the room, and you are not heard by them. They still see your figure in a shared public room.

To read reports, open the SQL editor in Supabase and run `select * from cafe.reports where handled_at is null`.

## Putting it on the internet

The website is built by Vercel with `npm run build:live`, which uses the Supabase project named at the top of `vite.config.ts`. To run a café of your own:

1. Make a Supabase project for the café alone, in the region nearest your visitors. It cannot be moved later.
2. Under Authentication, allow anonymous sign-ins. Under Realtime settings, turn off "Allow public access", so that only private channels work.
3. Apply the files in `supabase/migrations`, in order.
4. Put the project's address and publishable key (never the secret one) in `live` in `vite.config.ts`, and deploy.

To check a running site with separate signed-in visitors: `CAFE_SITE=https://your-site node scripts/e2e-company.mjs meet`. This makes real accounts there, so remove them afterwards.

Free plan limits that matter here: 100 live messages a second and 2 million a month, where each message counts once for sending and once for every person who receives it; and the project is paused after a week without use. While it is paused or cannot be reached, the café opens for one.
