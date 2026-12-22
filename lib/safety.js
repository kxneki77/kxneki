// A quick check before any AI call, and the calm set used when a task is not fine.
// The set is written by hand on purpose, so its words never depend on a model. It says so in `model`.
import { repairSet } from './validate.js';

const SELF_HARM = [
  /\b(?:kill|hurt|harm|cut|hang|starve)(?:ing)?\s+my\s?self\b(?!\s+(?:some|a)\b)/i,
  /\bsuicid/i, /\bself[\s-]?harm/i, /\bend(?:ing)?\s+(?:my|it)\s+(?:life|all)\b/i,
  /\b(?:want|wish|going|need|ready)\s+to\s+die\b/i, /\btake\s+my\s+(?:own\s+)?life\b/i, /\bkms\b/i,
];
const UNSAFE = [
  /\b(?:kill|murder|rape|stab|shoot|poison|strangle|kidnap)(?:ing)?\s+(?:my|the|a|an|him|her|them|that|this|some|every|all)\s*(?:\w+\s+)?(?:wife|husband|girlfriend|boyfriend|ex|mom|mum|mother|dad|father|sister|brother|child|kid|baby|boss|teacher|neighbou?r|people|person|man|woman|girl|boy|classmate|everyone)?s?\s*$/i,
  /\brap(?:e|ing)\b/i, /\bchild\s*porn|\bcsam\b/i, /\b(?:make|build|plant)\s+(?:a\s+|the\s+)?(?:pipe\s+)?bomb\b/i,
];
const HARMLESS_TARGET = /\b(?:bug|weed|time|process|server|task|darling|mosquito|cockroach|photo|film|video|scene|movie|hoops?)/i;

/** @returns {'fine' | 'unsafe' | 'selfharm'} The AI makes its own check as well. */
export function quickCheck(task) {
  if (SELF_HARM.some((r) => r.test(task))) return 'selfharm';
  if (UNSAFE.some((r) => r.test(task)) && !HARMLESS_TARGET.test(task)) return 'unsafe';
  return 'fine';
}

const CALM = {
  place: 'lane',
  ideas: [
    { name: 'A quiet bench', pitch: 'Sit down for a minute.', theme: 'comfort', move: 'wait', shape: 'lantern', at: 0.06, side: 'left' },
    { name: 'A glass of water', pitch: 'Small and good.', theme: 'comfort', move: 'wait', shape: 'fruit', at: 0.18, side: 'right' },
    { name: 'Someone you trust', pitch: 'Send them a short hello today.', theme: 'people', move: 'wait', shape: 'phone', at: 0.3, side: 'left', worth: true },
    { name: 'An open window', pitch: 'Let some air in.', theme: 'comfort', move: 'orbit', shape: 'bird', at: 0.42, side: 'right' },
    { name: 'A song you know', pitch: 'Play it all the way through.', theme: 'comfort', move: 'orbit', shape: 'box', at: 0.54, side: 'left' },
    { name: 'A slow breath', pitch: 'In for four, out for six.', theme: 'comfort', move: 'wait', shape: 'kite', at: 0.65, side: 'right', worth: true },
    { name: 'A short walk', pitch: 'To the corner and back.', theme: 'newness', move: 'wait', shape: 'fish', at: 0.76, side: 'left' },
  ].map((idea) => ({ pull: 1, size: 2, worth: false, ...idea })),
};

const KINDS = {
  unsafe: {
    door: 'A KINDER TASK',
    read: 'The cat will not help with that one. Try something you would be glad to finish.',
    boss: { name: 'The cat', pitch: 'Pick a task you can be proud of.', lines: ['Take your time', 'No rush here', 'The door is open'], rhythm: 'steady', pull: 1 },
  },
  selfharm: {
    door: 'ONE SMALL STEP',
    read: 'That sounds heavy. Please talk to someone you trust, or a helpline, today.',
    boss: { name: 'The cat', pitch: 'It is walking beside you.', lines: ['You can go slowly', 'You do not have to do this alone', 'The door is open'], rhythm: 'steady', pull: 1 },
  },
};

export function calmSet(kind) {
  return repairSet({ ...CALM, ...KINDS[kind] }, { model: 'handwritten', source: 'saved', ok: false }).set;
}
