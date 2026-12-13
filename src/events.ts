// Random things that happen while flying over open water.
import { GOODS, HARBORS } from './data';
import { addRep } from './contracts';
import { GameState, cargoCount, cargoMax, fuelMax } from './state';

export const EVENT_CHECK_EVERY = 625; // map units flown between rolls
export const EVENT_CHANCE = 0.18;

export interface SeaEventChoice {
  label: string;
  run: (s: GameState) => string; // returns the outcome message
}

export interface SeaEvent {
  title: string;
  text: string;
  choices: SeaEventChoice[]; // empty: just a message
}

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

function nearestTown(s: GameState) {
  return HARBORS.filter((h) => s.known.includes(h.id)).reduce((a, b) =>
    Math.hypot(s.x - a.x, s.y - a.y) < Math.hypot(s.x - b.x, s.y - b.y) ? a : b,
  );
}

export function rollEvent(s: GameState): SeaEvent | null {
  if (Math.random() > EVENT_CHANCE) return null;
  const r = Math.random();

  if (r < 0.25) {
    return {
      title: 'Crates in the water',
      text: 'You spot cargo crates bobbing on the swell, lost from some unlucky boat.',
      choices: [
        {
          label: 'Land and haul them aboard',
          run: (st) => {
            const room = cargoMax(st) - cargoCount(st);
            if (room <= 0) return 'Your hold is full, so you leave them to the fish.';
            const good = pick(GOODS);
            const n = Math.min(room, 1 + Math.floor(Math.random() * 3));
            st.cargo[good.id] += n;
            st.day += 0.2;
            return `You fish out ${n} crates of ${good.name.toLowerCase()}.`;
          },
        },
        { label: 'Fly on', run: () => 'You leave the crates behind.' },
      ],
    };
  }

  if (r < 0.5) {
    const town = nearestTown(s);
    return {
      title: 'A distress flare',
      text: `A red flare arcs up from a drifting fishing boat. Their engine has failed, far from ${town.name}.`,
      choices: [
        {
          label: 'Land and help',
          run: (st) => {
            const reward = 50 + Math.floor(Math.random() * 80);
            st.money += reward;
            st.day += 0.4;
            addRep(st, town.id, 8);
            return `You tow them clear and hand over spare fuel. Back in ${town.name} they pay you $${reward}, and everyone hears about it.`;
          },
        },
        { label: 'Keep flying', run: () => 'You fly on. Somebody else will have to help.' },
      ],
    };
  }

  if (r < 0.7) {
    return {
      title: 'Sky pirates!',
      text: 'A black flying boat with no markings swings in behind you and signals you to land.',
      choices: [
        {
          label: 'Open the throttle and run',
          run: (st) => {
            const escape = 0.45 + st.aircraftLevel * 0.2;
            if (Math.random() < escape) {
              st.fuel = Math.max(0, st.fuel - 6);
              return 'You push the engine hard and lose them in the clouds. It cost you some fuel.';
            }
            const lost = Math.floor(st.money * 0.25);
            st.money -= lost;
            st.condition = Math.max(0, st.condition - 20);
            return `They shoot up your wing and force you down. They take $${lost} and leave you patched with tape.`;
          },
        },
        {
          label: 'Land and hand over cargo',
          run: (st) => {
            let taken = 0;
            for (const g of GOODS) {
              const n = Math.ceil(st.cargo[g.id] / 2);
              st.cargo[g.id] -= n;
              taken += n;
            }
            return taken > 0 ? `They take ${taken} crates and let you go.` : 'Your hold is empty. They laugh and fly off.';
          },
        },
      ],
    };
  }

  if (r < 0.85) {
    return {
      title: 'Tailwind',
      text: 'A strong wind at your back carries you along for free.',
      choices: [
        {
          label: 'Lovely',
          run: (st) => {
            st.fuel = Math.min(fuelMax(st), st.fuel + 6);
            return 'You saved some fuel.';
          },
        },
      ],
    };
  }

  return {
    title: 'Bird strike',
    text: 'A frigatebird clips your propeller. Nothing serious, but the engine sounds rough.',
    choices: [
      {
        label: 'Fly on',
        run: (st) => {
          st.condition = Math.max(0, st.condition - 6);
          return 'Your plane took a little damage.';
        },
      },
    ],
  };
}

/** Show an event card over the game. Calls done() once the player has chosen. */
export function showEvent(ev: SeaEvent, s: GameState, done: (outcome: string) => void) {
  const box = document.getElementById('event')!;
  box.innerHTML = '';
  const h = document.createElement('h2');
  h.textContent = ev.title;
  const p = document.createElement('p');
  p.textContent = ev.text;
  box.append(h, p);
  for (const c of ev.choices) {
    const b = document.createElement('button');
    b.textContent = c.label;
    b.onclick = () => {
      box.classList.add('hidden');
      done(c.run(s));
    };
    box.append(b);
  }
  box.classList.remove('hidden');
}
