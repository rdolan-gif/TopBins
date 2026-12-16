// Parody clubs: real-world clubs with a comic twist. Names are puns, colours follow the
// famous kits, crests are simple generic shapes (no copied artwork). See DESIGN.md "Clubs".
// Tier 1 = League Two ... tier 4 = the top flight. The English pyramid only, for now.

import type { Pattern } from '../game/look';

export type CrestShape = 'shield' | 'round' | 'pointed' | 'oval' | 'diamond' | 'ornate';

export interface ClubDef {
  name: string;
  short: string; // 3-letter scoreboard code
  primary: string;
  secondary: string;
  pattern: Pattern;
  shorts: string;
  socks: string;
  crest: CrestShape;
  strength: number; // 0..1 within its tier
  away?: string; // change-strip colour when the home kit clashes
  tier: number; // the division it starts in
}

const W = '#ffffff';
const K = '#1a1a1a';
const NAVY = '#14213d';

type Row = [name: string, short: string, primary: string, secondary: string, pattern: Pattern, shorts: string, socks: string, crest: CrestShape, strength: number, away?: string];
const def = (r: Row): Omit<ClubDef, 'tier'> => ({ name: r[0], short: r[1], primary: r[2], secondary: r[3], pattern: r[4], shorts: r[5], socks: r[6], crest: r[7], strength: r[8], away: r[9] });

/** The English pyramid for now: League Two (1) up to the top flight (4). Europe comes later. */
export const MAX_TIER = 4;
/** Tier 0: the pub league, your prologue season before a League Two club signs you. */
export const PUB_TIER = 0;

const R = '#e0201b';
const tier = (t: number, rows: Row[]) => rows.map((r) => ({ ...def(r), tier: t }));

export const CLUBS: Record<number, ClubDef[]> = {
  // Sunday pub teams: real (and very common) pub names, in whatever kit the landlord could get.
  0: tier(0, [
    ['Red Lion', 'RLI', R, W, 'plain', W, R, 'shield', 0.55, NAVY],
    ['Gardeners Arms', 'GAR', '#1b8a3a', W, 'hoops', W, '#1b8a3a', 'round', 0.45, '#ffd400'],
    ['Royal Oak', 'ROK', '#145a32', '#d9a441', 'plain', '#145a32', '#d9a441', 'ornate', 0.6, W],
    ['White Hart', 'WHH', W, NAVY, 'band', NAVY, W, 'shield', 0.5, NAVY],
    ['Crown & Anchor', 'CAN', NAVY, '#d9a441', 'sash', NAVY, NAVY, 'ornate', 0.52, W],
    ['Kings Head', 'KHD', '#5b2a86', W, 'plain', W, '#5b2a86', 'shield', 0.48, '#ffd400'],
    ['The Plough', 'PLO', '#ff7a00', K, 'plain', K, '#ff7a00', 'round', 0.4, W],
    ['Black Horse', 'BHO', K, W, 'sleeves', K, K, 'shield', 0.58, '#ffd400'],
    ['Rose & Crown', 'RCR', '#e8457a', W, 'plain', W, '#e8457a', 'round', 0.42, NAVY],
    ['The Swan', 'SWN', W, '#6cabdd', 'sleeves', W, W, 'oval', 0.38, '#6cabdd'],
    ['The Bell', 'BEL', '#ffcc00', K, 'band', K, '#ffcc00', 'round', 0.46, K],
    ['Wheatsheaf', 'WHE', '#e0a526', '#1b8a3a', 'stripes', '#1b8a3a', '#e0a526', 'shield', 0.44, W],
    ['Fox & Hounds', 'FOX', '#e8641b', W, 'halves', W, '#e8641b', 'round', 0.5, NAVY],
    ['Queens Head', 'QHD', '#6a2c91', '#d9a441', 'sash', '#6a2c91', '#6a2c91', 'ornate', 0.54, W],
    ['Coach & Horses', 'COH', '#7a1f3d', '#95bfe5', 'sleeves', W, '#7a1f3d', 'shield', 0.47, W],
    ['The Railway', 'RAI', NAVY, R, 'hoops', NAVY, R, 'round', 0.43, '#ffd400'],
    ['Nags Head', 'NAG', '#7a4b22', W, 'plain', W, '#7a4b22', 'shield', 0.36, '#ffd400'],
    ['The Anchor', 'ANC', '#6cabdd', NAVY, 'plain', NAVY, '#6cabdd', 'round', 0.41, NAVY],
    ['Cricketers Arms', 'CRI', W, '#1b8a3a', 'band', W, '#1b8a3a', 'shield', 0.49, '#1b8a3a'],
    ['Golden Lion', 'GLI', '#d9a441', R, 'plain', R, '#d9a441', 'oval', 0.56, R],
  ]),
  4: tier(4, [
    ['Arsenull', 'ARS', '#ef0107', W, 'sleeves', W, '#ef0107', 'shield', 0.92, '#ffd400'],
    ['Aston Vanilla', 'AVL', '#670e36', '#95bfe5', 'sleeves', W, '#670e36', 'shield', 0.74, W],
    ['AFC Burnmouth', 'BOU', '#da291c', K, 'stripes', K, K, 'round', 0.6, W],
    ['Brentfraud', 'BRE', '#e30613', W, 'stripes', K, '#e30613', 'round', 0.56, '#ffd400'],
    ['Frighton & Hove Albino', 'BHA', '#0057b8', W, 'stripes', '#0057b8', W, 'round', 0.62, '#ffd400'],
    ['Burntley', 'BUR', '#6c1d45', '#99d6ea', 'sleeves', W, '#6c1d45', 'shield', 0.36, W],
    ['Chelsea Buns', 'CHE', '#034694', W, 'plain', '#034694', W, 'round', 0.8, '#ffd400'],
    ['Crystal Malice', 'CRY', '#1b458f', '#c4122e', 'stripes', '#1b458f', '#1b458f', 'ornate', 0.58, W],
    ['Neverton', 'EVE', '#003399', W, 'plain', W, W, 'shield', 0.5, '#ff7a00'],
    ['Foolham', 'FUL', W, K, 'plain', K, W, 'shield', 0.52, '#c8102e'],
    ['Leeds Unintended', 'LEE', W, '#1d428a', 'plain', W, W, 'shield', 0.44, '#ffcd00'],
    ['Liverpoor', 'LIV', '#c8102e', W, 'plain', '#c8102e', '#c8102e', 'shield', 0.9, W],
    ['Manchester Pity', 'MCI', '#6cabdd', W, 'plain', W, '#6cabdd', 'round', 0.94, NAVY],
    ['Manchester Hasbeens', 'MUN', '#da291c', W, 'plain', W, K, 'shield', 0.7, W],
    ['Newcastle Untied', 'NEW', K, W, 'stripes', K, K, 'round', 0.78, '#6cabdd'],
    ['Nottingham Forgot', 'NFO', '#dd0000', W, 'plain', W, '#dd0000', 'round', 0.64, W],
    ['Thunderland', 'SUN', '#eb172b', W, 'stripes', K, '#eb172b', 'round', 0.4, NAVY],
    ['Tottenham Notspur', 'TOT', W, NAVY, 'plain', NAVY, W, 'oval', 0.68, NAVY],
    ['West Spam United', 'WHU', '#7a263a', '#1bb1e7', 'sleeves', W, W, 'shield', 0.5, W],
    ['Wolverhampton Wonderers', 'WOL', '#fdb913', K, 'plain', K, '#fdb913', 'shield', 0.4, K],
  ]),
  3: tier(3, [
    ['Brummingham City', 'BIR', '#0033cc', W, 'plain', W, W, 'round', 0.7, '#ff3d6e'],
    ['Backburn Rovers', 'BLB', '#009ee0', W, 'halves', W, '#009ee0', 'shield', 0.5, '#ff7a00'],
    ['Bristle City', 'BRI', R, W, 'plain', W, R, 'round', 0.56, NAVY],
    ['Charlatan Athletic', 'CHA', '#e2231a', W, 'plain', W, '#e2231a', 'round', 0.42, NAVY],
    ['Coventry Kitty', 'COV', '#59cbe8', W, 'plain', '#59cbe8', '#59cbe8', 'round', 0.72, NAVY],
    ['Derby Country', 'DER', W, K, 'plain', K, W, 'round', 0.48, '#6cabdd'],
    ['Dull City', 'HUL', '#f5a12d', K, 'stripes', K, K, 'round', 0.48, W],
    ['Ipswich Clown', 'IPS', '#3a64a3', W, 'plain', W, '#3a64a3', 'round', 0.7, '#c8102e'],
    ['Leicester Citrus', 'LEI', '#003090', '#fdbe11', 'plain', W, '#003090', 'round', 0.66, W],
    ['Middlesbore', 'MID', '#e30613', W, 'plain', W, '#e30613', 'round', 0.64, NAVY],
    ['Millstall', 'MIL', NAVY, W, 'plain', W, NAVY, 'shield', 0.55, W],
    ['Norwich Twitty', 'NOR', '#fff200', '#00a650', 'plain', '#00a650', '#fff200', 'round', 0.56, '#00a650'],
    ['Oxford Unready', 'OXF', '#ffd500', NAVY, 'plain', NAVY, NAVY, 'round', 0.38, NAVY],
    ['Pompous FC', 'POM', '#001489', '#d71920', 'plain', W, '#d71920', 'round', 0.44, W],
    ['Preston No-End', 'PNE', W, NAVY, 'plain', NAVY, W, 'round', 0.55, '#6cabdd'],
    ['Queens Park Strangers', 'QPR', '#1d5ba4', W, 'hoops', W, W, 'round', 0.46, '#c8102e'],
    ['Sheffield Unpaid', 'SHU', '#ee2737', W, 'stripes', K, K, 'shield', 0.6, '#ffd400'],
    ['Sheffield Wetday', 'SHW', '#4a7ebb', W, 'stripes', NAVY, W, 'shield', 0.34, '#ffd400'],
    ['Southampoon', 'SOU', '#d71920', W, 'stripes', K, W, 'shield', 0.68, '#ffd400'],
    ['Joke City', 'STK', '#e03a3e', W, 'stripes', W, W, 'round', 0.54, NAVY],
    ['Swanseasick', 'SWA', W, K, 'plain', W, W, 'round', 0.52, '#ff7a00'],
    ['Whatford', 'WAT', '#fbee23', '#ed2127', 'plain', K, K, 'shield', 0.55, '#ed2127'],
    ['West Bromance Albion', 'WBA', '#122f67', W, 'stripes', W, W, 'shield', 0.6, '#ffd400'],
    ['Wrexhollywood', 'WRX', '#d71920', W, 'plain', W, '#d71920', 'round', 0.62, '#ffd400'],
  ]),
  2: tier(2, [
    ['AFC Wombledon', 'WOM', '#1e3c87', '#ffd400', 'plain', '#1e3c87', '#1e3c87', 'round', 0.4, '#ffd400'],
    ['Barmsley', 'BAR', '#d71920', W, 'plain', W, '#d71920', 'round', 0.5, NAVY],
    ['Blackpoolish', 'BLP', '#f68712', W, 'plain', W, '#f68712', 'shield', 0.5, W],
    ['Bolton Wanderless', 'BOL', W, NAVY, 'plain', NAVY, W, 'round', 0.62, '#c8102e'],
    ['Badford City', 'BRA', '#8a1538', '#f9a01b', 'stripes', K, K, 'round', 0.56, W],
    ['Burpton Albion', 'BRT', '#fdb913', K, 'plain', K, '#fdb913', 'round', 0.36, W],
    ['Cardiff Gritty', 'CAR', '#0070b5', W, 'plain', W, '#0070b5', 'round', 0.62, '#ffd400'],
    ['Donkeycaster Rovers', 'DON', '#e2231a', W, 'hoops', K, '#e2231a', 'round', 0.5, '#ffd400'],
    ['Exetired City', 'EXE', '#d71920', W, 'stripes', K, W, 'round', 0.4, '#6cabdd'],
    ['Huddersfailed Town', 'HUD', '#0e63ad', W, 'stripes', W, W, 'shield', 0.6, '#ffd400'],
    ['Leyton Disorient', 'LEY', '#ed1c24', W, 'plain', W, '#ed1c24', 'round', 0.48, NAVY],
    ['Lincoln Witty', 'LIN', '#d71920', W, 'stripes', K, '#d71920', 'round', 0.52, '#ffd400'],
    ['Luton Frown', 'LUT', '#f78f1e', NAVY, 'plain', NAVY, '#f78f1e', 'round', 0.62, W],
    ['Mansfield Gown', 'MNS', '#f5b31a', '#1d4fa0', 'plain', '#1d4fa0', '#f5b31a', 'round', 0.44, W],
    ['Snoozehampton Town', 'NTH', '#7a1f3d', W, 'plain', W, '#7a1f3d', 'shield', 0.42, W],
    ['Peterborrow United', 'PET', '#0057b8', W, 'plain', W, '#0057b8', 'round', 0.54, '#c8102e'],
    ['Plymouth Oddgyle', 'PLY', '#00543c', W, 'plain', '#00543c', '#00543c', 'shield', 0.56, W],
    ['Port Fail', 'PVA', W, K, 'plain', K, W, 'round', 0.44, '#ffd400'],
    ['Dreading FC', 'REA', '#1d4fa0', W, 'hoops', W, W, 'round', 0.54, '#ff7a00'],
    ['Rotherhamster United', 'ROT', '#ed1c24', W, 'sleeves', W, '#ed1c24', 'round', 0.48, '#6cabdd'],
    ['Stevenaverage', 'STE', '#e2231a', W, 'plain', W, W, 'round', 0.44, NAVY],
    ['Stockpot County', 'SPC', '#1b3f94', W, 'plain', W, W, 'round', 0.6, '#ffd400'],
    ['Wigan Pathetic', 'WIG', '#1d4fa0', W, 'stripes', '#1d4fa0', W, 'round', 0.5, '#ff7a00'],
    ['Wycombe Wanderlust', 'WYC', '#1b2f6e', '#6ab4e8', 'halves', NAVY, NAVY, 'round', 0.54, W],
  ]),
  1: tier(1, [
    ['Accrington Stanley Who?', 'ACC', '#b5121b', W, 'plain', W, '#b5121b', 'round', 0.42, '#6cabdd'],
    ['Barnet Fair', 'BNT', '#f6a21e', K, 'plain', K, '#f6a21e', 'round', 0.5, W],
    ['Wheelbarrow AFC', 'BRW', '#0070c0', W, 'plain', W, W, 'round', 0.42, '#ffd400'],
    ['Bristol Rollovers', 'BRR', '#1d4fa0', W, 'halves', W, '#1d4fa0', 'round', 0.6, '#ffd400'],
    ['Bromley Broccoli', 'BRM', W, K, 'plain', K, W, 'round', 0.52, '#00843d'],
    ['Cambridge Untidy', 'CAM', '#f5a12d', K, 'plain', K, '#f5a12d', 'round', 0.54, W],
    ['Cheltenham Twee', 'CHL', '#d71920', W, 'plain', W, '#d71920', 'round', 0.42, NAVY],
    ['Chesterfield Spireless', 'CHF', '#0055a5', W, 'plain', W, '#0055a5', 'pointed', 0.6, '#ffd400'],
    ['Coldchester United', 'COL', '#1d4fa0', W, 'stripes', W, W, 'round', 0.5, '#ff7a00'],
    ['Creepy Crawley Town', 'CRW', '#d71920', W, 'plain', '#d71920', '#d71920', 'round', 0.44, W],
    ['Crewe Alexandrama', 'CRE', '#e2231a', W, 'plain', W, '#e2231a', 'round', 0.46, NAVY],
    ['Fleetwood Mac Town', 'FLE', '#d71920', W, 'sleeves', W, '#d71920', 'round', 0.48, NAVY],
    ['Grillingham', 'GIL', '#0047ab', W, 'plain', W, '#0047ab', 'round', 0.5, '#ff7a00'],
    ['Grimsby Frown', 'GRF', K, W, 'stripes', K, '#c8102e', 'round', 0.56, '#ffd400'],
    ['Harrowgate Town', 'HAR', '#ffd200', K, 'plain', K, '#ffd200', 'round', 0.38, K],
    ['MK Cons', 'MKD', W, '#e2b007', 'band', W, W, 'round', 0.6, '#c8102e'],
    ['Newport Countless', 'NPT', '#f5a12d', K, 'band', K, '#f5a12d', 'round', 0.42, '#6cabdd'],
    ['Notts Bounty', 'NCO', K, W, 'stripes', K, K, 'oval', 0.58, '#ffd400'],
    ['Oldham Arthritic', 'OLA', '#1c4b9a', W, 'plain', '#1c4b9a', '#1c4b9a', 'round', 0.5, '#ffd400'],
    ['Salford Celebrity', 'SAL', '#d71920', W, 'plain', W, '#d71920', 'round', 0.6, NAVY],
    ['Shrewdsbury Town', 'SHR', '#00539f', '#f5b31a', 'plain', '#00539f', '#00539f', 'round', 0.4, '#f5b31a'],
    ['Swindlin Town', 'SWI', '#dc161b', W, 'plain', W, '#dc161b', 'round', 0.48, W],
    ['Tranmere Ravers', 'TRA', W, '#1d4fa0', 'plain', W, W, 'round', 0.48, '#1d4fa0'],
    ['Walsalsa', 'WAL', '#d71920', W, 'plain', W, '#d71920', 'round', 0.52, NAVY],
  ]),
};

/** A club's strength in a given division: promoted sides struggle, relegated ones are strong. */
export const strengthIn = (d: ClubDef, t: number) => Math.max(0.08, Math.min(1, d.strength - 0.25 * (t - d.tier)));

/** Rough perceptual distance between two hex colours (0..~765). */
export function colourDist(a: string, b: string) {
  const p = (h: string) => {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [r1, g1, b1] = p(a);
  const [r2, g2, b2] = p(b);
  const rm = (r1 + r2) / 2;
  return Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2) / 3;
}
