/** Short original pieces kept on the café shelves. */
export interface Book { title: string; kind: string; spine: string; text: string[] }

export const books: Book[] = [
  { title: 'The Umbrella Ledger', kind: 'A very short story', spine: '#74303a', text: [
    'Every umbrella left behind was written in the ledger: black, wooden handle, Tuesday. Green, one rib bent, the day the trams stopped.',
    'In eleven years only one person came back for theirs. She stood dripping at the counter and described it perfectly, down to the chewed strap.',
    '“You remembered it,” said the keeper, delighted. “No,” she said. “I remembered here. I needed a reason.”',
  ] },
  { title: 'How to Sit by a Window', kind: 'Instructions', spine: '#626b3c', text: [
    'Choose the seat with the worst view of the door. Whoever is coming will manage without being watched for.',
    'Put your cup where the light lands. Pick one raindrop near the top of the glass and follow it down. It will stop. It will join another. It will go faster.',
    'You may now begin whatever you came here to do, or decide that this was it.',
  ] },
  { title: 'Notes on Slow Bread', kind: 'Kitchen notebook', spine: '#b0603c', text: [
    'Flour, water, salt, and the part nobody writes down, which is leaving it alone.',
    'By the second hour the dough looks as if nothing has happened. By the sixth it has doubled, without any help from your worrying.',
    'Bake it dark. Let it cool until it stops crackling. That sound is the loaf finishing its sentence.',
  ] },
  { title: 'Low Water', kind: 'A poem', spine: '#3d524d', text: [
    'The canal gives back the lamps at night, a little bent, a little late.',
    'I lean my elbows on the rail and let my own face wait.',
    'It never comes up quite the same. The water keeps a share. I think that is a decent price for being carried there.',
  ] },
  { title: 'A Field Guide to Strangers', kind: 'Observations', spine: '#c0913f', text: [
    'The Reader has not turned a page in twenty minutes and is extremely happy.',
    'The Early One has arrived before a friend and is practising looking as if they have only just sat down.',
    'The Pair at the long table met when one of them asked for the sugar. That was four winters ago. Neither of them takes sugar.',
  ] },
  { title: 'Letters Not Sent', kind: 'Found in a coat', spine: '#6b4429', text: [
    'I started this at the table near the stove and it is already too warm to be cross with you.',
    'There is a cat here who has the right idea about most things.',
    'If you were across from me I would push the last piece of tart over without saying anything, and you would know what I meant by it.',
  ] },
];
