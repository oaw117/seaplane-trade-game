// The HTML overlay: top bar, quest bar, dock location panels and short messages.
import { SHIP, SHIPYARDS, CREW, MAX_PILOTS, PILOT_FEE, PILOT_WAGE, TOWN_SIZES, WORKSHOPS, CREW_ENABLED, ENGINES, OPTICS, PAINTS, PAINT_COST, HOLDS, TANKS, STARTER_QUEST, GOODS, HARBORS, LANDMARKS, LANDMARK_BOUNTY, PLANE, QUESTS, TOWN_BOUNTY } from './data';
import { weatherRumors, gossipRand } from './weather';
import { CHAINS, SPECIALS, activeChains, advanceChain, chainStep, handInChain, startChain } from './chains';
import { tavernLead } from './leads';
import { CONTRACT_LABEL, acceptContract, offersAt, rep, repTitle } from './contracts';
import {
  GameState,
  UpgradeKind,
  buy,
  buyPrice,
  buyUpgrade,
  cargoCount,
  cargoMax,
  aircraft,
  fuelMax,
  nextUpgrade,
  currentLevel,
  refuel,
  refuelCost,
  fuelPrice,
  serviceDiscount,
  repair,
  repairCost,
  sell,
  sellPrice,
  townGrowth,
  townNeed,
  dailyWages,
  dismissCrew,
  hireCrew,
  hirePilot,
  buyShip,
  workshopAt,
  avgPaid,
  notePrice,
  noteAllPrices,
  buyWorkshop,
  collectWorkshop,
  planeSpeed,
  sightBonus,
  buyGear,
  buyPaint,
  slotsUsed,
  slotsFree,
  removeUpgrade,
  completeStarter,
} from './state';

const $ = (id: string) => document.getElementById(id)!;

// ---- messages ----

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

// ---- top bar ----

export function updateHud(s: GameState) {
  $('hud-money').textContent = `Day ${Math.floor(s.day)} · $${Math.floor(s.money)}`;
  ($('hud-fuel') as HTMLElement).style.width = `${(s.fuel / fuelMax(s)) * 100}%`;
  $('hud-cargo').textContent = `Hold ${cargoCount(s)}/${cargoMax(s)}`;
  $('hud-condition').textContent = `Plane ${Math.round(s.condition)}%`;
  const q = QUESTS.find((x) => x.id === s.activeQuest);
  const bar = $('quest');
  const lines: string[] = [];
  if (q) lines.push(`<b>Searching for ${q.ship}</b> ($${q.reward} reward)<br>${q.hints.join(' ')}`);
  for (const c of activeChains(s)) lines.push(`<b>${c.name}</b> (${chainStep(s, c.id) + 1}/${c.steps.length}): ${c.steps[chainStep(s, c.id)].text}`);
  bar.classList.toggle('hidden', lines.length === 0);
  if (lines.length) bar.innerHTML = lines.join('<hr>');
}

// ---- dock locations ----

export type LocationId = 'market' | 'fuel' | 'repairs' | 'tavern' | 'hangar' | 'office';

export const LOCATION_NAMES: Record<LocationId, string> = {
  market: 'Market',
  fuel: 'Fuel dock',
  repairs: 'Repair shed',
  tavern: 'Tavern',
  hangar: 'Hangar',
  office: "Harbor master's office",
};

export interface PanelContext {
  s: GameState;
  harborId: string;
  onChange: () => void; // money, cargo, fuel or quests changed
  onReset: () => void;
  onWait?: () => void;
}

let current: { loc: LocationId; ctx: PanelContext } | null = null;

export function openLocation(loc: LocationId, ctx: PanelContext) {
  current = { loc, ctx };
  $('panel-title').textContent = LOCATION_NAMES[loc];
  ($('btn-panel-close') as HTMLButtonElement).onclick = closeLocation;
  renderPanel();
  $('panel').classList.remove('hidden');
}

export function closeLocation() {
  current = null;
  $('panel').classList.add('hidden');
}

function act(err: string | null) {
  if (err) toast(err);
  const s = current?.ctx.s;
  if (s?.growthNews) {
    const town = HARBORS.find((x) => x.id === s.growthNews)!;
    toast(`${town.name} has grown into a ${TOWN_SIZES[townGrowth(s, town.id).stage]}! Your standing there rises.`);
    s.growthNews = undefined;
  }
  current?.ctx.onChange();
  renderPanel();
}

function button(label: string, onClick: () => void, disabled = false, cls = '') {
  const b = document.createElement('button');
  b.textContent = label;
  b.disabled = disabled;
  if (cls) b.className = cls;
  b.onclick = onClick;
  return b;
}

function para(html: string, cls = '') {
  const p = document.createElement('p');
  p.innerHTML = html;
  if (cls) p.className = cls;
  return p;
}

function renderPanel() {
  if (!current) return;
  const { loc, ctx } = current;
  const body = $('panel-body');
  body.innerHTML = '';
  const h = HARBORS.find((x) => x.id === ctx.harborId)!;
  const s = ctx.s;

  switch (loc) {
    case 'market': {
      const need = townNeed(s, h.id);
      const size = TOWN_SIZES[townGrowth(s, h.id).stage];
      const needName = need ? GOODS.find((g) => g.id === need.good)!.name : '';
      body.append(
        para(
          need
            ? `${h.name} is a <b>${size}</b>. It badly needs <b>${needName}</b> and pays extra for it. Bring ${need.target - need.delivered} more crates and the town will grow.`
            : `${h.name} has grown into an <b>${size}</b>. Thanks to you!`,
        ),
      );
      body.append(para(`Hold: ${cargoCount(s)} of ${cargoMax(s)} crates.`, 'muted'));
      const table = document.createElement('table');
      table.innerHTML = '<thead><tr><th>Goods</th><th>Price</th><th>Held</th><th></th></tr></thead>';
      const tbody = document.createElement('tbody');
      for (const g of GOODS) {
        const base = h.basePrices[g.id];
        const sp = sellPrice(s, h.id, g.id);
        const bp = buyPrice(s, h.id, g.id);
        const local = h.produces.includes(g.id);
        const cls = sp < base * 0.95 ? 'cheap' : sp > base * 1.05 ? 'dear' : '';
        const tr = document.createElement('tr');
        const held = s.cargo[g.id];
        const avg = Math.round(avgPaid(s, g.id));
        const deal = !local && held > 0 ? (sp >= avg ? 'gain' : 'loss') : '';
        const paidNote = held > 0 ? `<span class="paid">paid ~$${avg} each${deal ? `, <span class="${deal}">${sp - avg >= 0 ? '+' : ''}$${sp - avg}</span>` : ''}</span>` : '';
        tr.innerHTML = `<td>${g.name}${local ? ' <span class="local">local</span>' : ''}</td><td class="${cls}">$${local ? bp : sp}</td><td>${held}${paidNote}</td><td></td>`;
        const cell = tr.lastElementChild!;
        if (local) cell.append(button('Buy', () => act(buy(s, h.id, g.id)), s.money < bp || cargoCount(s) >= cargoMax(s)));
        else cell.append(button('Sell', () => act(sell(s, h.id, g.id)), s.cargo[g.id] <= 0));
        tbody.append(tr);
      }
      table.append(tbody);
      body.append(table);
      body.append(para('Each town sells what it makes (marked local) and buys everything else. Green prices are below normal, red above. Buying pushes a price up and selling pushes it down.', 'muted'));

      const def = WORKSHOPS[h.id];
      if (def) {
        const head = document.createElement('h3');
        head.textContent = def.name;
        body.append(head);
        const goodName = GOODS.find((g) => g.id === def.good)!.name;
        const w = workshopAt(s, h.id);
        const rate = def.perDay >= 1 ? `${def.perDay} crate a day` : `a crate every ${Math.round(1 / def.perDay)} days`;
        if (w) {
          body.append(para(`Yours! It puts aside ${rate} of ${goodName.toLowerCase()}, up to ${def.cap} crates. Waiting for you: <b>${Math.floor(w.state.stored)}</b>.`));
          body.append(button('Load into the hold', () => act(collectWorkshop(s, h.id)), w.state.stored <= 0 || cargoCount(s) >= cargoMax(s)));
        } else if (def.questOnly) {
          body.append(para(`Not for sale. The harbor master hands this one to pilots who prove themselves: see the office.`, 'muted'));
        } else {
          body.append(para(`For sale: ${rate} of ${goodName.toLowerCase()} set aside for you, up to ${def.cap} crates. A handy top-up, but you will still need to buy.`));
          body.append(button(`Buy it ($${def.cost})`, () => act(buyWorkshop(s, h.id)), s.money < def.cost));
        }
      }
      break;
    }
    case 'fuel': {
      const cost = refuelCost(s);
      body.append(para(`Tank: ${Math.round(s.fuel)} of ${fuelMax(s)} units. Fuel costs $${fuelPrice(s).toFixed(2)} a unit.`));
      if (serviceDiscount(s) > 0) body.append(para(`They know you here: ${Math.round(serviceDiscount(s) * 100)}% off fuel and repairs.`, 'gain'));
      else body.append(para('Build up your reputation here and fuel and repairs get cheaper.', 'muted'));
      body.append(button(cost > 0 ? `Fill the tank ($${cost})` : 'The tank is full', () => act(refuel(s)), cost === 0 || s.money < 1));
      break;
    }
    case 'repairs': {
      const cost = repairCost(s);
      body.append(para(`The ${aircraft(s).name} is at ${Math.round(s.condition)}% condition.`));
      body.append(para('A worn plane burns more fuel, so long trips get shorter. The mechanic patches you up for a fee.', 'muted'));
      if (serviceDiscount(s) > 0) body.append(para(`Friend of the town: ${Math.round(serviceDiscount(s) * 100)}% off repairs.`, 'gain'));
      body.append(button(cost > 0 ? `Full repair ($${cost})` : 'Nothing to fix', () => act(repair(s)), cost === 0 || s.money < 1));
      break;
    }
    case 'tavern': {
      body.append(para('Pilots and sailors trade gossip over a cold drink.', 'muted'));
      body.append(button(`Take a room and wait a day ($${WAIT_FEE})`, () => {
        if (s.money < WAIT_FEE) return act(`You need $${WAIT_FEE}.`);
        s.money -= WAIT_FEE;
        ctx.onWait?.();
        toast(`You sleep in a creaky bed above the bar. It's day ${Math.floor(s.day)}.`);
        act(null);
      }, s.money < WAIT_FEE));
      body.append(para('Let the wind change or a storm blow over. Your pilots and ships still draw wages.', 'muted'));
      const boosted = s.rumBoost === `${h.id}:${Math.floor(s.day)}`;
      for (const tip of priceTips(s, h.id, boosted ? 5 : 2)) body.append(para(`&ldquo;${tip}&rdquo;`, 'rumor'));
      if (boosted) {
        body.append(para('The whole tavern is talking after your rum. Your chart now has their price news for every town you know.', 'muted'));
      } else if (s.cargo.rum > 0) {
        body.append(
          button('Share a crate of rum (better rumors)', () => {
            s.cargo.rum -= 1;
            s.paid.rum = Math.max(0, (s.paid.rum ?? 0) - avgPaid(s, 'rum'));
            s.rumBoost = `${h.id}:${Math.floor(s.day)}`;
            for (const x of HARBORS) if (x.id !== h.id && s.known.includes(x.id)) noteAllPrices(s, x.id, true);
            act(null);
          }),
        );
      } else {
        body.append(para('Locals talk more freely with a crate of rum on the table.', 'muted'));
      }
      const unknownLeft = HARBORS.some((x) => !s.known.includes(x.id));
      if (h.rumor && unknownLeft) body.append(para(`&ldquo;${h.rumor}&rdquo;`, 'rumor'));
      if (h.hangarRumor) body.append(para(`&ldquo;${h.hangarRumor}&rdquo;`, 'rumor'));
      for (const w of weatherRumors(s)) body.append(para(`&ldquo;${w}&rdquo;`, 'rumor'));
      const lead = tavernLead(s, h.id);
      if (lead) {
        body.append(para(`&ldquo;${lead}&rdquo;`, 'rumor'));
        ctx.onChange?.();
      }

      const h3 = (t: string) => {
        const el = document.createElement('h3');
        el.textContent = t;
        body.append(el);
      };
      if (CREW_ENABLED) h3('Crew for hire');
      body.append(para(`Wages are paid each day. Current daily wages: $${dailyWages(s)}.`, 'muted'));
      for (const [id, c] of CREW_ENABLED ? Object.entries(CREW) : []) {
        const div = document.createElement('div');
        div.className = 'notice';
        div.innerHTML = `<b>${c.name}, ${c.role}</b><br>${c.perk} $${c.fee} to sign, $${c.wage} a day.`;
        if (s.crew.includes(id)) div.append(button('Let them go', () => { dismissCrew(s, id); act(null); }));
        else div.append(button('Hire', () => act(hireCrew(s, id)), s.money < c.fee));
        body.append(div);
      }

      h3('Pilots for hire');
      body.append(para(`A pilot flies a fixed trade route, buying 4 crates here and selling them at the other end every two days, and sends you the profit. $${PILOT_FEE} to hire, $${PILOT_WAGE} a day.`, 'muted'));
      for (const p of s.pilots) {
        const to = HARBORS.find((x) => x.id === p.to)!.name;
        const from = HARBORS.find((x) => x.id === p.from)!.name;
        const g = GOODS.find((x) => x.id === p.good)!.name;
        body.append(para(`&bull; ${g}: ${from} to ${to}. Earned $${p.earned} so far.`));
      }
      if (s.pilots.length < MAX_PILOTS) {
        // suggest the best route from here using today's prices
        let best: { to: string; good: (typeof GOODS)[number]['id']; gain: number } | null = null;
        for (const g of GOODS.filter((x) => h.produces.includes(x.id))) for (const other of HARBORS) {
          if (other.id === h.id || !s.known.includes(other.id)) continue;
          const gain = sellPrice(s, other.id, g.id) - buyPrice(s, h.id, g.id);
          if (!best || gain > best.gain) best = { to: other.id, good: g.id, gain };
        }
        if (best && best.gain > 0) {
          const b = best;
          const label = `${GOODS.find((x) => x.id === b.good)!.name} to ${HARBORS.find((x) => x.id === b.to)!.name} (about $${b.gain * 2} a day before wages)`;
          body.append(para(label));
          body.append(button(`Hire a pilot for this route ($${PILOT_FEE})`, () => act(hirePilot(s, h.id, b.to, b.good)), s.money < PILOT_FEE));
        } else body.append(para('No profitable route from here right now.', 'muted'));
      }
      break;
    }
    case 'hangar': {
      const plane = aircraft(s);
      body.append(para(`<b>${plane.name}</b>: ${plane.blurb}`));
      body.append(para(`Upgrade slots: <b>${slotsUsed(s)} of ${plane.slots} used</b>. Every bigger tank or hold takes a slot, so choose between range and cargo. A bigger aircraft has more room.`, slotsFree(s) > 0 ? 'muted' : 'notice'));
      const kinds: [UpgradeKind, string][] = [
        ['aircraft', `Aircraft: ${plane.name} (speed ${plane.value})`],
        ['tank', `Fuel tank: ${fuelMax(s)} units (range about ${Math.round(fuelMax(s) / PLANE.fuelPerUnit)})`],
        ['hold', `Cargo hold: ${cargoMax(s)} crates`],
      ];
      for (const [kind, label] of kinds) {
        const levels = h.hangar[kind] ?? [];
        if (levels.length === 0) continue; // this hangar doesn't deal in it
        const next = nextUpgrade(s, kind);
        body.append(para(label));
        if (!next) body.append(button('Fully upgraded', () => {}, true));
        else if (levels.includes(currentLevel(s, kind) + 1) && kind !== 'aircraft' && slotsFree(s) <= 0)
          body.append(para(`No free slot for the ${next.name}. Take out a tank or hold upgrade first.`, 'muted'));
        else if (levels.includes(currentLevel(s, kind) + 1))
          body.append(button(`Buy ${next.name} ($${next.cost})`, () => act(buyUpgrade(s, kind, levels)), s.money < next.cost));
        else if (Math.max(...levels) <= currentLevel(s, kind))
          body.append(para(`You already have the best this hangar can fit. Ask around for a hangar that sells the ${next.name}.`, 'muted'));
        else body.append(para(`This hangar only fits bigger models. Get the ${next.name} somewhere else first.`, 'muted'));
      }
      // any hangar can take an upgrade out again
      for (const kind of ['tank', 'hold'] as const) {
        const lvl = currentLevel(s, kind);
        if (lvl <= 0) continue;
        const list = kind === 'tank' ? TANKS : HOLDS;
        body.append(button(`Take out the ${list[lvl].name} (+$${Math.floor(list[lvl].cost / 2)})`, () => act(removeUpgrade(s, kind)), false, 'link'));
      }

      // engine and spotting gear: no slots, capped by airframe
      const gearHead = document.createElement('h3');
      gearHead.textContent = 'Engine and spotting gear';
      body.append(gearHead);
      body.append(para(`These don't use slots, but the ${plane.name} can only take so much: engine up to level ${plane.maxEngine}, spotting up to level ${plane.maxOptics}.`, 'muted'));
      for (const [kind, list, level, cap, what] of [
        ['engine', ENGINES, s.engineLevel, plane.maxEngine, `speed ${Math.round(planeSpeed(s))}`],
        ['optics', OPTICS, s.opticsLevel, plane.maxOptics, `sight ${Math.round(sightBonus(s) * 100)}%`],
      ] as const) {
        body.append(para(`${list[Math.min(level, cap)].name} (${what})`));
        if (level >= list.length - 1) body.append(button('Fully upgraded', () => {}, true));
        else if (level >= cap) body.append(para(`The ${plane.name} can't fit the ${list[level + 1].name}. A bigger aircraft can.`, 'muted'));
        else body.append(button(`Fit ${list[level + 1].name} ($${list[level + 1].cost})`, () => act(buyGear(s, kind)), s.money < list[level + 1].cost));
      }

      // paint shop
      const paintHead = document.createElement('h3');
      paintHead.textContent = `Paint shop ($${PAINT_COST} a coat)`;
      body.append(paintHead);
      const swatches = document.createElement('div');
      swatches.className = 'swatches';
      for (const pt of PAINTS.filter((p) => !p.unique || s.unlockedPaints.includes(p.id))) {
        const sw = button(pt.unique ? `${pt.name} (earned)` : pt.name, () => act(buyPaint(s, pt.id)), s.paint === pt.id || s.money < PAINT_COST);
        sw.className = 'swatch' + (s.paint === pt.id ? ' current' : '');
        sw.style.setProperty('--c1', '#' + pt.body.toString(16).padStart(6, '0'));
        sw.style.setProperty('--c2', '#' + pt.wing.toString(16).padStart(6, '0'));
        swatches.append(sw);
      }
      body.append(swatches);
      if (s.specials.length > 0) {
        const sh = document.createElement('h3');
        sh.textContent = 'One of a kind';
        body.append(sh);
        for (const id of s.specials) body.append(para(`<b>${SPECIALS[id].name}</b>: ${SPECIALS[id].perk}`));
      }
      break;
    }
    case 'office': {
      const r = rep(s, h.id);
      body.append(para(`Your standing in ${h.name}: <b>${repTitle(r)}</b> (${Math.round(r)}/100). Good standing means better prices and bigger jobs.`, 'muted'));
      const name = (id: string) => HARBORS.find((x) => x.id === id)!.name;
      const head = (t: string) => {
        const el = document.createElement('h3');
        el.textContent = t;
        body.append(el);
      };
      if (h.id === STARTER_QUEST.town && !s.starterDone) {
        head('First job from the harbor master');
        const q = STARTER_QUEST;
        body.append(para(`"Fly over to ${q.from} and bring me ${q.count} crates of ${q.good}. Do that and I'll sign over a share in our rum distillery. It puts a bit of rum aside for you every few days."`));
        body.append(button(`Hand over ${q.count} ${q.good} (you have ${s.cargo[q.good]})`, () => {
          const err = completeStarter(s);
          if (!err) toast('The distillery share is yours! Collect the rum in the market whenever you pass through.');
          act(err);
        }, s.cargo[q.good] < q.count));
      }
      for (const c of CHAINS) {
        const step = chainStep(s, c.id);
        if (step >= c.steps.length) continue;
        if (step < 0) {
          if (c.offeredAt !== h.id || (c.id === 'ace' && !s.starterDone)) continue;
          head(c.name);
          body.append(para(c.pitch));
          body.append(para(`Reward: a one-of-a-kind upgrade (${SPECIALS[c.reward.special].name}), a paint job you can't buy, and $${c.reward.money}.`, 'muted'));
          body.append(button('Take it on', () => {
            startChain(s, c.id);
            toast(`${c.name}: ${c.steps[0].text}`);
            act(null);
          }));
          continue;
        }
        const st = c.steps[step];
        head(`${c.name} (step ${step + 1} of ${c.steps.length})`);
        body.append(para(st.text));
        if (st.kind !== 'visit' && st.town === h.id) {
          const label = st.kind === 'deliver' ? `Hand over ${st.count} ${st.good} (you have ${s.cargo[st.good]})` : 'Hand it over';
          body.append(button(label, () => {
            const err = handInChain(s, c);
            if (!err) toast(advanceChain(s, c));
            act(err);
          }, st.kind === 'deliver' && s.cargo[st.good] < st.count));
        }
      }
      if (s.contracts.length > 0) {
        head('Your deliveries');
        for (const c of s.contracts) {
          const late = Math.floor(s.day) > c.deadline;
          body.append(para(`${c.units} ${CONTRACT_LABEL[c.kind]} to ${name(c.to)}, $${c.pay}, due day ${c.deadline}${late ? ' <b class="late">(late!)</b>' : ''}`));
        }
      }
      head('Delivery jobs');
      const offers = offersAt(s, h.id);
      if (offers.length === 0) body.append(para('No jobs today. New ones are posted each day.', 'muted'));
      for (const c of offers) {
        const div = document.createElement('div');
        div.className = 'notice';
        div.innerHTML = `<b>${c.units} ${CONTRACT_LABEL[c.kind]} to ${name(c.to)}</b><br>Pays $${c.pay}. Due by day ${c.deadline}. Takes ${c.units} hold space.`;
        div.append(button('Take the job', () => act(acceptContract(s, c)), cargoCount(s) + c.units > cargoMax(s)));
        body.append(div);
      }
      if (SHIPYARDS.includes(h.id) || s.ships.length > 0) {
        head('Shipping');
        for (const sh of s.ships) {
          const g = GOODS.find((x) => x.id === sh.good)!.name;
          body.append(para(`&bull; The <i>${sh.name}</i> carries ${g.toLowerCase()} from ${name(sh.from)} to ${name(sh.to)}. Earned $${sh.earned}.`));
        }
        if (SHIPYARDS.includes(h.id) && s.ships.length < SHIP.maxShips) {
          let best: { to: string; good: (typeof GOODS)[number]['id']; gain: number } | null = null;
          for (const g of GOODS.filter((x) => h.produces.includes(x.id))) for (const other of HARBORS) {
            if (other.id === h.id || !s.known.includes(other.id)) continue;
            const gain = sellPrice(s, other.id, g.id) - buyPrice(s, h.id, g.id);
            if (!best || gain > best.gain) best = { to: other.id, good: g.id, gain };
          }
          body.append(para(`The shipyard sells a ${SHIP.name}: slow, but it hauls ${SHIP.crates} crates per trip on a fixed route. $${SHIP.cost}, crew wages $${SHIP.wage} a day.`, 'muted'));
          if (best && best.gain > 0) {
            const b = best;
            const perDay = Math.round((b.gain * SHIP.crates) / SHIP.daysPerRoundTrip);
            body.append(para(`Best route from here: ${GOODS.find((x) => x.id === b.good)!.name} to ${name(b.to)}, about $${perDay} a day before wages.`));
            body.append(button(`Buy a steamer for this route ($${SHIP.cost})`, () => act(buyShip(s, h.id, b.to, b.good)), s.money < SHIP.cost));
          }
        }
      }
      head('Survey board');
      const unchartedTowns = HARBORS.filter((x) => !s.known.includes(x.id));
      const unchartedMarks = LANDMARKS.filter((l) => !s.landmarks.includes(l.id) && l.hint);
      body.append(para(`The Survey Office pays $${TOWN_BOUNTY} for each new town and $${LANDMARK_BOUNTY} for each landmark you chart. Still uncharted: ${unchartedTowns.length} towns, ${unchartedMarks.length} landmarks.`, 'muted'));
      for (const l of unchartedMarks.slice(0, 3)) body.append(para(`&bull; ${l.hint}`));
      head('Missing ships');
      const active = QUESTS.find((q) => q.id === s.activeQuest);
      const offered = QUESTS.filter((q) => q.offeredAt === h.id && !s.doneQuests.includes(q.id) && q.id !== s.activeQuest);
      if (active) {
        const div = document.createElement('div');
        div.className = 'notice';
        div.innerHTML = `<b>You are searching for ${active.ship}</b> ($${active.reward})<br>${active.hints.join(' ')}`;
        div.append(
          button('Give up the search', () => {
            s.activeQuest = null;
            act(null);
          }),
        );
        body.append(div);
      }
      for (const q of offered) {
        const div = document.createElement('div');
        div.className = 'notice';
        div.innerHTML = `<b>Missing: ${q.ship}</b> ($${q.reward} reward)<br>${q.hints[0]}`;
        div.append(
          button(
            active ? 'Finish your current search first' : 'Join the search',
            () => {
              s.activeQuest = q.id;
              act(null);
            },
            !!active,
          ),
        );
        body.append(div);
      }
      if (!active && offered.length === 0) body.append(para('No missing ships reported here right now.', 'muted'));
      break;
    }
  }
}

/** Gossip about where goods sell well, based on the real prices at towns you know. */
const WAIT_FEE = 8;

function priceTips(s: GameState, here: string, count = 2): string[] {
  const tips: { gain: number; text: string }[] = [];
  const origin = HARBORS.find((x) => x.id === here)!;
  for (const g of GOODS.filter((x) => origin.produces.includes(x.id))) {
    const cost = buyPrice(s, here, g.id);
    for (const other of HARBORS) {
      if (other.id === here || !s.known.includes(other.id)) continue;
      const real = sellPrice(s, other.id, g.id);
      const gain = real - cost;
      // gossip gets the number wrong now and then
      const k = gossipRand(s.day, here + other.id + g.id, 7);
      const price = k < 0.2 ? Math.max(1, Math.round(real * (k < 0.1 ? 0.7 : 1.35))) : real;
      if (gain > 0) tips.push({ gain, price, text: `${g.name} is fetching around $${price} a crate in ${other.name}, so they say.`, town: other.id, good: g.id } as never);
    }
  }
  tips.sort((a, b) => b.gain - a.gain);
  const chosen = tips.slice(0, count) as unknown as { text: string; price: number; town: string; good: (typeof GOODS)[number]['id'] }[];
  for (const t of chosen) notePrice(s, t.town, t.good, true, t.price); // rumors go on your chart
  const out = chosen.map((t) => t.text);
  if (out.length === 0) out.push("Nothing here is worth hauling to the towns you know. Try selling what you're carrying.");
  return out;
}
