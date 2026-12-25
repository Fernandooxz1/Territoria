// Calculadora exacta de probabilidades de combate (reglas Territoria)
// Atacante hasta 3 dados (tropas - 1), defensor hasta 3, empate gana defensor.
// Modificadores: attExtra (+1 dado atq), defExtra (+1 dado def, Fuerte), attPlus (+1 al mayor, Pinza),
// attMinus / defMinus (-1 al mayor, Cerco).

const singleRollCache = new Map();
const conquerCache = new Map();
const keptCache = new Map();

function enumerateDice(count) {
  const res = [];
  const cur = new Array(count);
  function rec(idx) {
    if (idx === count) {
      res.push(cur.slice().sort((a, b) => b - a));
      return;
    }
    for (let v = 1; v <= 6; v++) {
      cur[idx] = v;
      rec(idx + 1);
    }
  }
  rec(0);
  return res;
}

const DICE_LISTS = {
  1: enumerateDice(1),
  2: enumerateDice(2),
  3: enumerateDice(3),
  4: enumerateDice(4)
};

function normalizeMods(opts = {}) {
  if (typeof opts.key === "string") return opts; // ya normalizado
  const attDelta = (opts.attPlus ? 1 : 0) - (opts.attMinus ? 1 : 0);
  const defDelta = opts.defMinus ? -1 : 0;
  return {
    attExtra: Boolean(opts.attExtra),
    defExtra: Boolean(opts.defExtra),
    attDelta,
    defDelta,
    key: `${opts.attExtra ? 1 : 0}${opts.defExtra ? 1 : 0}${attDelta}${defDelta}`
  };
}

// Distribución de los dados conservados (rolled tirados, se quedan los mejores `keep`, ajuste al mayor)
function keptDistribution(rolled, keep, delta) {
  const key = `${rolled}-${keep}-${delta}`;
  if (keptCache.has(key)) return keptCache.get(key);
  const all = DICE_LISTS[rolled];
  const counts = new Map();
  for (const dice of all) {
    let kept = dice.slice(0, keep);
    if (delta) {
      kept[0] = Math.max(1, Math.min(6, kept[0] + delta));
      kept.sort((a, b) => b - a);
    }
    const k = kept.join(",");
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const entries = Array.from(counts.entries()).map(([k, c]) => ({
    dice: k.split(",").map(Number),
    p: c / all.length
  }));
  keptCache.set(key, entries);
  return entries;
}

export function singleRollDistribution(attDiceCount, defDiceCount, rawMods = {}) {
  const aN = Math.max(1, Math.min(3, attDiceCount));
  const dN = Math.max(1, Math.min(3, defDiceCount));
  const mods = normalizeMods(rawMods);
  const key = `${aN}-${dN}-${mods.key}`;
  if (singleRollCache.has(key)) return singleRollCache.get(key);

  const attDist = keptDistribution(aN + (mods.attExtra ? 1 : 0), aN, mods.attDelta);
  const defDist = keptDistribution(dN + (mods.defExtra ? 1 : 0), dN, mods.defDelta);
  const comps = Math.min(aN, dN);
  const counts = new Map();

  for (const a of attDist) {
    for (const d of defDist) {
      let aLoss = 0;
      let dLoss = 0;
      for (let k = 0; k < comps; k++) {
        if (a.dice[k] > d.dice[k]) dLoss++;
        else aLoss++;
      }
      const kStr = `${aLoss},${dLoss}`;
      counts.set(kStr, (counts.get(kStr) || 0) + a.p * d.p);
    }
  }

  const outcomes = [];
  let expAttLoss = 0;
  let expDefLoss = 0;
  for (const [kStr, prob] of counts.entries()) {
    const [attLoss, defLoss] = kStr.split(",").map(Number);
    outcomes.push({ attLoss, defLoss, prob });
    expAttLoss += attLoss * prob;
    expDefLoss += defLoss * prob;
  }

  const result = { outcomes, expAttLoss, expDefLoss };
  singleRollCache.set(key, result);
  return result;
}

function exactWinProb(attArmies, defArmies, mods) {
  if (defArmies <= 0) return 1;
  if (attArmies <= 1) return 0;

  const key = `${attArmies}-${defArmies}-${mods.key}`;
  if (conquerCache.has(key)) return conquerCache.get(key);

  for (let a = 2; a <= attArmies; a++) {
    for (let d = 1; d <= defArmies; d++) {
      const k = `${a}-${d}-${mods.key}`;
      if (conquerCache.has(k)) continue;
      const dist = singleRollDistribution(Math.min(3, a - 1), Math.min(3, d), mods);
      let p = 0;
      for (const o of dist.outcomes) {
        const na = a - o.attLoss;
        const nd = d - o.defLoss;
        const sub = nd <= 0 ? 1 : na <= 1 ? 0 : conquerCache.get(`${na}-${nd}-${mods.key}`);
        p += o.prob * sub;
      }
      conquerCache.set(k, p);
    }
  }
  return conquerCache.get(key);
}

export function computeBattleOdds(attArmies, defArmies, opts = {}) {
  const att = Math.max(1, Math.floor(Number(attArmies) || 1));
  const def = Math.max(0, Math.floor(Number(defArmies) || 0));
  const mods = normalizeMods(opts);

  if (def <= 0) return { winPct: 100, expAttLoss: 0, expDefLoss: 0 };
  if (att <= 1) return { winPct: 0, expAttLoss: 0, expDefLoss: 0 };

  const single = singleRollDistribution(Math.min(3, att - 1), Math.min(3, def), mods);
  let winProb;

  if (att <= 40 && def <= 40) {
    winProb = exactWinProb(att, def, mods);
  } else {
    // Aproximación rápida y estable para ejércitos > 40
    const ratio = (att - 1) / Math.max(1, def);
    let adj = ratio;
    if (mods.defExtra) adj *= 0.85;
    if (mods.attExtra) adj *= 1.15;
    adj *= 1 + 0.06 * (mods.attDelta - mods.defDelta);
    const z = (adj - 1.15) * 2.8;
    winProb = 1 / (1 + Math.exp(-z));
  }

  return {
    winPct: Math.max(0, Math.min(100, Math.round(winProb * 100))),
    expAttLoss: Number(single.expAttLoss.toFixed(1)),
    expDefLoss: Number(single.expDefLoss.toFixed(1))
  };
}
