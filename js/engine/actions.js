import { COUNTRIES, isCoastal } from "../data/map-data.js";
import { drawCardFromDeck } from "../data/cards.js";
import { resetTurnClock } from "./clock.js";
import {
  AIRLIFT_MAX_TROOPS,
  MAX_PORTS_PER_PLAYER,
  MIXED_TRADE_BONUS,
  battleModifiers,
  canReceiveReinforcements,
  canTrade,
  checkWin,
  countPlayerPorts,
  ownedCountries,
  rollBattle,
  shuffle,
  tradeOptions,
  tradeValueForCount
} from "./rules.js";
import {
  FORT_COST,
  MAX_FORTS_PER_PLAYER,
  addLog,
  countPlayerForts,
  currentPlayer,
  movableArmiesForFortify,
  nextAliveIdx,
  startReinforcePhaseForCurrent,
  totalPendingArmies
} from "./state.js";

function mustTradeBeforePlacing(st) {
  return st.phase === "reinforce" && currentPlayer(st).cards.length >= 5 && canTrade(currentPlayer(st).cards);
}

function resolveSingleRollInternal(st, fxEvents, opts = {}) {
  if (!st.battle || st.pendingConquest) return null;
  const { silentFx = false, silentLog = false } = opts;
  const { from, to } = st.battle;
  const attNode = st.map[from];
  const defNode = st.map[to];
  if (!attNode || !defNode || attNode.armies < 2 || defNode.owner === currentPlayer(st).id) return null;

  const mods = battleModifiers(st, from, to);
  const defFort = mods.fortActive;
  const attPlayer = currentPlayer(st);
  const defPlayer = st.players.find((pl) => pl.id === defNode.owner);
  const res = rollBattle(attNode.armies, defNode.armies, Math.random, mods);
  attNode.armies -= res.attLosses;
  defNode.armies -= res.defLosses;
  st.battle.lastRoll = res;
  st.battle.totalLosses = (st.battle.totalLosses || 0) + res.attLosses + res.defLosses;

  // Estadísticas autoritativas de combate
  if (st.stats) {
    const attStat = st.stats.byPlayer?.[attPlayer.id];
    const defStat = defPlayer ? st.stats.byPlayer?.[defPlayer.id] : null;
    if (attStat) {
      attStat.armiesLost += res.attLosses;
      attStat.armiesKilled += res.defLosses;
      if (res.defLosses > res.attLosses) {
        attStat.curWinStreak++;
        attStat.curLoseStreak = 0;
        if (attStat.curWinStreak > attStat.bestWinStreak) attStat.bestWinStreak = attStat.curWinStreak;
      } else if (res.attLosses > res.defLosses) {
        attStat.curLoseStreak++;
        attStat.curWinStreak = 0;
        if (attStat.curLoseStreak > attStat.worstLoseStreak) attStat.worstLoseStreak = attStat.curLoseStreak;
      }
    }
    if (defStat) {
      defStat.armiesLost += res.defLosses;
      defStat.armiesKilled += res.attLosses;
    }
    if (res.defLosses > 0) {
      st.stats.countryDefLosses[to] = (st.stats.countryDefLosses[to] || 0) + res.defLosses;
    }
    if (!st.stats.bloodiestBattle || st.battle.totalLosses > st.stats.bloodiestBattle.totalLosses) {
      st.stats.bloodiestBattle = {
        from,
        to,
        attName: attPlayer.name,
        defName: defPlayer ? defPlayer.name : "",
        totalLosses: st.battle.totalLosses
      };
    }
  }

  st.lastRollSummary = {
    from,
    to,
    attDice: res.attDice,
    defDice: res.defDice,
    pairs: res.pairs,
    attLosses: res.attLosses,
    defLosses: res.defLosses,
    defFort,
    mods: {
      cannon: mods.cannon,
      fortActive: mods.fortActive,
      fortAnnulled: mods.fortAnnulled,
      pinza: mods.pinza,
      attEncircled: mods.attEncircled,
      defEncircled: mods.defEncircled
    },
    conquered: defNode.armies <= 0
  };

  if (!silentFx) {
    if (res.attLosses > 0) {
      fxEvents.push({ type: "flash", country: from, color: "#ef4444", durationMs: 380 });
      fxEvents.push({ type: "float", country: from, text: `-${res.attLosses}`, color: "#fca5a5" });
      fxEvents.push({ type: "bounce", country: from });
    }
    if (res.defLosses > 0 && defNode.armies > 0) {
      fxEvents.push({ type: "flash", country: to, color: "#ef4444", durationMs: 380 });
      fxEvents.push({ type: "float", country: to, text: `-${res.defLosses}`, color: "#fca5a5" });
      fxEvents.push({ type: "bounce", country: to });
    }
  }

  if (!silentLog) {
    addLog(
      st,
      `${from} [${res.attDice.join("-")}] vs ${to} [${res.defDice.join("-")}] → ` +
      `bajas: Atq -${res.attLosses}, Def -${res.defLosses}`
    );
  }

  if (defNode.armies <= 0) {
    const prevOwner = st.players.find((pl) => pl.id === defNode.owner);
    const hadFort = Boolean(defNode.fort);
    const hadPort = Boolean(defNode.port);
    defNode.owner = currentPlayer(st).id;
    defNode.armies = 0;
    defNode.fort = false;
    defNode.port = false;
    if (st.tactical?.cannon === to) st.tactical.cannon = null;
    st.conqueredThisTurn = true;
    if (st.stats) {
      const attStat = st.stats.byPlayer?.[attPlayer.id];
      if (attStat) attStat.conquests++;
      st.stats.countryChanges[to] = (st.stats.countryChanges[to] || 0) + 1;
    }
    fxEvents.push({ type: "conquest", country: to, color: currentPlayer(st).color.hex });
    fxEvents.push({ type: "bounce", country: to });
    addLog(st, `${currentPlayer(st).name} conquistó ${to} desde ${from}${hadFort ? " (Fuerte destruido)" : ""}${hadPort ? " (Puerto destruido)" : ""}.`);

    if (prevOwner && ownedCountries(st, prevOwner.id).length === 0) {
      prevOwner.eliminated = true;
      if (prevOwner.cards.length > 0) {
        currentPlayer(st).cards.push(...prevOwner.cards);
        addLog(st, `${prevOwner.name} eliminado. ${currentPlayer(st).name} toma sus ${prevOwner.cards.length} cartas.`);
        prevOwner.cards = [];
      } else {
        addLog(st, `${prevOwner.name} eliminado.`);
      }

      if (st.secretObjectives) {
        const deadIdx = st.players.findIndex((pl) => pl.id === prevOwner.id);
        for (const q of st.players) {
          if (q.objective && q.objective.type === "destroy" && q.objective.targetId === prevOwner.id) {
            if (q.id === currentPlayer(st).id) {
              q.objective.done = true;
            } else {
              let newTargetId = null;
              for (let off = 1; off < st.players.length; off++) {
                const cand = st.players[(deadIdx + off) % st.players.length];
                if (!cand.eliminated && cand.id !== q.id && ownedCountries(st, cand.id).length > 0) {
                  newTargetId = cand.id;
                  break;
                }
              }
              if (newTargetId !== null) q.objective.targetId = newTargetId;
            }
          }
        }
      }
    }

    const win = checkWin(st);
    if (win) {
      defNode.armies = 1;
      attNode.armies = Math.max(1, attNode.armies - 1);
      st.winnerId = win.player.id;
      st.winReason = win.reason;
      st.battle = null;
      st.selectedCountry = null;
      addLog(st, `🏆 ¡Ganó ${win.player.name}!`);
      return "won";
    }

    const maxMove = Math.min(3, attNode.armies - 1);
    if (maxMove <= 1) {
      attNode.armies -= 1;
      defNode.armies = 1;
      st.battle = null;
      st.selectedCountry = attNode.armies >= 2 ? from : null;
    } else {
      st.pendingConquest = { from, to, minMove: 1, maxMove };
      st.battle = null;
    }
    return "conquered";
  }

  if (attNode.armies < 2) {
    addLog(st, `${from} quedó con 1 ejército.`);
    st.battle = null;
    st.selectedCountry = null;
  }
  return "fought";
}

function advanceTurnInternal(st, fxEvents = null) {
  const p = currentPlayer(st);
  st.fortifyLocked = {};
  if (st.phase === "setup1") {
    st.setupStepCount++;
    if (st.setupStepCount >= st.players.length) {
      st.phase = "setup2";
      st.setupStepCount = 0;
      st.currentIdx = 0;
      st.pendingArmies = 3;
      st.continentPending = {};
      st.undoStack = [];
      st.showHandoff = !st.online;
      addLog(st, "Segunda ronda inicial: 3 ejércitos por jugador.");
    } else {
      st.currentIdx = (st.currentIdx + 1) % st.players.length;
      st.pendingArmies = 5;
      st.continentPending = {};
      st.undoStack = [];
      st.showHandoff = !st.online;
    }
    resetTurnClock(st.clock, currentPlayer(st).id);
    return;
  }

  if (st.phase === "setup2") {
    st.setupStepCount++;
    if (st.setupStepCount >= st.players.length) {
      st.currentIdx = 0;
      startReinforcePhaseForCurrent(st);
      st.showHandoff = !st.online;
    } else {
      st.currentIdx = (st.currentIdx + 1) % st.players.length;
      st.pendingArmies = 3;
      st.continentPending = {};
      st.undoStack = [];
      st.showHandoff = !st.online;
    }
    resetTurnClock(st.clock, currentPlayer(st).id);
    return;
  }

  if (st.conqueredThisTurn) {
    const card = drawCardFromDeck(st, shuffle);
    p.cards.push(card);
    addLog(st, `${p.name} recibió una carta.`);
    if (fxEvents) {
      fxEvents.push({
        type: "drawCard",
        playerId: p.id,
        playerName: p.name,
        colorHex: p.color.hex,
        emblemId: p.emblemId,
        card
      });
    }
  }

  st.currentIdx = nextAliveIdx(st, st.currentIdx);
  startReinforcePhaseForCurrent(st);
  applyPortIncome(st, fxEvents);
  st.showHandoff = !st.online;
  resetTurnClock(st.clock, currentPlayer(st).id);
}

function applyPortIncome(st, fxEvents = null) {
  const p = currentPlayer(st);
  let total = 0;
  for (const name of ownedCountries(st, p.id)) {
    if (st.map[name].port) {
      st.map[name].armies += 1;
      total++;
      if (fxEvents) {
        fxEvents.push({ type: "float", country: name, text: "+1", color: "#9fd3ec" });
        fxEvents.push({ type: "bounce", country: name });
      }
    }
  }
  if (total > 0) addLog(st, `${p.name} suma +${total} por ${total === 1 ? "su Puerto" : "sus Puertos"}.`);
}

export function applyGameAction(st, action) {
  const fxEvents = [];
  let sfx = null;
  if (!st || st.winnerId !== null || !action || !action.type) {
    return { changed: false, fxEvents, sfx };
  }

  const p = currentPlayer(st);

  if (action.type === "TOGGLE_PAUSE") {
    st.paused = !st.paused;
    st.pausedBy = st.paused ? (action.by || p.name) : null;
    addLog(st, st.paused ? `⏸ Pausada por ${st.pausedBy}.` : `▶ Reanudada por ${action.by || p.name}.`);
    return { changed: true, fxEvents, sfx: "place" };
  }

  if (st.paused) {
    return { changed: false, fxEvents, sfx };
  }

  switch (action.type) {
    case "DISMISS_HANDOFF": {
      if (!st.showHandoff) return { changed: false, fxEvents, sfx };
      st.showHandoff = false;
      return { changed: true, fxEvents, sfx: "turn" };
    }

    case "PLACE_ARMY": {
      if (st.phase !== "setup1" && st.phase !== "setup2" && st.phase !== "reinforce") return { changed: false, fxEvents, sfx };
      const { country, amount } = action;
      if (!st.map[country] || st.map[country].owner !== p.id) return { changed: false, fxEvents, sfx };
      if (totalPendingArmies(st) <= 0 || mustTradeBeforePlacing(st)) return { changed: false, fxEvents, sfx };
      if (!canReceiveReinforcements(st, country)) return { changed: false, fxEvents, sfx };

      const want = Math.max(1, Number(amount) || 1);
      const cont = COUNTRIES[country].continent;
      const contAvail = st.continentPending?.[cont] || 0;
      const fromCont = Math.min(want, contAvail);
      const fromFree = Math.min(want - fromCont, st.pendingArmies || 0);
      const toAdd = fromCont + fromFree;
      if (toAdd <= 0) return { changed: false, fxEvents, sfx };

      st.map[country].armies += toAdd;
      if (fromCont > 0) {
        st.continentPending[cont] -= fromCont;
        if (st.continentPending[cont] <= 0) delete st.continentPending[cont];
      }
      st.pendingArmies -= fromFree;
      st.undoStack.push({ country, amount: toAdd, cont: fromCont > 0 ? cont : null, fromCont, fromFree });
      fxEvents.push({ type: "bounce", country });
      fxEvents.push({ type: "float", country, text: `+${toAdd}`, color: "#fde047" });
      return { changed: true, fxEvents, sfx: "place" };
    }

    case "BUILD_FORT": {
      if (st.phase !== "reinforce" || mustTradeBeforePlacing(st)) return { changed: false, fxEvents, sfx };
      const { country } = action;
      if (!st.map[country] || st.map[country].owner !== p.id || st.map[country].fort || st.map[country].port) return { changed: false, fxEvents, sfx };
      if ((st.pendingArmies || 0) < FORT_COST) return { changed: false, fxEvents, sfx };
      if (st.fortBuiltThisTurn || countPlayerForts(st, p.id) >= MAX_FORTS_PER_PLAYER) return { changed: false, fxEvents, sfx };

      st.pendingArmies -= FORT_COST;
      st.map[country].fort = true;
      st.fortBuiltThisTurn = true;
      st.undoStack.push({ kind: "fort", country, cost: FORT_COST });
      fxEvents.push({ type: "flash", country, color: "#e5bf70", durationMs: 420 });
      fxEvents.push({ type: "bounce", country });
      fxEvents.push({ type: "float", country, text: "🏰 Fuerte", color: "#fde68a" });
      addLog(st, `${p.name} construyó un Fuerte en ${country}.`);
      return { changed: true, fxEvents, sfx: "hit" };
    }

    case "UNDO_PLACE": {
      if (st.undoStack.length === 0) return { changed: false, fxEvents, sfx };
      const last = st.undoStack.pop();
      if (last.kind === "fort") {
        st.map[last.country].fort = false;
        st.pendingArmies += (last.cost || FORT_COST);
        st.fortBuiltThisTurn = false;
        fxEvents.push({ type: "bounce", country: last.country });
        fxEvents.push({ type: "float", country: last.country, text: `+${last.cost || FORT_COST}`, color: "#93c5fd" });
        return { changed: true, fxEvents, sfx: null };
      }
      st.map[last.country].armies -= last.amount;
      if (typeof last.fromCont === "number" || typeof last.fromFree === "number") {
        if (last.cont && last.fromCont > 0) {
          st.continentPending[last.cont] = (st.continentPending[last.cont] || 0) + last.fromCont;
        }
        st.pendingArmies += (last.fromFree || 0);
      } else {
        st.pendingArmies += last.amount;
      }
      fxEvents.push({ type: "bounce", country: last.country });
      fxEvents.push({ type: "float", country: last.country, text: `-${last.amount}`, color: "#93c5fd" });
      return { changed: true, fxEvents, sfx: null };
    }

    case "REMOVE_PLACED_ARMY": {
      if (st.phase !== "setup1" && st.phase !== "setup2" && st.phase !== "reinforce") return { changed: false, fxEvents, sfx };
      if (mustTradeBeforePlacing(st) || st.undoStack.length === 0) return { changed: false, fxEvents, sfx };
      const { country, amount } = action;
      if (!st.map[country] || st.map[country].owner !== p.id) return { changed: false, fxEvents, sfx };

      // Si construyó un Fuerte en este país durante este turno, clic derecho lo deshace primero
      for (let i = st.undoStack.length - 1; i >= 0; i--) {
        const entry = st.undoStack[i];
        if (entry.kind === "fort" && entry.country === country) {
          st.undoStack.splice(i, 1);
          st.map[country].fort = false;
          st.fortBuiltThisTurn = false;
          const refund = entry.cost || FORT_COST;
          st.pendingArmies += refund;
          fxEvents.push({ type: "bounce", country });
          fxEvents.push({ type: "float", country, text: `+${refund}`, color: "#93c5fd" });
          return { changed: true, fxEvents, sfx: "place" };
        }
      }

      // Quitar únicamente ejércitos colocados en este país durante el turno actual
      const want = Math.max(1, Number(amount) || 1);
      let rem = want;
      let removed = 0;
      for (let i = st.undoStack.length - 1; i >= 0 && rem > 0; i--) {
        const entry = st.undoStack[i];
        if (entry.kind || entry.country !== country) continue;
        const maxHere = Math.min(entry.amount, st.map[country].armies - 1);
        const take = Math.min(rem, maxHere);
        if (take <= 0) continue;

        const availFree = typeof entry.fromFree === "number" ? entry.fromFree : entry.amount;
        const takeFree = Math.min(take, availFree);
        const takeCont = take - takeFree;

        st.map[country].armies -= take;
        st.pendingArmies += takeFree;
        if (takeCont > 0 && entry.cont) {
          st.continentPending[entry.cont] = (st.continentPending[entry.cont] || 0) + takeCont;
        }

        entry.amount -= take;
        if (typeof entry.fromFree === "number") entry.fromFree -= takeFree;
        if (typeof entry.fromCont === "number") entry.fromCont -= takeCont;
        if (entry.amount <= 0) {
          st.undoStack.splice(i, 1);
        }

        rem -= take;
        removed += take;
      }

      if (removed <= 0) return { changed: false, fxEvents, sfx };
      fxEvents.push({ type: "bounce", country });
      fxEvents.push({ type: "float", country, text: `-${removed}`, color: "#93c5fd" });
      return { changed: true, fxEvents, sfx: "place" };
    }

    case "CLAIM_CARD_BONUS": {
      if (st.phase !== "reinforce") return { changed: false, fxEvents, sfx };
      const card = p.cards.find((c) => c.id === action.cardId);
      if (!card || !card.country || card.bonusClaimed) return { changed: false, fxEvents, sfx };
      if (!st.map[card.country] || st.map[card.country].owner !== p.id) return { changed: false, fxEvents, sfx };
      if (!canReceiveReinforcements(st, card.country)) return { changed: false, fxEvents, sfx };
      card.bonusClaimed = true;
      st.map[card.country].armies += 2;
      fxEvents.push({ type: "flash", country: card.country, color: "#86efac", durationMs: 420 });
      fxEvents.push({ type: "bounce", country: card.country });
      fxEvents.push({ type: "float", country: card.country, text: "+2", color: "#86efac" });
      addLog(st, `${p.name} cobró +2 en ${card.country} (carta propia).`);
      return { changed: true, fxEvents, sfx: "supply" };
    }

    case "TRADE_CARDS": {
      if (st.phase !== "reinforce") return { changed: false, fxEvents, sfx };
      const options = tradeOptions(p.cards);
      const kind = action.kind || options[0]?.kind;
      const opt = options.find((o) => o.kind === kind);
      if (!opt) return { changed: false, fxEvents, sfx };

      const country = action.country;
      const mine = (c) => Boolean(c && st.map[c] && st.map[c].owner === p.id);
      const portsFull = countPlayerPorts(st, p.id) >= MAX_PORTS_PER_PLAYER;
      if (kind === "Cañón" && !mine(country)) return { changed: false, fxEvents, sfx };
      if (kind === "Barco" && !portsFull) {
        if (!mine(country) || !isCoastal(country) || st.map[country].port || st.map[country].fort) {
          return { changed: false, fxEvents, sfx };
        }
      }

      if (!Array.isArray(st.discard)) st.discard = [];
      opt.idxs.slice().sort((a, b) => b - a).forEach((i) => {
        const [card] = p.cards.splice(i, 1);
        if (card) st.discard.push({ ...card, bonusClaimed: false });
      });
      const bonus = kind === "Mixto" ? MIXED_TRADE_BONUS : 0;
      const gain = tradeValueForCount(p.tradesDone) + bonus;
      p.tradesDone++;
      st.pendingArmies += gain;
      if (!st.tactical) st.tactical = { cannon: null, air: false, airCharges: 0 };

      let extraLog = "";
      if (kind === "Cañón") {
        st.tactical.cannon = country;
        extraLog = ` · ${country} es Cañonero`;
        fxEvents.push({ type: "flash", country, color: "#e5bf70", durationMs: 420 });
        fxEvents.push({ type: "float", country, text: "Cañonero", color: "#fde68a" });
      } else if (kind === "Barco") {
        if (portsFull) {
          extraLog = " · ya tenés 2 Puertos";
        } else {
          st.map[country].port = true;
          extraLog = ` · ${country} es Puerto`;
          fxEvents.push({ type: "flash", country, color: "#9fd3ec", durationMs: 420 });
          fxEvents.push({ type: "float", country, text: "Puerto", color: "#bfe3f5" });
        }
      } else if (kind === "Globo") {
        st.tactical.air = true;
        st.tactical.airCharges = (st.tactical.airCharges || 0) + 1;
        extraLog = " · Puente aéreo";
      }
      addLog(st, `${p.name} canjeó 3 cartas por +${gain}${extraLog}.`);
      return { changed: true, fxEvents, sfx: "supply" };
    }

    case "FINISH_REINFORCE": {
      if (totalPendingArmies(st) > 0 || mustTradeBeforePlacing(st)) return { changed: false, fxEvents, sfx };
      if (st.phase === "setup1" || st.phase === "setup2") {
        advanceTurnInternal(st);
        return { changed: true, fxEvents, sfx: st.online ? "turn" : null };
      }
      if (st.phase !== "reinforce") return { changed: false, fxEvents, sfx };
      st.phase = "attack";
      st.selectedCountry = null;
      st.battle = null;
      st.lastRollSummary = null;
      st.undoStack = [];
      return { changed: true, fxEvents, sfx: null };
    }

    case "SELECT_COUNTRY": {
      const { country } = action;
      if (st.phase !== "attack" && st.phase !== "fortify") return { changed: false, fxEvents, sfx };
      if (country === null || country === st.selectedCountry) {
        st.selectedCountry = null;
        st.battle = null;
        st.lastRollSummary = null;
        return { changed: true, fxEvents, sfx: null };
      }
      if (!st.map[country] || st.map[country].owner !== p.id) {
        return { changed: false, fxEvents, sfx };
      }
      if (st.phase === "attack" && st.map[country].armies < 2) {
        return { changed: false, fxEvents, sfx };
      }
      if (st.phase === "fortify" && movableArmiesForFortify(st, country) < 1) {
        return { changed: false, fxEvents, sfx };
      }
      st.selectedCountry = st.selectedCountry === country ? null : country;
      st.battle = null;
      st.lastRollSummary = null;
      return { changed: true, fxEvents, sfx: "select" };
    }

    case "START_BATTLE": {
      if (st.phase !== "attack" || st.pendingConquest) return { changed: false, fxEvents, sfx };
      const { from, to } = action;
      if (!st.map[from] || !st.map[to]) return { changed: false, fxEvents, sfx };
      if (st.map[from].owner !== p.id || st.map[to].owner === p.id) return { changed: false, fxEvents, sfx };
      if (st.map[from].armies < 2 || !COUNTRIES[from].neighbors.includes(to)) return { changed: false, fxEvents, sfx };
      st.selectedCountry = from;
      st.battle = { from, to, lastRoll: null };
      st.lastRollSummary = null;
      return { changed: true, fxEvents, sfx: "select" };
    }

    case "CANCEL_BATTLE": {
      if (!st.battle && !st.lastRollSummary) return { changed: false, fxEvents, sfx };
      st.battle = null;
      st.lastRollSummary = null;
      return { changed: true, fxEvents, sfx: null };
    }

    case "ROLL_ONCE": {
      if (st.phase !== "attack" || !st.battle || st.pendingConquest) return { changed: false, fxEvents, sfx };
      const outcome = resolveSingleRollInternal(st, fxEvents);
      if (!outcome) return { changed: false, fxEvents, sfx };
      fxEvents.push({ type: "dicePop" });
      if (outcome === "won") sfx = "victory";
      else if (outcome === "conquered") sfx = "conquer";
      else sfx = "hit";
      return { changed: true, fxEvents, sfx };
    }

    case "ATTACK_ALL": {
      if (st.phase !== "attack" || !st.battle || st.pendingConquest) return { changed: false, fxEvents, sfx };
      const { from, to } = st.battle;
      let lastOutcome = null;
      let rounds = 0;
      let totalAttLosses = 0;
      let totalDefLosses = 0;
      while (st.battle && !st.pendingConquest && st.winnerId === null) {
        if (st.map[from].armies < 2) break;
        lastOutcome = resolveSingleRollInternal(st, fxEvents, { silentFx: true, silentLog: true });
        if (!lastOutcome) break;
        rounds++;
        if (st.lastRollSummary) {
          totalAttLosses += st.lastRollSummary.attLosses;
          totalDefLosses += st.lastRollSummary.defLosses;
        }
        if (lastOutcome !== "fought") break;
      }
      if (!lastOutcome) return { changed: false, fxEvents, sfx };

      // Emitir un único FX agregado por país (sin superponer decenas de textos flotantes)
      if (totalAttLosses > 0) {
        fxEvents.push({ type: "flash", country: from, color: "#ef4444", durationMs: 420 });
        fxEvents.push({ type: "float", country: from, text: `-${totalAttLosses}`, color: "#fca5a5" });
        fxEvents.push({ type: "bounce", country: from });
      }
      if (totalDefLosses > 0 && lastOutcome === "fought") {
        fxEvents.push({ type: "flash", country: to, color: "#ef4444", durationMs: 420 });
        fxEvents.push({ type: "float", country: to, text: `-${totalDefLosses}`, color: "#fca5a5" });
        fxEvents.push({ type: "bounce", country: to });
      }
      if (st.lastRollSummary) {
        const lr = st.lastRollSummary;
        if (rounds === 1) {
          addLog(
            st,
            `${from} [${lr.attDice.join("-")}] vs ${to} [${lr.defDice.join("-")}] → ` +
            `bajas: Atq -${lr.attLosses}, Def -${lr.defLosses}`
          );
        } else {
          addLog(
            st,
            `Ataque total (${rounds} rondas) ${from} vs ${to} → bajas: Atq -${totalAttLosses}, Def -${totalDefLosses} ` +
            `(últ. [${lr.attDice.join("-")}] vs [${lr.defDice.join("-")}])`
          );
        }
      }
      fxEvents.push({ type: "dicePop" });
      if (lastOutcome === "won") sfx = "victory";
      else if (lastOutcome === "conquered") sfx = "conquer";
      else sfx = "hit";
      return { changed: true, fxEvents, sfx };
    }

    case "CONFIRM_CONQUEST": {
      if (!st.pendingConquest) return { changed: false, fxEvents, sfx };
      const { from, to, minMove, maxMove } = st.pendingConquest;
      const move = Math.max(minMove, Math.min(maxMove, Number(action.amount) || minMove));
      st.map[from].armies -= move;
      st.map[to].armies = move;
      st.pendingConquest = null;
      st.selectedCountry = st.map[from].armies >= 2 ? from : null;
      fxEvents.push({ type: "bounce", country: to });
      fxEvents.push({ type: "float", country: to, text: `+${move}`, color: "#86efac" });
      addLog(st, `${p.name} movió ${move} a ${to}.`);
      return { changed: true, fxEvents, sfx: "place" };
    }

    case "FINISH_ATTACK": {
      if (st.phase !== "attack" || st.pendingConquest) return { changed: false, fxEvents, sfx };
      st.phase = "fortify";
      st.selectedCountry = null;
      st.battle = null;
      st.lastRollSummary = null;
      st.fortifyLocked = {};
      return { changed: true, fxEvents, sfx: null };
    }

    case "FORTIFY_MOVE": {
      if (st.phase !== "fortify") return { changed: false, fxEvents, sfx };
      const { from, to, amount } = action;
      if (!st.map[from] || !st.map[to]) return { changed: false, fxEvents, sfx };
      if (st.map[from].owner !== p.id || st.map[to].owner !== p.id) return { changed: false, fxEvents, sfx };
      if (from === to) return { changed: false, fxEvents, sfx };
      const isAir = Boolean(action.air);
      if (isAir) {
        if (!st.tactical || (st.tactical.airCharges || 0) <= 0) return { changed: false, fxEvents, sfx };
      } else if (!COUNTRIES[from].neighbors.includes(to)) {
        return { changed: false, fxEvents, sfx };
      }
      const maxMove = isAir
        ? Math.min(AIRLIFT_MAX_TROOPS, movableArmiesForFortify(st, from))
        : movableArmiesForFortify(st, from);
      if (maxMove <= 0) return { changed: false, fxEvents, sfx };
      const move = Math.max(1, Math.min(maxMove, Number(amount) || 1));
      if (isAir) st.tactical.airCharges -= 1;
      st.map[from].armies -= move;
      st.map[to].armies += move;
      if (st.fortifyMode === "strict") {
        if (!st.fortifyLocked) st.fortifyLocked = {};
        st.fortifyLocked[to] = (st.fortifyLocked[to] || 0) + move;
      }
      addLog(st, `${p.name} ${isAir ? "trasladó por aire" : "reagrupó"} ${move}: ${from} → ${to}.`);
      if (movableArmiesForFortify(st, from) <= 0) st.selectedCountry = null;
      fxEvents.push({ type: "bounce", country: from });
      fxEvents.push({ type: "bounce", country: to });
      fxEvents.push({ type: "float", country: from, text: `-${move}`, color: "#cbd5e1" });
      fxEvents.push({ type: "float", country: to, text: `+${move}`, color: "#86efac" });
      return { changed: true, fxEvents, sfx: "supply" };
    }

    case "ADVANCE_TURN": {
      if (st.phase !== "fortify") return { changed: false, fxEvents, sfx };
      advanceTurnInternal(st, fxEvents);
      return { changed: true, fxEvents, sfx: st.online ? "turn" : null };
    }

    case "TIMEOUT_TURN": {
      if (st.pendingConquest) {
        const { from, to, minMove } = st.pendingConquest;
        st.map[from].armies -= minMove;
        st.map[to].armies = minMove;
        st.pendingConquest = null;
      }
      if (st.phase === "setup1" || st.phase === "setup2" || st.phase === "reinforce") {
        const owned = ownedCountries(st, p.id);
        const eligible = owned.filter((c) => canReceiveReinforcements(st, c));
        const pool = eligible.length > 0 ? eligible : owned;
        if (st.continentPending) {
          for (const [contName, qty] of Object.entries(st.continentPending)) {
            if (qty > 0) {
              const target = pool.find((c) => COUNTRIES[c].continent === contName)
                || owned.find((c) => COUNTRIES[c].continent === contName)
                || pool[0];
              if (target) st.map[target].armies += qty;
            }
          }
          st.continentPending = {};
        }
        if (st.pendingArmies > 0 && pool.length > 0) {
          st.map[pool[0]].armies += st.pendingArmies;
          st.pendingArmies = 0;
        }
      }
      st.battle = null;
      st.selectedCountry = null;
      st.undoStack = [];
      addLog(st, `⏱ Tiempo agotado: pasa el turno de ${p.name}.`);
      advanceTurnInternal(st, fxEvents);
      return { changed: true, fxEvents, sfx: "turn" };
    }

    default:
      return { changed: false, fxEvents, sfx };
  }
}
