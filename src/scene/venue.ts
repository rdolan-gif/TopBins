import { useGame } from '../game/store';

/** The training ground (drills), rather than a division's stadium. */
export const TRAINING = -1;

/**
 * Where we are: the division whose ground we're at (0 the park in the pub league .. 4 the top
 * flight), or the training ground. Matches use your division's grounds, practice its level, the
 * hub your club's; the menus show off the big stadium.
 */
export function useVenue(): number {
  return useGame((s) => {
    if ((s.screen === 'play' && s.drill) || s.screen === 'drillEnd') return TRAINING;
    if (s.screen === 'play' && !s.match) return s.league;
    if (['title', 'pubs', 'legacy', 'hall', 'careerEnd'].includes(s.screen)) return 4;
    return s.club.tier;
  });
}
