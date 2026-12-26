import { describe, expect, it } from 'vitest';
import { dishesIn, greet, reply, topics, type Moment } from '../src/config/talk';

const m: Moment = { time: 'dusk', raining: true, music: false, name: '', seated: true };
describe.each(['server', 'barista'] as const)('talking to the %s', (who) => {
  it('answers every question it offers, on that subject', () => {
    for (const t of topics) { expect(t[who].length).toBeGreaterThan(0); if (t.ask) expect(reply(who, t.ask, m)).toMatchObject({ topic: t.id, text: expect.stringMatching(/\w/) }); }
  });
  it.each([
    ['hi', 'hello'], ['how are you?', 'how'], ["I'm good thanks", 'thanks'], ['pretty good', 'good'], ['not good, bad day', 'sad'], ['what is the cat called', 'cat'],
    ['how much is the tea', 'price'], ['what do you suggest', 'recommend'], ['are you a robot', 'who'], ['do you like the rain', 'weather'], ['ok bye', 'bye'],
  ])('understands "%s"', (said, topic) => { expect(reply(who, said, m).topic).toBe(topic); });
  it('takes an order in plain words', () => {
    expect(reply(who, 'Can I have a flat white and a cherry tart please', m).order).toEqual(['flat', 'tart']);
    expect(reply(who, "I'd like a cinnamon bun", m).order).toEqual(['bun']);
    expect(reply(who, 'can I see the menu', m).menu).toBe(true);
    expect(reply(who, 'I do not want tea, no', m).order).toBeUndefined();
  });
  it('remembers a name', () => { expect(reply(who, 'my name is aavani', m).name).toBe('Aavani'); expect(greet(who, { ...m, name: 'Aavani' })).toContain('Aavani'); });
  it('admits when it has no answer, without repeating itself at once', () => {
    const a = reply(who, 'quantum chromodynamics', m), b = reply(who, 'quantum chromodynamics', m);
    expect(a.topic).toBeUndefined(); expect(a.text).toBeTruthy(); expect(a.text).not.toBe(b.text);
  });
});
it('picks at most one drink and one plate', () => { expect(dishesIn('coffee, latte, toast and croissant')).toHaveLength(2); });
