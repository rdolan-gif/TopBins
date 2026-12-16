// Event cards between matches (DESIGN.md section 6): a funny situation, two or three choices, clear
// effects and the odd gamble. Some only happen at the pub, some only once you're a pro.

import { rng } from './math';
import type { Stats } from './player';

export interface Effects {
  money?: number;
  energy?: number;
  fame?: number;
  morale?: number;
  trust?: number;
  stats?: Partial<Stats>;
}

export interface Choice {
  label: string;
  effects: Effects;
  text: string; // what happened
  /** A gamble: with this chance it goes the other way instead. */
  risk?: { chance: number; effects: Effects; text: string };
}

export interface EventCard {
  id: string;
  title: string;
  text: string;
  where: 'pub' | 'pro' | 'any';
  needs?: string; // only if you own this (a house, car or pet id)
  choices: Choice[];
}

export const CARDS: EventCard[] = [
  {
    id: 'kebab',
    title: 'Kebab o’clock',
    text: 'It’s 1am, the night before the game. The kebab shop is calling your name. Literally: the owner knows you by now.',
    where: 'any',
    choices: [
      { label: 'Large doner, extra chilli', effects: { morale: 10, energy: -10 }, text: 'Worth it. Mostly.', risk: { chance: 0.3, effects: { morale: -5, energy: -25 }, text: 'Not worth it. You spend the warm-up in the toilets.' } },
      { label: 'Straight to bed', effects: { energy: 10 }, text: 'Eight hours. Who even are you?' },
    ],
  },
  {
    id: 'landlord',
    title: 'The landlord’s offer',
    text: 'Big Dave behind the bar says he’ll put £50 behind the bar for every goal you score this month. He wants you to sign a beer mat to make it official.',
    where: 'pub',
    choices: [
      { label: 'Sign the beer mat', effects: { morale: 8, money: 50 }, text: 'Dave gives you £50 up front "as a gesture". The beer mat goes behind the bar in a frame.' },
      { label: 'Ask for cash instead', effects: { money: 30, morale: -3 }, text: 'Dave grumbles and hands over £30 in coins from the fruit machine.' },
    ],
  },
  {
    id: 'sunday-hangover',
    title: 'Saturday night out',
    text: 'Half the team are going out for the captain’s birthday. The game is at 10:30 tomorrow morning.',
    where: 'pub',
    choices: [
      { label: 'Go, but stay on the lemonade', effects: { morale: 6, energy: -5, fame: 1 }, text: 'You’re the designated driver and everyone loves you for it.' },
      { label: 'Go large', effects: { morale: 12, energy: -25, fame: 2 }, text: 'Legend status in the pub. Your legs have filed a complaint.' },
      { label: 'Stay in', effects: { energy: 10, morale: -4 }, text: 'You watch the group chat explode with photos you’re not in.' },
    ],
  },
  {
    id: 'viral',
    title: 'Viral challenge',
    text: 'Someone wants you to hit the crossbar from the halfway line for a video. "It’ll do numbers," they promise.',
    where: 'any',
    choices: [
      { label: 'Give it a go', effects: { fame: 6, morale: 5 }, text: 'Crossbar. First time. 400,000 views and counting.', risk: { chance: 0.55, effects: { fame: 2, morale: -4 }, text: 'Twenty-three attempts. They post the bloopers instead.' } },
      { label: 'Not today', effects: { energy: 5 }, text: 'You keep your dignity and your hamstrings.' },
    ],
  },
  {
    id: 'boot-deal',
    title: 'A dodgy boot deal',
    text: 'A bloke called Gaz offers you a boot deal with "Nike-ey". The boots are a strong green. The logo is a slightly wrong tick.',
    where: 'any',
    choices: [
      { label: 'Shake on it', effects: { money: 150, fame: -2 }, text: 'Gaz pays in cash. The boots squeak when you run.', risk: { chance: 0.25, effects: { money: -50, fame: -2, morale: -5 }, text: 'Gaz vanishes. So does the \u00a350 "admin fee" you somehow paid him.' } },
      { label: 'Politely decline', effects: { morale: 2 }, text: 'Gaz says you’ll regret it. You won’t.' },
    ],
  },
  {
    id: 'extra-session',
    title: 'The groundsman’s key',
    text: 'The groundsman leaves the gate open after training. The pitch is empty. The balls are out.',
    where: 'any',
    choices: [
      { label: 'Stay behind and practise', effects: { energy: -15, stats: { shooting: 1 } }, text: 'An hour of finishing on your own. The net never lies.' },
      { label: 'Head home', effects: { energy: 5 }, text: 'Feet up. You’ve earned it.' },
    ],
  },
  {
    id: 'feud',
    title: 'Teammate feud',
    text: 'The left-back says your cross last week was "a disgrace" in front of the whole changing room.',
    where: 'any',
    choices: [
      { label: 'Laugh it off', effects: { morale: 2 }, text: 'You buy him a drink. He’s actually alright.' },
      { label: 'Have it out with him', effects: { morale: -6, fame: 1 }, text: 'It gets loud. The manager has to step in. Awkward at the next set piece.' },
      { label: 'Let your feet do the talking', effects: { stats: { passing: 1 }, energy: -10 }, text: 'Extra crossing practice all week. He goes quiet.' },
    ],
  },
  {
    id: 'charity',
    title: 'Charity five-a-side',
    text: 'The local hospice is running a charity five-a-side and wants you to be the star attraction.',
    where: 'any',
    choices: [
      { label: 'Of course', effects: { fame: 4, morale: 6, energy: -10 }, text: 'You nutmeg the mayor. The local paper runs it on page 3.' },
      { label: 'Send a signed shirt', effects: { fame: 1, money: -20 }, text: 'They auction it for £40. Not bad.' },
    ],
  },
  {
    id: 'reality-tv',
    title: 'Reality TV invite',
    text: 'A producer wants you on "Love Pitch", a dating show filmed in a villa. It films during the season.',
    where: 'pro',
    choices: [
      { label: 'Do one episode', effects: { fame: 12, morale: 4, energy: -20 }, text: 'You get coupled up with a dental hygienist from Leeds. The manager is not impressed.', risk: { chance: 0.35, effects: { fame: 8, morale: -10, energy: -20 }, text: 'You’re dumped from the villa in the first episode. The clip goes everywhere.' } },
      { label: 'Focus on football', effects: { morale: 2 }, text: 'Your agent sighs loudly down the phone.' },
    ],
  },
  {
    id: 'derby-nerves',
    title: 'Can’t sleep',
    text: 'You’re lying awake replaying that miss from last week. 3am. 4am.',
    where: 'any',
    choices: [
      { label: 'Watch your best goals', effects: { morale: 8, energy: -5 }, text: 'Turns out you’re quite good, actually.' },
      { label: 'Breathing exercises', effects: { stats: { composure: 1 } }, text: 'In for four, hold for four. You drift off somewhere around the third set.' },
    ],
  },
  {
    id: 'sponsor',
    title: 'Local sponsor',
    text: 'Big Kev’s Tyres wants your face on a billboard by the ring road. The photo shoot is in a tyre warehouse.',
    where: 'pro',
    choices: [
      { label: 'Say cheese', effects: { money: 300, fame: 3 }, text: 'You’re now 4 metres tall next to the Asda roundabout.' },
      { label: 'Hold out for more', effects: { money: 500, fame: 3 }, text: 'Kev caves. You’re the face of winter tyres.', risk: { chance: 0.5, effects: { morale: -3 }, text: 'Kev goes with the goalkeeper instead.' } },
    ],
  },
  {
    id: 'interview',
    title: 'Post-match interview',
    text: 'The local radio station wants a word after the game. The presenter calls you "the lad" four times.',
    where: 'pro',
    choices: [
      { label: 'Give it the full clichés', effects: { fame: 2, morale: 2 }, text: '"We take each game as it comes." Flawless.' },
      { label: 'Say something spicy', effects: { fame: 7, morale: -4 }, text: 'You call the opposition keeper "a garden gnome". It trends locally.' },
    ],
  },
  {
    id: 'mums-roast',
    title: 'Sunday roast',
    text: 'Your mum’s doing a roast and says you look "too skinny for a footballer".',
    where: 'any',
    choices: [
      { label: 'Seconds. And thirds.', effects: { morale: 10, energy: 15 }, text: 'Yorkshire puddings are a performance supplement now.' },
      { label: 'Just the chicken, thanks', effects: { morale: -2, stats: { power: 1 } }, text: 'Your mum looks hurt. Your nutritionist would be proud.' },
    ],
  },
  {
    id: 'scout-rumour',
    title: 'A scout in the stand',
    text: 'Word is there’s a scout watching on Sunday, standing by the burger van in a big coat.',
    where: 'pub',
    choices: [
      { label: 'Extra session to get sharp', effects: { energy: -15, stats: { shooting: 1 }, morale: 4 }, text: 'You’ll be ready. Probably.' },
      { label: 'Act like you don’t care', effects: { morale: 3 }, text: 'You care a lot.' },
    ],
  },
  {
    id: 'car',
    title: 'Car trouble',
    text: 'Your car fails its MOT. The mechanic sucks air through his teeth for a full ten seconds.',
    where: 'any',
    choices: [
      { label: 'Get it fixed', effects: { money: -120 }, text: 'Back on the road. The radio still only gets one station.' },
      { label: 'Bus it for a while', effects: { energy: -10, morale: -2 }, text: 'The 47 is never on time.' },
    ],
  },
  {
    id: 'kids',
    title: 'Kids’ coaching',
    text: 'The under-9s need a coach for an afternoon. They have one ball and a lot of opinions.',
    where: 'any',
    choices: [
      { label: 'Help out', effects: { morale: 8, fame: 2, energy: -10 }, text: 'A seven-year-old tells you your first touch is "rubbish". Fair.' },
      { label: 'Can’t this week', effects: {}, text: 'Maybe next time.' },
    ],
  },
  // Lifestyle: only once you own the thing.
  {
    id: 'parking',
    title: 'The gaffer\u2019s space',
    text: 'You parked the gold supercar in the manager\u2019s space. He\u2019s standing next to it. He\u2019s not saying anything.',
    where: 'pro',
    needs: 'supercar',
    choices: [
      { label: 'Move it, sharpish', effects: { trust: 3, morale: -2 }, text: 'You reverse into a wheelie bin. But he nods.' },
      { label: 'Leave it. It\u2019s a vibe', effects: { fame: 5, trust: -10 }, text: 'A fan\u2019s photo of it goes everywhere. The gaffer has gone very quiet.' },
    ],
  },
  {
    id: 'parrot-live',
    title: 'Parrot on Instagram Live',
    text: 'You went live from the kitchen. The parrot said a word. A bad one. 80,000 people heard it.',
    where: 'any',
    needs: 'parrot',
    choices: [
      { label: 'Post an apology', effects: { fame: -1, morale: -2 }, text: 'Your apology video has the parrot saying it again in the background.' },
      { label: 'Lean into it', effects: { fame: 7, trust: -4 }, text: 'Parrot merch is now available. The club press officer is in tears.' },
    ],
  },
  {
    id: 'dog-boots',
    title: 'The dog ate your boots',
    text: 'Both of them. The left one\u2019s mostly gone. He looks very pleased with himself.',
    where: 'any',
    needs: 'dog',
    choices: [
      { label: 'New pair', effects: { money: -150 }, text: 'Shiny new boots. The dog has his eye on them already.' },
      { label: 'Play in the chewed ones', effects: { morale: -4, fame: 2 }, text: 'The commentators notice. "Is that... teeth marks?"' },
    ],
  },
  {
    id: 'house-party',
    title: 'Party at yours?',
    text: 'The lads have seen the hot tub on your story. They want a party at the mansion. Tonight.',
    where: 'pro',
    needs: 'mansion',
    choices: [
      { label: 'Host it', effects: { morale: 12, energy: -20, trust: -3 }, text: 'Legendary. Someone is still in the hot tub on Monday.' },
      { label: 'Not tonight, lads', effects: { morale: -3, energy: 5 }, text: 'You hear the group chat go quiet.' },
    ],
  },
  {
    id: 'flatmate-band',
    title: 'Band practice',
    text: 'Your flatmate\u2019s band rehearses in the living room on Thursdays. They\u2019re called Offside Trap. They are not good.',
    where: 'any',
    needs: 'flatshare',
    choices: [
      { label: 'Buy earplugs', effects: { money: -15, energy: 5 }, text: 'Bliss. You can still feel the bass in your teeth.' },
      { label: 'Join on tambourine', effects: { morale: 8, energy: -10 }, text: 'You\u2019re in the band now. Your first gig is a Wetherspoons.' },
    ],
  },
  {
    id: 'mums-washing',
    title: 'Mum\u2019s done your washing',
    text: 'She\u2019s washed your lucky socks. And ironed them. And they\u2019re now pink.',
    where: 'any',
    needs: 'mums',
    choices: [
      { label: 'Wear them anyway', effects: { morale: 5, fame: 1 }, text: 'Pink socks are now a thing at your club.' },
      { label: 'It\u2019s time to move out', effects: { morale: -2 }, text: 'You start looking at flats. Mum pretends not to be upset.' },
    ],
  },
];

export const cardById = (id: string) => CARDS.find((c) => c.id === id) ?? null;

/** After a match: about half the time something happens. Never one you've seen in the last few
 * weeks, and only ones that fit where you are. */
export function drawCard(seed: number, pro: boolean, recent: string[], owns: string[] = []): string | null {
  const r = rng(seed * 61 + 5);
  if (r() > 0.55) return null;
  const pool = CARDS.filter((c) => (c.where === 'any' || (c.where === 'pro') === pro) && !recent.includes(c.id) && (!c.needs || owns.includes(c.needs)));
  if (!pool.length) return null;
  return pool[Math.floor(r() * pool.length)].id;
}

/** How a choice turns out (the gamble rolled with this seed). */
export function resolve(choice: Choice, seed: number): { effects: Effects; text: string } {
  if (choice.risk && rng(seed * 89 + 3)() < choice.risk.chance) return choice.risk;
  return { effects: choice.effects, text: choice.text };
}

/** Effects as short labels for the card ("+£50", "−10 energy"). */
export function effectTags(e: Effects): string[] {
  const out: string[] = [];
  const sign = (v: number) => (v > 0 ? '+' : '−');
  if (e.money) out.push(`${sign(e.money)}£${Math.abs(e.money)}`);
  if (e.energy) out.push(`${sign(e.energy)}${Math.abs(e.energy)} energy`);
  if (e.morale) out.push(`${sign(e.morale)}${Math.abs(e.morale)} morale`);
  if (e.fame) out.push(`${sign(e.fame)}${Math.abs(e.fame)} fame`);
  if (e.trust) out.push(`${sign(e.trust)}${Math.abs(e.trust)} manager trust`);
  for (const [k, v] of Object.entries(e.stats ?? {})) if (v) out.push(`${sign(v)}${Math.abs(v)} ${k}`);
  return out;
}
