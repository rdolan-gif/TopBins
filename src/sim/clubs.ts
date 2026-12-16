// Parody clubs: real-world clubs with a comic twist. Names are puns, colours follow the
// famous kits, crests are simple generic shapes (no copied artwork). See DESIGN.md "Clubs".
// Tier 1 = Sunday League ... tier 5 = Top Flight.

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
}

const W = '#ffffff';
const K = '#1a1a1a';
const NAVY = '#14213d';

type Row = [name: string, short: string, primary: string, secondary: string, pattern: Pattern, shorts: string, socks: string, crest: CrestShape, strength: number, away?: string];
const def = (r: Row): ClubDef => ({ name: r[0], short: r[1], primary: r[2], secondary: r[3], pattern: r[4], shorts: r[5], socks: r[6], crest: r[7], strength: r[8], away: r[9] });

export const CLUBS: Record<number, ClubDef[]> = {
  5: (
    [
      ['Manchester Hasbeens', 'MHB', '#da291c', W, 'plain', W, K, 'shield', 0.62, W],
      ['Manchester Pity', 'MPC', '#6cabdd', W, 'plain', W, '#6cabdd', 'round', 0.95, NAVY],
      ['Liverpoor', 'LVP', '#c8102e', W, 'plain', '#c8102e', '#c8102e', 'shield', 0.92, W],
      ['Arsenull', 'ARS', '#ef0107', W, 'sleeves', W, '#ef0107', 'shield', 0.9, '#ffd400'],
      ['Chelsea Buns', 'CHB', '#034694', W, 'plain', '#034694', W, 'round', 0.72, '#ffd400'],
      ['Tottenham Notspur', 'TNS', W, NAVY, 'plain', NAVY, W, 'oval', 0.66, NAVY],
      ['Newcastle Untied', 'NCU', K, W, 'stripes', K, K, 'round', 0.76, '#6cabdd'],
      ['Aston Vanilla', 'AVL', '#670e36', '#95bfe5', 'sleeves', W, '#670e36', 'shield', 0.74, W],
      ['West Spam United', 'WSU', '#7a263a', '#1bb1e7', 'sleeves', W, W, 'shield', 0.46, W],
      ['Neverton', 'NEV', '#003399', W, 'plain', W, W, 'shield', 0.42, '#ff7a00'],
      ['Frighton & Hove Albino', 'FHA', '#0057b8', W, 'stripes', '#0057b8', W, 'round', 0.58, '#ffd400'],
      ['Wolverhampton Wonderers', 'WOL', '#fdb913', K, 'plain', K, '#fdb913', 'shield', 0.42, K],
      ['Nottingham Forgot', 'NFO', '#dd0000', W, 'plain', W, '#dd0000', 'round', 0.56, W],
      ['Crystal Malice', 'CRY', '#1b458f', '#c4122e', 'stripes', '#1b458f', '#1b458f', 'ornate', 0.44, W],
      ['Foolham', 'FUL', W, K, 'plain', K, W, 'shield', 0.46, '#c8102e'],
      ['Brentfraud', 'BRE', '#e30613', W, 'stripes', K, '#e30613', 'round', 0.48, '#ffd400'],
      ['AFC Burnmouth', 'BOU', '#da291c', K, 'stripes', K, K, 'round', 0.45, W],
    ] as Row[]
  ).map(def),
  4: (
    [
      ['Leeds Unintended', 'LEE', W, '#1d428a', 'plain', W, W, 'shield', 0.8, '#ffcd00'],
      ['Thunderland', 'THU', '#eb172b', W, 'stripes', K, '#eb172b', 'round', 0.66, NAVY],
      ['Sheffield Wetday', 'SHW', '#4a7ebb', W, 'stripes', '#1d1d3a', W, 'shield', 0.42, '#ffd400'],
      ['Sheffield Unpaid', 'SHU', '#ee2737', W, 'stripes', K, K, 'shield', 0.56, '#ffd400'],
      ['Leicester Citrus', 'LEI', '#003090', '#fdbe11', 'plain', W, '#003090', 'round', 0.85, W],
      ['Southampoon', 'SOU', '#d71920', W, 'stripes', K, W, 'shield', 0.7, '#ffd400'],
      ['Derby Country', 'DER', W, K, 'plain', K, W, 'round', 0.5, '#6cabdd'],
      ['Joke City', 'JOK', '#e03a3e', W, 'stripes', W, W, 'round', 0.46, NAVY],
      ['Whatford', 'WHA', '#fbee23', '#ed2127', 'plain', K, K, 'shield', 0.7, '#ed2127'],
      ['Queens Park Strangers', 'QPS', '#1d5ba4', W, 'hoops', W, W, 'round', 0.42, '#c8102e'],
      ['West Bromance Albion', 'WBA', '#122f67', W, 'stripes', W, W, 'shield', 0.56, '#ffd400'],
      ['Backburn Rovers', 'BBR', '#009ee0', W, 'halves', W, '#009ee0', 'shield', 0.5, '#ff7a00'],
      ['Norwich Twitty', 'NOR', '#fff200', '#00a650', 'plain', '#00a650', '#fff200', 'round', 0.62, '#00a650'],
      ['Dull City', 'DUL', '#f5a12d', K, 'stripes', K, K, 'round', 0.42, W],
      ['Burntley', 'BUR', '#6c1d45', '#99d6ea', 'sleeves', W, '#6c1d45', 'shield', 0.76, W],
      ['Ipswich Clown', 'IPS', '#3a64a3', W, 'plain', W, '#3a64a3', 'round', 0.64, '#c8102e'],
      ['Coventry Kitty', 'COV', '#59cbe8', W, 'plain', '#59cbe8', '#59cbe8', 'round', 0.56, NAVY],
      ['Brummingham City', 'BRC', '#0033cc', W, 'plain', W, W, 'round', 0.5, '#ff3d6e'],
      ['Millstall', 'MIL', NAVY, W, 'plain', W, NAVY, 'shield', 0.46, W],
    ] as Row[]
  ).map(def),
  3: (
    [
      ['Pompous FC', 'POM', '#001489', '#d71920', 'plain', W, '#d71920', 'round', 0.62, W],
      ['Charlatan Athletic', 'CHA', '#e2231a', W, 'plain', W, '#e2231a', 'round', 0.56, NAVY],
      ['Bolton Wanderless', 'BOL', W, NAVY, 'plain', NAVY, W, 'round', 0.66, '#c8102e'],
      ['Plymouth Oddgyle', 'PLY', '#00543c', W, 'plain', '#00543c', '#00543c', 'shield', 0.52, W],
      ['Oxford Unready', 'OXF', '#ffd500', NAVY, 'plain', NAVY, NAVY, 'round', 0.52, NAVY],
      ['Blackpoolish', 'BLP', '#f68712', W, 'plain', W, '#f68712', 'shield', 0.46, W],
      ['Huddersfailed Town', 'HUD', '#0e63ad', W, 'stripes', W, W, 'shield', 0.56, '#ffd400'],
      ['Rotherhamster United', 'ROT', '#ed1c24', W, 'sleeves', W, '#ed1c24', 'round', 0.42, '#6cabdd'],
      ['Donkeycaster Rovers', 'DON', '#e2231a', W, 'hoops', K, '#e2231a', 'round', 0.42, '#ffd400'],
      ['Peterborrow United', 'PET', '#0057b8', W, 'plain', W, '#0057b8', 'round', 0.52, '#c8102e'],
      ['Swindlin Town', 'SWI', '#dc161b', W, 'plain', W, '#dc161b', 'round', 0.46, W],
    ] as Row[]
  ).map(def),
  2: (
    [
      ['Bognor Regret', 'BOG', W, '#00843d', 'band', '#00843d', W, 'shield', 0.42, '#00843d'],
      ['Dagenham & Dead Fridge', 'DAG', '#e2231a', '#1d4fa0', 'band', '#1d4fa0', '#e2231a', 'shield', 0.56, W],
      ['Wrexhollywood', 'WRX', '#d71920', W, 'plain', W, '#d71920', 'round', 0.82, '#ffd400'],
      ['Accrington Stanley Who?', 'ASW', '#b5121b', W, 'plain', W, '#b5121b', 'round', 0.5, '#6cabdd'],
      ['Grimsby Frown', 'GRF', K, W, 'stripes', K, '#c8102e', 'round', 0.52, '#ffd400'],
      ['Yawnvil Town', 'YAW', '#00843d', W, 'hoops', W, '#00843d', 'shield', 0.46, '#ffd400'],
      ['Torquay Unruly', 'TOR', '#ffde00', '#0055a5', 'plain', '#0055a5', '#ffde00', 'round', 0.46, '#0055a5'],
      ['Maidstone Unhinged', 'MAI', '#f1b434', K, 'plain', K, '#f1b434', 'shield', 0.52, K],
      ['Aldershoddy', 'ALS', '#ed1c24', '#0055a5', 'band', W, '#ed1c24', 'round', 0.42, W],
      ['Chesterfield Spireless', 'CHS', '#0055a5', W, 'plain', W, '#0055a5', 'pointed', 0.56, '#ffd400'],
    ] as Row[]
  ).map(def),
  1: (
    [
      ['Real Ale Madrid', 'RAM', W, '#febe10', 'plain', W, W, 'ornate', 0.62, '#6a2c91'],
      ['Inter Yer Nan', 'IYN', '#0068a8', K, 'stripes', K, K, 'round', 0.56, W],
      ['Bayer Neverlusen', 'BNL', '#e32221', K, 'halves', K, '#e32221', 'round', 0.5, W],
      ['Lokomotiv Lager', 'LOK', '#00843d', '#e32221', 'band', W, '#00843d', 'diamond', 0.46, W],
      ['Dynamo Kev', 'DYK', W, '#0055a5', 'band', W, W, 'diamond', 0.42, '#0055a5'],
      ['Borussia Teeth', 'BOT', '#fde100', K, 'band', K, '#fde100', 'round', 0.62, K],
      ['Athletico Lardrid', 'ATL', '#cb3524', W, 'stripes', '#1d4fa0', '#cb3524', 'pointed', 0.56, '#1d4fa0'],
      ['AFC Hangover', 'AFH', '#6a2c91', W, 'plain', W, '#6a2c91', 'round', 0.36, W],
      ['Dog & Duck FC', 'DDF', '#7a1f3d', '#d9a441', 'sleeves', W, '#7a1f3d', 'shield', 0.42, W],
      ['Kebab Rangers', 'KBR', '#0055aa', W, 'plain', W, K, 'round', 0.52, '#ff7a00'],
      ['Paris St Germs', 'PSG', NAVY, '#da291c', 'band', NAVY, NAVY, 'oval', 0.58, W],
    ] as Row[]
  ).map(def),
};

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
