import { clubDef } from '../sim/match';
import { STAT_KEYS, STAT_NAMES, STAT_SHORT, Stats } from '../sim/player';
import { Season, table, zone } from '../sim/season';
import { Crest } from './Crest';

// Shared career widgets: stat bars and the league table.

/** Your four stats as little bars. */
export function StatBars({ stats, compact = false }: { stats: Stats; compact?: boolean }) {
  return (
    <div className={`stat-bars ${compact ? 'compact' : ''}`}>
      {STAT_KEYS.map((k) => (
        <div key={k} className="stat">
          <span className="stat-k">{compact ? STAT_SHORT[k] : STAT_NAMES[k]}</span>
          <span className="stat-track">
            <span className="stat-fill" style={{ width: `${stats[k]}%` }} />
          </span>
          <span className="stat-v">{Math.floor(stats[k])}</span>
        </div>
      ))}
    </div>
  );
}

/** The league table: zones, your club highlighted. */
export function LeagueTable({ season, highlight }: { season: Season; highlight?: string }) {
  const rows = table(season);
  return (
    <table className="league">
      <thead>
        <tr>
          <th>#</th>
          <th className="name">Club</th>
          <th>P</th>
          <th>GD</th>
          <th>Pts</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const d = clubDef(r.name);
          return (
            <tr key={r.name} className={`${zone(season, i + 1)} ${r.club === 0 ? 'you' : ''} ${r.name === highlight ? 'opp' : ''}`}>
              <td>{i + 1}</td>
              <td className="name">
                <Crest club={{ name: r.name, crest: d.crest, colours: [d.primary, d.secondary] }} size={16} />
                <span>{r.name}</span>
              </td>
              <td>{r.p}</td>
              <td>{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</td>
              <td className="pts">{r.pts}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

