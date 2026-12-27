export const gestures = ['wave', 'nod', 'laugh', 'clap', 'shrug', 'cheer'] as const;
export type Gesture = (typeof gestures)[number];
export const gestureNames: Record<Gesture, string> = { wave: 'Wave', nod: 'Nod', laugh: 'Laugh', clap: 'Clap', shrug: 'Shrug', cheer: 'Cheer' };
