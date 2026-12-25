// Calculadora exacta de probabilidades de combate para reglas TEG
// (atacante hasta 3 dados con tropas - 1, defensor hasta 3, empate gana defensor, Fuerte +1 al dado más alto con tope 6)

const singleRollCache = new Map();
const conquerCache = new Map();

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
  3: enumerateDice(3)
};

export function singleRollDistribution(attDiceCount, defDiceCount, defBonus = 0) {
  const aN = Math.max(1, Math.min(3, attDiceCount));
  const dN = Math.max(1, Math.min(3, defDiceCount));
  const bonus = defBonus > 0 ? 1 : 0;
  const key = `${aN}-${dN}-${bonus}`;
  if (singleRollCache.has(key)) return singleRollCache.get(key);

  const attAll = DICE_LISTS[aN];
  const defAll = DICE_LISTS[dN];
  const comps = Math.min(aN, dN);
  const counts = new Map();
  const total = attAll.length * defAll.length;

  for (let i = 0; i < attAll.length; i++) {
    const ad = attAll[i];
    for (let j = 0; j < defAll.length; j++) {
      const dd = defAll[j];
      let aLoss = 0;
      let dLoss = 0;
      for (let k = 0; k < comps; k++) {
        const dVal = (k === 0 && bonus > 0) ? Math.min(6, dd[0] + bonus) : dd[k];
        if (ad[k] > dVal) dLoss++;
        else aLoss++;
      }
      const kStr = `${aLoss},${dLoss}`;
      counts.set(kStr, (counts.get(kStr) || 0) + 1);
    }
  }

  const outcomes = [];
  let expAttLoss = 0;
  let expDefLoss = 0;
  for (const [kStr, cnt] of counts.entries()) {
    const [attLoss, defLoss] = kStr.split(",").map(Number);
    const prob = cnt / total;
    outcomes.push({ attLoss, defLoss, prob });
    expAttLoss += attLoss * prob;
    expDefLoss += defLoss * prob;
  }

  const result = { outcomes, expAttLoss, expDefLoss };
  singleRollCache.set(key, result);
  return result;
}

function exactWinProb(attArmies, defArmies, bonus) {
  if (defArmies <= 0) return 1;
  if (attArmies <= 1) return 0;

  const key = `${attArmies}-${defArmies}-${bonus}`;
  if (conquerCache.has(key)) return conquerCache.get(key);

  // Rellenar tabla iterativa hasta (attArmies, defArmies) para evitar recursión profunda
  for (let a = 2; a <= attArmies; a++) {
    for (let d = 1; d <= defArmies; d++) {
      const k = `${a}-${d}-${bonus}`;
      if (conquerCache.has(k)) continue;
      const dist = singleRollDistribution(Math.min(3, a - 1), Math.min(3, d), bonus);
      let p = 0;
      for (const o of dist.outcomes) {
        const na = a - o.attLoss;
        const nd = d - o.defLoss;
        const sub = nd <= 0 ? 1 : na <= 1 ? 0 : conquerCache.get(`${na}-${nd}-${bonus}`);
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
  const bonus = opts?.defBonus > 0 ? 1 : 0;

  if (def <= 0) return { winPct: 100, expAttLoss: 0, expDefLoss: 0 };
  if (att <= 1) return { winPct: 0, expAttLoss: 0, expDefLoss: 0 };

  const single = singleRollDistribution(Math.min(3, att - 1), Math.min(3, def), bonus);
  let winProb;

  if (att <= 40 && def <= 40) {
    winProb = exactWinProb(att, def, bonus);
  } else {
    // Aproximación rápida y estable para ejércitos > 40
    const ratio = (att - 1) / Math.max(1, def);
    const adj = bonus > 0 ? ratio * 0.88 : ratio;
    const z = (adj - 1.15) * 2.8;
    winProb = 1 / (1 + Math.exp(-z));
  }

  return {
    winPct: Math.max(0, Math.min(100, Math.round(winProb * 100))),
    expAttLoss: Number(single.expAttLoss.toFixed(1)),
    expDefLoss: Number(single.expDefLoss.toFixed(1))
  };
}
