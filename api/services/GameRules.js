const GAMES = {
  schnapsen: {
    key: 'schnapsen',
    label: '2er Schnapsen',
    shortLabel: 'Schnapsen',
    icon: '♠',
    color: '#7c3aed',
    defaults: { setTarget: 66, winByTwo: false, setsToWin: 7, bummerlTarget: 7, pointsWin: 2, pointsLoss: 0, goalsToWinSet: 66 },
    setTargetLabel: 'Punkteziel pro Spiel (z. B. 66)',
    scoreLabel1: 'Augen',
    scoreLabel2: 'Augen',
    setNoun: 'Partie',
    help: '2er Schnapsen wird auf Bummerl gespielt (fix 7): Ein Match besteht aus mehreren Partien bis 66 Augen, der Sieger jeder Partie erhält 1–3 Bummerl (Verlierer 33+ Augen: 1, unter 33: 2 „Schneider“, 0: 3 „Schwarz“). Eingegeben wird nur der fertige Bummerl-Endstand des Matchs (z. B. 7:3) – die einzelnen Partien werden nicht eingetragen. Wer 7 Bummerl erreicht, gewinnt das Match. In der Tabelle zählt bei Gleichstand die Bummerldifferenz.',
    example: 'Bummerl-Endstand: 7:1 · 7:3 · 5:7  →  Seite mit 7 gewinnt das Match',
  },
  tischtennis: {
    key: 'tischtennis',
    label: 'Tischtennis',
    shortLabel: 'Tischtennis',
    icon: '◉',
    color: '#0284c7',
    defaults: { setTarget: 11, winByTwo: true, setsToWin: 3, pointsWin: 2, pointsLoss: 0, goalsToWinSet: 11 },
    setTargetLabel: 'Punkteziel pro Satz (z. B. 11)',
    scoreLabel1: 'Punkte',
    scoreLabel2: 'Punkte',
    setNoun: 'Satz',
    help: 'Tischtennis: Ein Satz geht bis 11 Punkte, bei Gleichstand wird um 2 verlängert (z. B. 12:10, 13:11). Das Match endet nach der Zielanzahl gewonnener Sätze (Standard: 3 – also „Best of 5“).',
    example: '11 : 7  ·  9 : 11  ·  11 : 5  ·  11 : 8  →  Matchstand 3 : 1',
  },
  drehfussball: {
    key: 'drehfussball',
    label: 'Drehfußball',
    shortLabel: 'Drehfußball',
    icon: '⚽',
    color: '#059669',
    defaults: { setTarget: 5, winByTwo: false, setsToWin: 2, pointsWin: 2, pointsLoss: 0, goalsToWinSet: 5 },
    setTargetLabel: 'Toreziel pro Spiel (z. B. 5 oder 10)',
    scoreLabel1: 'Tore',
    scoreLabel2: 'Tore',
    setNoun: 'Spiel',
    help: 'Drehfußball (Tischfußball): Ein Spiel geht bis zum Toreziel (Standard: 5 Tore, im Turnierbetrieb oft 10). Trage die Tore pro Spiel ein. Das Match endet nach der Zielanzahl gewonnener Spiele (Standard: 2 – also „Best of 3“). Als Teilnehmer kannst du einzelne Spieler oder feste Teams (z. B. „Lisa & Jonas“) anlegen.',
    example: '5 : 3  ·  4 : 5  ·  5 : 1  →  Matchstand 2 : 1',
  },
};

function normalizeScoring(gameKey, raw) {
  const base = Object.assign({}, (GAMES[gameKey] || GAMES.tischtennis).defaults, raw || {});
  base.setTarget = Math.max(1, parseInt(base.setTarget, 10) || base.setTarget || 11);
  if (gameKey === 'schnapsen') { base.setTarget = 66; base.setsToWin = 7; base.bummerlTarget = 7; }
  else base.setsToWin = Math.max(1, parseInt(base.setsToWin, 10) || 2);
  base.pointsWin = (base.pointsWin === undefined || base.pointsWin === null || base.pointsWin === '') ? 2 : Number(base.pointsWin);
  base.pointsLoss = (base.pointsLoss === undefined || base.pointsLoss === null || base.pointsLoss === '') ? 0 : Number(base.pointsLoss);
  base.winByTwo = !!base.winByTwo;
  base.goalsToWinSet = base.setTarget;
  return base;
}

function isCompleteSet(gameKey, cfg, a, b) {
  if (a === null || b === null || a === undefined || b === undefined) return false;
  const hi = Math.max(a, b); const lo = Math.min(a, b);
  if (hi === lo) return false;
  if (gameKey === 'tischtennis') {
    if (cfg.winByTwo) {
      if (hi < cfg.setTarget) return false;
      if (hi === cfg.setTarget) return lo <= cfg.setTarget - 2;
      return hi - lo === 2;
    }
    return hi === cfg.setTarget && lo < cfg.setTarget;
  }
  if (gameKey === 'schnapsen') return hi >= 66 && lo < 66;
  // drehfussball
  if (cfg.winByTwo) {
    if (hi < cfg.setTarget) return false;
    if (hi === cfg.setTarget) return lo <= cfg.setTarget - 2;
    return hi - lo === 2;
  }
  return hi === cfg.setTarget && lo < cfg.setTarget;
}

function isPartialSet(gameKey, cfg, a, b) {
  if (a === null || b === null || a === undefined || b === undefined) return false;
  if (isCompleteSet(gameKey, cfg, a, b)) return false;
  if (gameKey === 'schnapsen') return a < 66 && b < 66;
  const hi = Math.max(a, b); const lo = Math.min(a, b);
  if (cfg.winByTwo) {
    // reachable in-progress states: still below target, or in the deuce zone (diff < 2)
    if (hi < cfg.setTarget) return true;
    return (hi - lo) < 2;
  }
  // race-to-target games (Drehfußball): in progress while nobody reached the target yet
  return hi < cfg.setTarget;
}

/**
 * Validate a list of sets.
 * opts.allowPartialLast – last set may be incomplete (live score).
 * opts.allowUnfinished  – match winner need not be decided yet (live).
 * Returns {valid, error, setWinners:[1|2|null], wins1, wins2, winnerSide (1|2|null)}
 */
function evaluateSets(gameKey, rawCfg, sets, opts) {
  opts = opts || {};
  const cfg = normalizeScoring(gameKey, rawCfg);
  if (!Array.isArray(sets)) return { valid: false, error: 'Bitte mindestens einen Satz / ein Spiel eintragen.' };
  const clean = [];
  for (const s of sets) {
    const a = s.s1 === '' || s.s1 === null || s.s1 === undefined ? null : Number(s.s1);
    const b = s.s2 === '' || s.s2 === null || s.s2 === undefined ? null : Number(s.s2);
    if (a === null && b === null) continue;
    if (a === null || b === null || !Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) {
      return { valid: false, error: 'Bitte für jeden Satz beide Werte als ganze Zahlen eintragen (oder Zeile löschen).' };
    }
    if (gameKey === 'schnapsen' && a > 120 || gameKey !== 'schnapsen' && (a > 99 || b > 99)) {
      // still allow, fallthrough to completeness checks below
    }
    clean.push({ s1: a, s2: b });
  }
  if (!clean.length) return { valid: false, error: 'Bitte mindestens einen Satz / ein Spiel eintragen.' };
  if (clean.length > 15) return { valid: false, error: 'Zu viele Sätze eingetragen.' };

  // Schnapsen: only the final Bummerl score is entered (e.g. 7:3), no individual parties.
  if (gameKey === 'schnapsen') {
    if (clean.length !== 1) {
      return { valid: false, error: 'Bitte nur den Bummerl-Endstand des Matchs eingeben (z. B. 7:3) – nicht die einzelnen Partien.' };
    }
    const a = clean[0].s1; const b = clean[0].s2;
    if (a >= 7 && b >= 7) {
      return { valid: false, error: 'Beide Spieler können nicht 7 oder mehr Bummerl haben – das Match endet, sobald jemand 7 erreicht.' };
    }
    const hi = Math.max(a, b);
    if (hi > 9) {
      return { valid: false, error: 'Ungültiger Bummerlstand ' + a + ':' + b + ' – möglich sind maximal 9 Bummerl (6 + 3 durch eine Schwarz-Partie).' };
    }
    const winnerSide = a >= 7 ? 1 : (b >= 7 ? 2 : null);
    if (!winnerSide && !opts.allowUnfinished) {
      return {
        valid: false,
        error: 'Das Match ist noch nicht entschieden: Es steht ' + a + ':' + b + ' Bummerl. Benötigt werden 7 Bummerl. Für einen Zwischenstand speichere als „Live“.',
        clean, setWinners: [null], setAwards: [0], wins1: a, wins2: b, winnerSide: null,
      };
    }
    return { valid: true, clean, setWinners: [winnerSide], setAwards: [winnerSide ? Math.min(a, b) : 0], wins1: a, wins2: b, winnerSide };
  }

  const setWinners = [];
  const setAwards = [];
  let wins1 = 0; let wins2 = 0;
  for (let i = 0; i < clean.length; i++) {
    const { s1: a, s2: b } = clean[i];
    const last = i === clean.length - 1;
    if (wins1 >= cfg.setsToWin || wins2 >= cfg.setsToWin) {
      return { valid: false, error: 'Das Match war bereits entschieden – bitte keine weiteren Sätze eintragen.' };
    }
    if (isCompleteSet(gameKey, cfg, a, b)) {
      const side = a > b ? 1 : 2;
      setWinners.push(side);
      let award = 1;
      if (gameKey === 'schnapsen') {
        const loserAugen = Math.min(a, b);
        award = loserAugen === 0 ? 3 : (loserAugen < 33 ? 2 : 1);
      }
      setAwards.push(award);
      if (side === 1) wins1 += award; else wins2 += award;
    } else if (last && opts.allowPartialLast) {
      if (!isPartialSet(gameKey, cfg, a, b)) {
        return { valid: false, error: setErrorText(gameKey, cfg, a, b) };
      }
      setWinners.push(null);
      setAwards.push(0);
    } else {
      return { valid: false, error: setErrorText(gameKey, cfg, a, b) };
    }
  }
  const winnerSide = wins1 >= cfg.setsToWin ? 1 : (wins2 >= cfg.setsToWin ? 2 : null);
  if (!winnerSide && !opts.allowUnfinished) {
    return {
      valid: false,
      error: 'Das Match ist noch nicht entschieden: Es steht ' + wins1 + ':' + wins2 + ' ' + (gameKey === 'schnapsen' ? 'Bummerl' : '') + '. Benötigt werden ' + cfg.setsToWin + ' ' + (gameKey === 'schnapsen' ? 'Bummerl' : (gameKey === 'tischtennis' ? 'Satzgewinne' : 'Spielgewinne')) + '. Für einen Zwischenstand speichere als „Live“.',
      clean, setWinners, setAwards, wins1, wins2, winnerSide: null,
    };
  }
  return { valid: true, clean, setWinners, setAwards, wins1, wins2, winnerSide };
}

function setErrorText(gameKey, cfg, a, b) {
  if (gameKey === 'tischtennis') {
    if (a === b) return 'Satz ' + a + ':' + b + ' ist ungültig – gleichauf kann ein Satz nicht enden.';
    const hi = Math.max(a, b); const lo = Math.min(a, b);
    if (hi < cfg.setTarget) return 'Satz ' + a + ':' + b + ' ist noch nicht beendet (Ziel: ' + cfg.setTarget + ' Punkte, mit 2 Abstand).';
    if (cfg.winByTwo && hi === cfg.setTarget && lo === cfg.setTarget - 1) return 'Satz ' + a + ':' + b + ' ist noch nicht beendet – bei ' + (cfg.setTarget - 1) + ':' + (cfg.setTarget - 1) + ' wird um 2 verlängert.';
    return 'Satz ' + a + ':' + b + ' wäre bereits früher beendet gewesen – bitte prüfen.';
  }
  if (gameKey === 'schnapsen') {
    if (a >= 66 && b >= 66) return 'Beim Schnapsen können nicht beide 66 oder mehr Punkte haben.';
    return 'Partie ' + a + ':' + b + ' ist noch nicht beendet – eine Seite muss 66 Augen erreichen.';
  }
  // drehfussball
  if (a === b) return 'Spielstand ' + a + ':' + b + ' ist ungültig.';
  const hi = Math.max(a, b);
  if (cfg.winByTwo) {
    if (hi < cfg.setTarget) return 'Spiel ' + a + ':' + b + ' ist noch nicht beendet (Ziel: ' + cfg.setTarget + ' Tore).';
    return 'Spiel ' + a + ':' + b + ' wäre bereits früher beendet gewesen – bitte prüfen.';
  }
  if (hi > cfg.setTarget) return 'Spiel ' + a + ':' + b + ' ist ungültig – das Spiel endet bei ' + cfg.setTarget + ' Toren.';
  return 'Spiel ' + a + ':' + b + ' ist noch nicht beendet (Ziel: ' + cfg.setTarget + ' Tore).';
}

module.exports = {
  GAMES,
  normalizeScoring,
  isCompleteSet,
  evaluateSets,
};
