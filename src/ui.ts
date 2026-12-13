// The HTML overlay: top bar (money, fuel, cargo), the harbor market panel and short messages.
import { GOODS, HARBORS, QUESTS } from './data';
import {
  GameState,
  buy,
  buyPrice,
  buyUpgrade,
  cargoCount,
  cargoMax,
  fuelMax,
  nextUpgrade,
  UpgradeKind,
  refuel,
  refuelCost,
  sell,
  sellPrice,
} from './state';

const $ = (id: string) => document.getElementById(id)!;

// Messages queue up so one never hides another (e.g. finding a ship, then being towed home).
const toastQueue: string[] = [];
let toastBusy = false;
export function toast(message: string) {
  if (toastQueue.includes(message) || (toastBusy && $('toast').textContent === message)) return;
  toastQueue.push(message);
  if (!toastBusy) nextToast();
}
function nextToast() {
  const el = $('toast');
  const message = toastQueue.shift();
  if (message === undefined) {
    toastBusy = false;
    el.classList.add('hidden');
    return;
  }
  toastBusy = true;
  el.textContent = message;
  el.classList.remove('hidden');
  window.setTimeout(nextToast, toastQueue.length > 0 ? 2200 : 2800);
}

export function updateHud(s: GameState) {
  $('hud-money').textContent = `$${Math.floor(s.money)}`;
  ($('hud-fuel') as HTMLElement).style.width = `${(s.fuel / fuelMax(s)) * 100}%`;
  $('hud-cargo').textContent = `Hold ${cargoCount(s)}/${cargoMax(s)}`;
  updateQuestBar(s);
}

function updateQuestBar(s: GameState) {
  const bar = $('quest');
  const q = QUESTS.find((x) => x.id === s.activeQuest);
  bar.classList.toggle('hidden', !q);
  if (q) bar.innerHTML = `<b>Searching for ${q.ship}</b> ($${q.reward} reward)<br>${q.hints.join(' ')}`;
}

export interface HarborCallbacks {
  onChange: () => void; // something was bought, sold or refuelled
  onDepart: () => void;
  onReset: () => void;
}

export function showHarbor(s: GameState, harborId: string, cb: HarborCallbacks) {
  const h = HARBORS.find((x) => x.id === harborId)!;
  $('harbor-name').textContent = h.name;
  $('harbor-blurb').textContent = h.blurb;
  const unknownTarget = h.rumor && HARBORS.some((x) => !s.known.includes(x.id));
  $('harbor-rumor').textContent = unknownTarget ? h.rumor! : '';

  const render = () => {
    const body = $('market');
    body.innerHTML = '';
    for (const g of GOODS) {
      const base = h.basePrices[g.id];
      const sp = sellPrice(s, h.id, g.id);
      const bp = buyPrice(s, h.id, g.id);
      const tr = document.createElement('tr');
      const cls = sp < base * 0.95 ? 'cheap' : sp > base * 1.05 ? 'dear' : '';
      tr.innerHTML = `<td>${g.name}</td><td>$${bp}</td><td class="${cls}">$${sp}</td><td>${s.cargo[g.id]}</td><td></td>`;
      const cell = tr.lastElementChild!;
      const bBuy = document.createElement('button');
      bBuy.textContent = 'Buy';
      bBuy.disabled = s.money < bp || cargoCount(s) >= cargoMax(s);
      bBuy.onclick = () => act(buy(s, h.id, g.id));
      const bSell = document.createElement('button');
      bSell.textContent = 'Sell';
      bSell.disabled = s.cargo[g.id] <= 0;
      bSell.onclick = () => act(sell(s, h.id, g.id));
      cell.append(bBuy, bSell);
      body.append(tr);
    }
    const rb = $('btn-refuel') as HTMLButtonElement;
    const cost = refuelCost(s);
    rb.textContent = cost > 0 ? `Refuel ($${cost})` : 'Tank full';
    rb.disabled = cost === 0 || s.money < 1;

    renderNotices();

    const hangar = $('hangar');
    hangar.classList.toggle('hidden', !h.hangar);
    if (h.hangar) {
      const list = $('hangar-list');
      list.innerHTML = '';
      const kinds: [UpgradeKind, string][] = [
        ['tank', `Fuel tank (range ${Math.round(fuelMax(s) * 22)})`],
        ['hold', `Cargo hold (${cargoMax(s)} crates)`],
      ];
      for (const [kind, label] of kinds) {
        const next = nextUpgrade(s, kind);
        const row = document.createElement('div');
        row.className = 'hangar-row';
        row.innerHTML = `<span>${label}</span>`;
        const b = document.createElement('button');
        if (next) {
          b.textContent = `${next.name}: $${next.cost}`;
          b.disabled = s.money < next.cost;
          b.onclick = () => act(buyUpgrade(s, kind));
        } else {
          b.textContent = 'Fully upgraded';
          b.disabled = true;
        }
        row.append(b);
        list.append(row);
      }
    }
  };

  const renderNotices = () => {
    const box = $('notices');
    box.innerHTML = '';
    const active = QUESTS.find((q) => q.id === s.activeQuest);
    const offered = QUESTS.filter((q) => q.offeredAt === h.id && !s.doneQuests.includes(q.id) && q.id !== s.activeQuest);
    if (!active && offered.length === 0) {
      box.innerHTML = '<p class="muted">No missing ships reported here.</p>';
      return;
    }
    if (active) {
      const div = document.createElement('div');
      div.className = 'notice';
      div.innerHTML = `<b>Searching for ${active.ship}</b> ($${active.reward})<br>${active.hints.join(' ')}`;
      const b = document.createElement('button');
      b.textContent = 'Give up the search';
      b.onclick = () => {
        s.activeQuest = null;
        act(null);
      };
      div.append(b);
      box.append(div);
    }
    for (const q of offered) {
      const div = document.createElement('div');
      div.className = 'notice';
      div.innerHTML = `<b>Missing: ${q.ship}</b> ($${q.reward} reward)<br>${q.hints[0]}`;
      const b = document.createElement('button');
      b.textContent = active ? 'Finish your current search first' : 'Join the search';
      b.disabled = !!active;
      b.onclick = () => {
        s.activeQuest = q.id;
        act(null);
      };
      div.append(b);
      box.append(div);
    }
  };

  const act = (err: string | null) => {
    if (err) toast(err);
    cb.onChange();
    render();
  };

  ($('btn-refuel') as HTMLButtonElement).onclick = () => act(refuel(s));
  ($('btn-depart') as HTMLButtonElement).onclick = () => cb.onDepart();
  ($('btn-reset') as HTMLButtonElement).onclick = () => {
    if (window.confirm('Start over? Your current progress will be lost.')) cb.onReset();
  };

  render();
  $('harbor').classList.remove('hidden');
}

export function hideHarbor() {
  $('harbor').classList.add('hidden');
}
