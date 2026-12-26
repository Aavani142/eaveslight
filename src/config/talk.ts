import { brand } from './brand';
import { menu } from './menu';
import { staff, type StaffId } from './people';
import type { TimeOfDay } from './timeOfDay';

/** What staff know about the moment when they answer. */
export interface Moment { time: TimeOfDay; raining: boolean; music: boolean; name: string; seated: boolean }
type Line = string | ((m: Moment) => string);
interface Topic { id: string; /** offered as a button */ ask?: string; /** recognised when typed */ hears: RegExp; server: Line[]; barista: Line[] }

const { server: ava, barista: josh } = { server: staff.server.label, barista: staff.barista.label };

/** Order matters: the first topic that recognises what was typed answers it. */
export const topics: Topic[] = [
  { id: 'bye', hears: /\b(bye|goodbye|good night|see (you|ya)|got to go|leaving)\b/i,
    server: [(m) => `Goodbye${m.name && `, ${m.name}`}. Mind the cobbles, they are slippery.`], barista: ['See you. Bring the weather in with you next time.'] },
  { id: 'sad', hears: /\b(sad|tired|bad day|awful|terrible|rough|stress\w*|lonely|exhaust\w*|not (so )?(good|great|well)|anxious|upset|cry\w*)\b/i,
    server: ['I am sorry. Stay as long as you like, nobody will hurry you. The seat by the stove is the kindest one.', 'Then today only has to be small. Something warm, and the window. That is enough.'],
    barista: ['Sorry to hear it. Hot milk and nutmeg. It fixes nothing and helps anyway.', 'Some days are like that. Sit. You do not have to be good company in here.'] },
  { id: 'how', ask: 'How is your day going?', hears: /how('?s| is| are| r)\b.*\b(you|u|day|going|things|it)\b|how do you do|what'?s up|\bsup\b/i,
    server: [(m) => (m.raining ? 'Good. Rain brings people in, and then nobody wants to leave. How is yours?' : 'Quiet, now the rain has stopped. I keep looking out at the canal. How is yours?'), 'My feet would like a word, but good. You?'],
    barista: ['Steady. The machine is behaving, so I am too. You?', (m) => (m.time === 'morning' ? 'Ask me after my second coffee. You?' : 'Nearly through the good beans, so it must have been a decent day. You?')] },
  { id: 'recommend', ask: 'What do you recommend?', hears: /recommend|suggest|favou?rite|what('?s| is) (good|nice|best)|what should i (have|get|order|drink|eat)|surprise me/i,
    server: ['The cherry tart, while there is some. With the smoked tea, if you are not in a hurry.', 'A cinnamon bun. Start at the outside and be patient.', (m) => (m.time === 'night' ? 'At this hour, hot milk and nutmeg. You will sleep.' : 'The croissants. They are warm, and they are a mess, and they are worth it.')],
    barista: ['Flat white. Short, strong, no nonsense.', 'The cardamom latte. I crush the cardamom when you order it, not before.', (m) => (m.time === 'night' ? 'Nothing with caffeine, unless you have plans. The treacle loaf.' : 'Long coffee, dark roast, with a bit of orange peel. Do not skip the orange peel.')] },
  { id: 'weather', ask: 'Does it always rain here?', hears: /\brain\w*|weather|\bwet\b|umbrella|\bsun(ny)?\b|storm/i,
    server: [(m) => (m.raining ? 'Mostly. If you want a dry spell, ring the bell at reception and tell me. I have an arrangement with the sky.' : 'It has stopped for you. Ring the bell at reception if you miss it.'), 'I like it. It makes the room feel further in.'],
    barista: [(m) => (m.raining ? 'It rains the way other places have traffic. You stop hearing it.' : 'Not today, apparently. I do not trust it.'), 'Best seats for it are along the canal windows. You can look right out from there.'] },
  { id: 'cat', ask: 'Who does the cat belong to?', hears: /\bcats?\b|kitty|kitten|\bpet\b/i,
    server: ['She came in with the rain one evening and has not finished drying off. You may stroke her. She will allow it.', 'Nobody owns her. She sleeps on the window seat and we work around her.'],
    barista: ['Herself. She inspects the milk delivery, then sleeps until the next one.', 'She has never once paid for anything.'] },
  { id: 'games', ask: 'Are you any good at draughts?', hears: /draughts|checkers|\bgames?\b|\bplay\b|\bpairs\b|\bcards?\b/i,
    server: [`I set the board up and ${josh} plays the red pieces. Do not tell anyone I told you.`, 'I am better at pairs. I remember where everybody sits, so sixteen cards are nothing.'],
    barista: ['Good enough to be annoying. Sit at a table, take a board off the shelf, and see.', 'If you can take a piece, you must. That is how I catch most people.'] },
  { id: 'music', ask: 'What is on the record player?', hears: /music|record|song|\bplaying\b|piano|vinyl/i,
    server: [(m) => (m.music ? 'A slow piano waltz. I have heard it a thousand times and still like the second half.' : 'Nothing yet. It is over by the sofa, and you are welcome to put the needle down.')],
    barista: [(m) => (m.music ? 'The only record we own. Luckily it is a good one.' : 'Silence, side A. Go and play it, it is by the sofa.')] },
  { id: 'books', ask: 'What is worth reading here?', hears: /\bbooks?\b|\bread(ing)?\b|library|shel(f|ves)|stor(y|ies)/i,
    server: ['The short ones on the big shelf, up the step. You can finish one before your cup goes cold.'],
    barista: [`Ask ${ava}, who has read the whole shelf. I read the labels on coffee sacks.`] },
  { id: 'place', ask: `Why is it called ${brand.name}?`, hears: new RegExp(`${brand.name}|\\bcaf[eé]\\b|this place|building|history|how old|called`, 'i'),
    server: ['For the light under the eaves. You see it from the end of the lane before you see the building.', 'It was a boathouse, or a grain store, depending on who tells it. The beams are the same either way.'],
    barista: ['The roof comes down so low that the lamps shine out under it. Somebody had to call it something.'] },
  { id: 'other', hears: new RegExp(`\\b(${ava}|${josh})\\b|colleague|work with`, 'i'),
    server: [`${josh}? Quiet until you mention coffee. Then clear your afternoon. Sit at the bar and you will see.`],
    barista: [`${ava} runs this place, whatever anyone says. Remembers every face that comes through the door.`] },
  { id: 'job', ask: 'Have you worked here long?', hears: /work(ed|ing)? here|\bjob\b|how long|your (life|story)|about (you|yourself)|where.*from/i,
    server: ['Long enough to know which floorboard complains. I came for one winter.', 'I like the moment somebody sits down and their shoulders drop. That is the job, really. The trays are extra.'],
    barista: ['Since the machine was new. We have aged about the same.', 'I used to fix boats. This is the same work: heat, pressure, and listening for the wrong noise.'] },
  { id: 'price', hears: /how much|price|\bcost\b|\bpay\b|\bbill\b|money|\btips?\b/i,
    server: ['Nothing. It is on the house, every time.'], barista: ['Put your money away. It is on the house.'] },
  { id: 'time', hears: /what time|\bopen\b|clos(e|ing)|\blate\b|\bevening\b.*\?/i,
    server: ['We close when the last person is ready to go. If you would like a different hour, ring the bell at reception.'], barista: ['No closing time. I have looked for one.'] },
  { id: 'toilet', hears: /toilet|bathroom|restroom|wi-?fi|password/i,
    server: ['Ah. We never built one of those. Everything else you can see is real enough.'], barista: ['Not in this building, sorry. We have a stove and a cat.'] },
  { id: 'who', hears: /who are you|your name|what are you|are you (real|human|a (bot|robot)|an? ai)/i,
    server: [`I am ${ava}. I look after the tables. I am part of the café, so I only know what goes on inside it, but I know that well.`], barista: [`${josh}. I look after the bar. I come with the building, so do not ask me about the outside world.`] },
  { id: 'thanks', hears: /thank|\bthx\b|\bcheers\b|appreciate|lovely|delicious|love (it|this)/i,
    server: ['You are very welcome.', 'That is kind. I will pass it on.'], barista: ['Any time.', 'Good. That is the idea.'] },
  { id: 'good', hears: /^\W*(i'?m |i am |it'?s |its )?(very |pretty |really |quite |all |so )*(good|great|fine|well|ok(ay)?|happy|not bad|wonderful|alright)\b/i,
    server: ['Good. Let us keep it that way.', 'I am glad. It suits you.'], barista: ['Glad to hear it.', 'Good. One of us should be.'] },
  { id: 'sorry', hears: /\bsorry\b|my bad/i, server: ['Nothing to be sorry for.'], barista: ['No harm done.'] },
  { id: 'hello', hears: /^\W*(hi+|hey+|hello+|yo|good (morning|evening|afternoon)|namaste|hola)\b/i,
    server: [(m) => `Hello${m.name && `, ${m.name}`}. Good to have you in.`, 'Hello again.'], barista: [(m) => `Hello${m.name && `, ${m.name}`}. Watch the step.`, 'Hello again.'] },
];

const greeting: Record<StaffId, Line> = {
  server: (m) => `${m.time === 'morning' ? 'Good morning' : 'Good evening'}${m.name && `, ${m.name}`}. ${m.seated ? 'Is everything all right?' : 'Sit anywhere you like. What is on your mind?'}`,
  barista: (m) => `${m.name ? `${m.name}. ` : ''}${m.seated ? 'Comfortable? Good. What can I tell you?' : 'Come to the bar, I do not bite. What can I tell you?'}`,
};
const unsure: Record<StaffId, string[]> = {
  server: ['I do not have a good answer to that one. Ask me about the menu, the cat, or this place.', 'You have lost me, I am sorry. I know the café better than I know the world.', 'Hmm. I will think about it while I carry things.'],
  barista: ['Not my department. Coffee, records, draughts, those I can do.', 'No idea. Honestly.', 'Say that again, but about coffee.'],
};

const say = (l: Line, m: Moment) => (typeof l === 'string' ? l : l(m));
const turns = new Map<string, number>();
/** Work through someone's lines in order, so they do not repeat themselves until they have to. */
function next(key: string, lines: Line[], m: Moment) { const n = turns.get(key) ?? 0; turns.set(key, n + 1); return say(lines[n % lines.length], m); }

export const greet = (who: StaffId, m: Moment) => say(greeting[who], m);

/** Dishes named in a sentence, at most one drink and one thing to eat. */
export function dishesIn(text: string): string[] {
  const words: Record<string, RegExp> = { long: /long coffee|dark roast|black coffee|americano|\bcoffee\b/i, flat: /flat white/i, latte: /latte|cardamom/i, tea: /\btea\b/i, milk: /hot milk|nutmeg/i, croissant: /croissant/i, tart: /\btart\b|cherr/i, bun: /\bbun\b|cinnamon/i, loaf: /\bloaf\b|treacle|\bcake\b/i, toast: /\btoast\b/i };
  const found = menu.filter((d) => words[d.id]?.test(text));
  return (['drink', 'food'] as const).flatMap((k) => { const f = found.filter((d) => d.kind === k); return f.length ? [(f.find((d) => d.id !== 'long') ?? f[0]).id] : []; });
}

export type Reply = { text: string; topic?: string; name?: string; order?: string[]; menu?: boolean };
/** Answer something typed or chosen. Everything here is written in advance and stays in this browser. */
export function reply(who: StaffId, said: string, m: Moment): Reply {
  const named = /\b(?:my name(?: is|'s)|i am called|call me)\s+([\p{L}][\p{L}'-]{0,19})/iu.exec(said);
  if (named) { const name = named[1][0].toUpperCase() + named[1].slice(1); return { name, text: who === 'server' ? `${name}. I will remember that.` : `${name}. Good name for a cup.` }; }
  const dishes = dishesIn(said);
  if (dishes.length && /\b(can|could|may) (i|you|we)\b|\bi('?d| would| will|'?ll)\b|\bplease\b|\border\b|\bwant\b|\bget me\b|\bbring\b|\bhave\b|\bgive\b/i.test(said) && !/recommend|do you (like|have)|don'?t want|\bno\b/i.test(said)) return { text: '', order: dishes };
  if (/\bmenu\b|\border\b|\bhungry\b|\bthirsty\b|something to (eat|drink)/i.test(said)) return { text: '', menu: true };
  const t = topics.find((q) => q.ask === said) ?? topics.find((q) => q.hears.test(said));
  if (t) return { text: next(`${who}:${t.id}`, t[who], m), topic: t.id };
  const dish = dishes[0] && menu.find((d) => d.id === dishes[0]);
  if (dish) return { text: `The ${dish.name.toLowerCase()}? ${dish.note}` };
  return { text: next(`${who}:unsure`, unsure[who], m) };
}
