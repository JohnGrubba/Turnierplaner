const GAMES = {
  schnapsen: {
    key: 'schnapsen',
    label: '2er Schnapsen',
    shortLabel: 'Schnapsen',
    icon: '♠',
    color: '#7c3aed',
    // Terminology: Partie (bis 66 Augen, 1-3 Spielpunkte) -> Bummerl (bis 7 Spielpunkte)
    // -> Match (bis zur konfigurierbaren Zahl gewonnener Bummerl, 1-3).
    // Entered are only the per-Bummerl scores (e.g. 7:2), never individual parties.
    defaults: { setTarget: 66, winByTwo: false, setsToWin: 2, bummerlTarget: 2, pointsWin: 2, pointsLoss: 0, goalsToWinSet: 66 },
    setTargetLabel: 'Partie-Ziel (nur zur Erklärung)',
    scoreLabel1: 'Spielpunkte',
    scoreLabel2: 'Spielpunkte',
    setNoun: 'Bummerl',
    help: '2er Schnapsen: Ein Match wird auf eine konfigurierbare Zahl gewonnener Bummerl gespielt (1–3, im Turnier meist 2). Ein Bummerl besteht aus mehreren Partien bis 66 Augen – pro Partie gibt es 1–3 Spielpunkte (Verlierer 33+ Augen: 1, unter 33: 2 „Schneider“, 0: 3 „Schwarz“). Eingegeben wird für jedes Bummerl nur sein Spielpunkte-Endstand (z. B. 7:2 oder 5:7) – die einzelnen Partien werden nie eingetragen. Wer die Zielzahl an Bummerln erreicht, gewinnt das Match. Tabellen-Ranking: Siege → Punktedifferenz (Spielpunkte) → Direktvergleich.',
    example: 'Bummerl 1: 7:2 · Bummerl 2: 5:7 · Bummerl 3: 7:4  →  Matchstand 2:1 Bummerl',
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
  if (gameKey === 'schnapsen') { base.setTarget = 66; base.setsToWin = Math.min(3, Math.max(1, parseInt(base.setsToWin, 10) || 2)); base.bummerlTarget = base.setsToWin; }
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
  if (gameKey === 'schnapsen') return hi >= 7 && lo < 7;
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
  const hi = Math.max(a, b); const lo = Math.min(a, b);
  if (gameKey === 'schnapsen') return true; // any non-completed Bummerl score can be an intermediate state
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

  // Schnapsen: entered are the per-Bummerl Spielpunkte scores (e.g. 7:2, 5:7),
  // never individual parties. Match is won at the configured number of won Bummerl (1-3).
  if (gameKey === 'schnapsen') {
    const target = cfg.setsToWin;
    const setWinners = [];
    const setAwards = [];
    let bWins1 = 0; let bWins2 = 0; let pts1 = 0; let pts2 = 0;
    for (let i = 0; i < clean.length; i++) {
      const a = clean[i].s1; const b = clean[i].s2;
      if (bWins1 >= target || bWins2 >= target) {
        return { valid: false, error: 'Das Match war bereits entschieden – bitte keine weiteren Bummerl eintragen.' };
      }
      const hi = Math.max(a, b); const lo = Math.min(a, b);
      const completed = hi >= 7 && lo < 7;
      if (completed) {
        if (hi > 9) {
          return { valid: false, error: 'Ungültiger Bummerlstand ' + a + ':' + b + ' – ein Bummerl endet bei 7 Spielpunkten (maximal 9 durch eine 3-Punkte-Partie).' };
        }
        const side = a > b ? 1 : 2;
        setWinners.push(side); setAwards.push(side);
        if (side === 1) bWins1++; else bWins2++;
        pts1 += a; pts2 += b;
      } else {
        const isLast = i === clean.length - 1;
        if (!isLast || !opts.allowPartialLast) {
          if (a >= 7 && b >= 7) {
            return { valid: false, error: 'Bummerl ' + (i + 1) + ' (' + a + ':' + b + ') ist ungültig – beide Spieler können nicht 7 oder mehr Spielpunkte haben, das Bummerl endet beim ersten Erreichen von 7.' };
          }
          return { valid: false, error: 'Bummerl ' + (i + 1) + ' ist noch nicht beendet (Stand ' + a + ':' + b + ') – ein Bummerl endet bei 7 Spielpunkten. Für einen Zwischenstand speichere als „Live“.' };
        }
        setWinners.push(null); setAwards.push(0);
        pts1 += a; pts2 += b;
      }
    }
    const winnerSide0 = bWins1 >= target ? 1 : (bWins2 >= target ? 2 : null);
    if (!winnerSide0 && !opts.allowUnfinished) {
      return {
        valid: false,
        error: 'Das Match ist noch nicht entschieden: Bummerlstand ' + bWins1 + ':' + bWins2 + '. Benötigt werden ' + target + ' gewonnene Bummerl (z. B. 7:2 pro Bummerl eintragen). Für einen Zwischenstand speichere als „Live“.',
        clean, setWinners, setAwards, wins1: bWins1, wins2: bWins2, points1: pts1, points2: pts2, winnerSide: null,
      };
    }
    return { valid: true, clean, setWinners, setAwards, wins1: bWins1, wins2: bWins2, points1: pts1, points2: pts2, winnerSide: winnerSide0 };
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
    if (a >= 7 && b >= 7) return 'Beim Schnapsen können nicht beide Spieler 7 oder mehr Spielpunkte in einem Bummerl haben.';
    return 'Bummerl ' + a + ':' + b + ' ist noch nicht beendet – eine Seite muss 7 Spielpunkte erreichen.';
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
