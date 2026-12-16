import { useState } from 'react';
import { audio } from '../game/audio';
import { useCareer } from '../game/career';
import { Item, ITEMS, itemTags, lifestyle, resale, ShopKind } from '../sim/shop';

// The hub's Shop tab: where you live, what you drive, who's waiting at home.

const KINDS: { kind: ShopKind; title: string; note: string }[] = [
  { kind: 'house', title: 'Where you live', note: 'Your home sets how much energy comes back each week.' },
  { kind: 'car', title: 'What you drive', note: 'Flash cars build fame, but the gaffer notices.' },
  { kind: 'pet', title: 'Who’s waiting at home', note: 'Each one has a small perk. Keep as many as you like.' },
];

export function ShopTab() {
  const c = useCareer();
  const [msg, setMsg] = useState('');
  const L = lifestyle(c.owned);
  const owns = (i: Item) => (i.kind === 'house' ? c.owned.house === i.id : i.kind === 'car' ? c.owned.car === i.id : c.owned.pets.includes(i.id));
  const current = (k: ShopKind) => ITEMS.find((i) => i.kind === k && owns(i));
  return (
    <div className="hub-panel shop">
      <div className="shop-head">
        <span className="shop-money">£{c.money.toLocaleString()}</span>
        <span className="shop-costs">Costs £{L.weekly.toLocaleString()} a week · wage £{(c.contract?.wage ?? 20).toLocaleString()}</span>
      </div>
      {msg && <div className="shop-msg">{msg}</div>}
      {KINDS.map(({ kind, title, note }) => {
        const cur = current(kind);
        return (
          <section key={kind}>
            <h3>{title}</h3>
            <p className="note">{note}</p>
            {ITEMS.filter((i) => i.kind === kind).map((i) => {
              const owned = owns(i);
              const tradeIn = kind !== 'pet' && cur && !owned ? resale(cur) : 0;
              const cost = Math.max(0, i.price - tradeIn);
              const broke = cost > c.money;
              return (
                <div key={i.id} className={`shop-item ${owned ? 'owned' : ''}`}>
                  <div className="si-text">
                    <div className="si-name">{i.name}</div>
                    <div className="si-blurb">{i.blurb}</div>
                    {itemTags(i).length > 0 && <div className="si-tags">{itemTags(i).join(' · ')}</div>}
                  </div>
                  {owned ? (
                    kind === 'pet' ? (
                      <button
                        className="btn small ghost"
                        onClick={() => {
                          c.sell(i.id);
                          setMsg(`You found the ${i.name.toLowerCase()} a good home (+£${resale(i).toLocaleString()}).`);
                        }}
                      >
                        Rehome
                      </button>
                    ) : (
                      <span className="si-owned">{kind === 'house' ? 'Home' : 'Yours'}</span>
                    )
                  ) : (
                    <button
                      className="btn small go"
                      disabled={broke}
                      onClick={() => {
                        audio.unlock();
                        audio.tick(true);
                        if (c.buy(i.id)) setMsg(kind === 'house' ? `Moved into the ${i.name.toLowerCase()}.` : kind === 'car' ? `New wheels: ${i.name.toLowerCase()}.` : `Welcome home, ${i.name.toLowerCase()}.`);
                      }}
                    >
                      {cost ? `£${cost.toLocaleString()}` : 'Free'}
                      {tradeIn > 0 && <small>after trade-in</small>}
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
