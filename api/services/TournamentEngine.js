/* eslint-disable no-await-in-loop */

function err(message, statusCode) {
  const e = new Error(message);
  e.statusCode = statusCode || 400;
  return e;
}

function nextPow2(n) { let s = 1; while (s < n) s *= 2; return s; }
function isPow2(n) { return n > 0 && (n & (n - 1)) === 0; }

function seedOrder(size) {
  if (size === 1) return [1];
  const prev = seedOrder(size / 2);
  const out = [];
  for (const s of prev) { out.push(s); out.push(size + 1 - s); }
  return out;
}

function roundInfo(matchCount) {
  if (matchCount === 1) return { stage: 'final', label: 'Finale' };
  if (matchCount === 2) return { stage: 'semifinal', label: 'Halbfinale' };
  if (matchCount === 4) return { stage: 'quarterfinal', label: 'Viertelfinale' };
  if (matchCount === 8) return { stage: 'round-of-16', label: 'Achtelfinale' };
  if (matchCount === 16) return { stage: 'round-of-32', label: 'Sechzehntelfinale' };
  return { stage: 'round-of-' + (matchCount * 2), label: 'Runde der ' + (matchCount * 2) };
}

function groupLetters(count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    let n = i; let s = '';
    do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
    out.push(s);
  }
  return out;
}

/** Circle-method round robin. ids may be odd -> bye pairs contain null. Returns rounds: [[ [a,b], ...], ...] */
function circleRounds(ids) {
  const players = ids.slice();
  if (players.length % 2 === 1) players.push(null);
  const n = players.length;
  const rounds = [];
  let arr = players.slice();
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) pairs.push([arr[i], arr[n - 1 - i]]);
    rounds.push(pairs);
    // rotate all but first
    const rest = arr.slice(1);
    rest.unshift(rest.pop());
    arr = [arr[0]].concat(rest);
  }
  return rounds;
}

function distributeSnake(ids, groupCount) {
  const groups = [];
  for (let i = 0; i < groupCount; i++) groups.push([]);
  ids.forEach((id, idx) => {
    const row = Math.floor(idx / groupCount);
    const col = idx % groupCount;
    const g = row % 2 === 0 ? col : (groupCount - 1 - col);
    groups[g].push(id);
  });
  return groups;
}

// ------------------------- propagation -------------------------

async function fetchMatch(id) {
  if (!id) return null;
  return Match.findOne({ id }).populate('player1').populate('player2').populate('winner');
}
async function fetchMatchRaw(id) {
  if (!id) return null;
  return Match.findOne({ id });
}

async function assertOutcomeCanBeCleared(matchId, seen) {
  seen = seen || new Set();
  if (!matchId || seen.has(matchId)) return;
  seen.add(matchId);
  const m = await fetchMatchRaw(matchId);
  if (!m) return;
  if (m.status === 'done' && ((m.sets && m.sets.length) || m.isWalkover)) {
    throw err('Ein Folgepiel wurde bereits gespielt. Bitte zuerst dessen Ergebnis zurücksetzen.', 409);
  }
  if (m.status === 'live' && m.sets && m.sets.length) {
    throw err('Ein Folgepiel hat bereits einen Live-Zwischenstand. Bitte zuerst diesen zurücksetzen.', 409);
  }
  if (m.status === 'bye' || m.status === 'void') {
    await assertOutcomeCanBeCleared(m.nextMatch, seen);
    await assertOutcomeCanBeCleared(m.loserNextMatch, seen);
  }
}

async function clearOutcomePropagation(match) {
  if (!match) return;
  if (match.stage === 'grand-final' && match.nextMatch) {
    const reset = await fetchMatchRaw(match.nextMatch);
    if (reset) {
      await Match.updateOne({ id: reset.id }).set({
        player1: null, player2: null, winner: null,
        slot1Decided: false, slot2Decided: false, status: 'pending', sets: [], score1: null, score2: null,
      });
    }
  }
  if (match.nextMatch && match.nextMatchSlot) {
    await clearSlot(match.nextMatch, match.nextMatchSlot);
  }
  if (match.loserNextMatch && match.loserNextMatchSlot) {
    await clearSlot(match.loserNextMatch, match.loserNextMatchSlot);
  }
}

async function clearSlot(targetId, slot) {
  const t = await fetchMatchRaw(targetId);
  if (!t) return;
  if (t.status === 'bye' || t.status === 'void') {
    await clearOutcomePropagation(t);
  }
  const upd = slot === 1
    ? { player1: null, slot1Decided: false }
    : { player2: null, slot2Decided: false };
  // if this match had an auto winner it is now invalid
  if (t.status === 'bye' || t.status === 'void') { upd.winner = null; upd.status = 'pending'; }
  await Match.updateOne({ id: t.id }).set(upd);
  const t2 = await fetchMatchRaw(t.id);
  const status = (t2.player1 && t2.player2) ? 'ready' : 'pending';
  if (t2.status !== 'done' && t2.status !== 'live') {
    await Match.updateOne({ id: t.id }).set({ status });
  }
}

async function propagateOutcome(match) {
  const m = await fetchMatchRaw(match.id);
  if (!m) return;
  const winnerId = m.winner || null;
  const loserId = winnerId ? (String(m.player1) === String(winnerId) ? m.player2 : m.player1) : null;

  if (m.stage === 'grand-final' && m.nextMatch) {
    const reset = await fetchMatchRaw(m.nextMatch);
    if (reset) {
      if (winnerId && String(winnerId) === String(m.player2)) {
        // Loser-bracket champion won the first final -> reset match
        await Match.updateOne({ id: reset.id }).set({
          player1: m.player1, player2: winnerId,
          slot1Decided: true, slot2Decided: true, status: 'ready',
        });
      } else if (winnerId && String(winnerId) === String(m.player1)) {
        await Match.updateOne({ id: reset.id }).set({
          player1: null, player2: null, winner: null,
          slot1Decided: true, slot2Decided: true, status: 'void', sets: [], score1: null, score2: null,
        });
      }
    }
    return;
  }
  if (m.nextMatch && m.nextMatchSlot) await placeIntoSlot(m.nextMatch, m.nextMatchSlot, winnerId);
  if (m.loserNextMatch && m.loserNextMatchSlot) await placeIntoSlot(m.loserNextMatch, m.loserNextMatchSlot, loserId);
}

async function placeIntoSlot(targetId, slot, playerId) {
  const t = await fetchMatchRaw(targetId);
  if (!t) return;
  if (t.status === 'bye' || t.status === 'void') {
    await clearOutcomePropagation(t);
    await Match.updateOne({ id: t.id }).set({ winner: null, status: 'pending', sets: [], score1: null, score2: null, isWalkover: false });
  }
  const upd = {};
  if (slot === 1) { upd.player1 = playerId || null; upd.slot1Decided = true; }
  else { upd.player2 = playerId || null; upd.slot2Decided = true; }
  await Match.updateOne({ id: t.id }).set(upd);
  const t2 = await fetchMatchRaw(t.id);
  if (t2.slot1Decided && t2.slot2Decided) {
    if (!t2.player1 && !t2.player2) {
      await Match.updateOne({ id: t.id }).set({ status: 'void', winner: null });
      await propagateOutcome(t2);
    } else if (!t2.player1 || !t2.player2) {
      const w = t2.player1 || t2.player2;
      await Match.updateOne({ id: t.id }).set({ status: 'bye', winner: w, sets: [], score1: null, score2: null });
      await propagateOutcome(t2);
    } else if (t2.status === 'pending' || t2.status === 'bye' || t2.status === 'void') {
      await Match.updateOne({ id: t.id }).set({ status: 'ready' });
    }
  }
}

async function settleMatch(matchId) {
  const m = await fetchMatchRaw(matchId);
  if (!m) return;
  if ((m.status === 'done' || m.status === 'bye' || m.status === 'void')) return;
  if (m.slot1Decided && m.slot2Decided && (!m.player1 || !m.player2)) {
    if (!m.player1 && !m.player2) {
      await Match.updateOne({ id: m.id }).set({ status: 'void', winner: null });
    } else {
      await Match.updateOne({ id: m.id }).set({ status: 'bye', winner: m.player1 || m.player2, sets: [] });
    }
    await propagateOutcome(m);
  }
}

// ------------------------- standings -------------------------

function computeStandings(tournament, matches, playerMap) {
  const cfg = GameRules.normalizeScoring(tournament.game, tournament.scoringConfig || {});
  const groups = {};
  const ensure = (g, pid) => {
    if (!groups[g]) groups[g] = {};
    if (!groups[g][pid]) {
      groups[g][pid] = {
        playerId: pid,
        name: (playerMap[pid] && playerMap[pid].name) || ('Spieler ' + pid),
        group: g, played: 0, won: 0, lost: 0, points: 0,
        setsWon: 0, setsLost: 0, pointsFor: 0, pointsAgainst: 0, form: [],
      };
    }
    return groups[g][pid];
  };
  // seed rows from assignment if available
  const assignments = (tournament.formatConfig && tournament.formatConfig.groupAssignments) || {};
  Object.keys(assignments).forEach((g) => {
    (assignments[g] || []).forEach((pid) => ensure(g, pid));
  });

  const sorted = matches.slice().sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0));
  for (const m of sorted) {
    if (m.stage !== 'group' && m.stage !== 'league') continue;
    if (!m.player1 || !m.player2) continue;
    const g = m.groupName || 'Liga';
    const r1 = ensure(g, m.player1);
    const r2 = ensure(g, m.player2);
    if (m.status !== 'done') continue;
    r1.played++; r2.played++;
    const sets = Array.isArray(m.sets) ? m.sets : [];
    sets.forEach((s) => {
      r1.pointsFor += s.s1; r1.pointsAgainst += s.s2;
      r2.pointsFor += s.s2; r2.pointsAgainst += s.s1;
      // Schnapsen: the single set entry IS the final Bummerl score (e.g. 7:3),
      // so Bummerl won/lost are the entered numbers themselves.
      if (tournament.game === 'schnapsen') {
        if (s.s1 !== s.s2) {
          r1.setsWon += s.s1; r1.setsLost += s.s2;
          r2.setsWon += s.s2; r2.setsLost += s.s1;
        }
      } else if (s.s1 > s.s2) { r1.setsWon++; r2.setsLost++; }
      else if (s.s2 > s.s1) { r2.setsWon++; r1.setsLost++; }
    });
    if (m.winner && String(m.winner) === String(m.player1)) {
      r1.won++; r2.lost++; r1.points += cfg.pointsWin; r2.points += cfg.pointsLoss;
      r1.form.push('W'); r2.form.push('L');
    } else if (m.winner && String(m.winner) === String(m.player2)) {
      r2.won++; r1.lost++; r2.points += cfg.pointsWin; r1.points += cfg.pointsLoss;
      r2.form.push('W'); r1.form.push('L');
    }
  }

  const directWinner = (aId, bId) => {
    for (const m of sorted) {
      if ((String(m.player1) === String(aId) && String(m.player2) === String(bId)) ||
          (String(m.player1) === String(bId) && String(m.player2) === String(aId))) {
        if (m.status === 'done' && m.winner) return String(m.winner);
      }
    }
    return null;
  };

  Object.keys(groups).forEach((g) => {
    const rows = Object.values(groups[g]);
    rows.sort((a, b) => {
      // Schnapsen ranking: most wins, then Bummerl point difference, then head-to-head
      if (tournament.game === 'schnapsen') {
        if (b.won !== a.won) return b.won - a.won;
        const bdA = a.setsWon - a.setsLost; const bdB = b.setsWon - b.setsLost;
        if (bdB !== bdA) return bdB - bdA;
        const hwS = directWinner(a.playerId, b.playerId);
        if (hwS && String(hwS) !== String(a.playerId)) return 1;
        if (hwS && String(hwS) === String(a.playerId)) return -1;
        return a.name.localeCompare(b.name, 'de');
      }
      if (b.points !== a.points) return b.points - a.points;
      if (b.won !== a.won) return b.won - a.won;
      const sdA = a.setsWon - a.setsLost; const sdB = b.setsWon - b.setsLost;
      if (sdB !== sdA) return sdB - sdA;
      const pdA = a.pointsFor - a.pointsAgainst; const pdB = b.pointsFor - b.pointsAgainst;
      if (pdB !== pdA) return pdB - pdA;
      if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;
      const hw = directWinner(a.playerId, b.playerId);
      if (hw && String(hw) !== String(a.playerId)) return 1;
      if (hw && String(hw) === String(a.playerId)) return -1;
      return a.name.localeCompare(b.name, 'de');
    });
    rows.forEach((r, i) => { r.rank = i + 1; r.setDiff = r.setsWon - r.setsLost; r.pointDiff = r.pointsFor - r.pointsAgainst; });
    groups[g] = rows;
  });
  return groups;
}

function computeChampion(tournament, matches) {
  const byId = {};
  matches.forEach((m) => { byId[m.id] = m; });
  if (tournament.format === 'double-elimination') {
    const reset = matches.find((m) => m.stage === 'grand-final-reset');
    if (reset && reset.status === 'done' && reset.winner) return reset.winner;
    const gf = matches.find((m) => m.stage === 'grand-final');
    if (gf && gf.status === 'done' && gf.winner && String(gf.winner) === String(gf.player1)) return gf.winner;
    return null;
  }
  const final = matches.find((m) => m.stage === 'final');
  if (final && final.status === 'done' && final.winner) return final.winner;
  // League without playoffs: champion = rank 1 once everything is played
  if (tournament.format === 'round-robin' && !hasPlayoffMatches(matches)) {
    const league = matches.filter((m) => m.stage === 'league');
    if (league.length && league.every((m) => m.status === 'done' || m.status === 'bye' || m.status === 'void')) {
      const playerMap = {};
      matches.forEach((m) => {
        if (m.player1 && m.player1.name) playerMap[m.player1] = m.player1;
        if (m.player2 && m.player2.name) playerMap[m.player2] = m.player2;
      });
      // playerMap keys may be objects if populated; normalise below in serializer instead.
      // Here matches are raw-record style with populate applied by caller where needed.
      return null; // computed properly in serializeTournamentDetail end & refreshStatus via standings
    }
  }
  return null;
}

function hasPlayoffMatches(matches) {
  return matches.some((m) => ['final', 'semifinal', 'quarterfinal', 'third-place'].indexOf(m.stage) >= 0 || String(m.stage).indexOf('round-of') === 0);
}

async function refreshTournamentStatus(tournamentId) {
  const t = await Tournament.findOne({ id: tournamentId });
  if (!t || t.status === 'archived') return t;
  const matches = await Match.find({ tournament: tournamentId }).sort('orderIndex ASC');
  const count = matches.length;
  const doneCount = matches.filter((m) => m.status === 'done' || m.status === 'bye').length;
  let champion = computeChampion(t, matches);
  if (!champion && t.format === 'round-robin' && !hasPlayoffMatches(matches) && count > 0 &&
      matches.every((m) => m.status === 'done' || m.status === 'bye' || m.status === 'void')) {
    const players = await Player.find({ id: t.participantOrder || [] });
    const playerMap = {};
    players.forEach((p) => { playerMap[p.id] = p; });
    const standings = computeStandings(t, matches, playerMap);
    const first = (standings.Liga || Object.values(standings)[0] || [])[0];
    if (first) champion = first.playerId;
  }
  let status = t.status;
  if (champion) status = 'finished';
  else if (t.status === 'finished') status = hasPlayoffMatches(matches) ? 'knockout' : 'active';
  else if (hasPlayoffMatches(matches) && t.status === 'active') status = 'knockout';
  if (status !== t.status) {
    await Tournament.updateOne({ id: t.id }).set({ status });
    return Tournament.findOne({ id: t.id });
  }
  return t;
}

// ------------------------- creation helpers -------------------------

let orderCounter = 0;
async function createMatch(data) {
  orderCounter++;
  return Match.create(Object.assign({ orderIndex: orderCounter }, data)).fetch();
}

async function generateGroupMatches(tournament, participantIds) {
  const fc = tournament.formatConfig || {};
  const groupSize = Math.max(2, parseInt(fc.groupSize, 10) || 4);
  const groupCount = Math.max(1, Math.ceil(participantIds.length / groupSize));
  if (groupCount > 26) throw err('Zu viele Gruppen – bitte Gruppengröße erhöhen.');
  const groups = distributeSnake(participantIds, groupCount);
  for (const g of groups) {
    if (g.length < 2) throw err('Ein Gruppenspiel braucht mindestens 2 Spieler pro Gruppe. Bitte Gruppengröße anpassen (z. B. größere Gruppen).');
  }
  const letters = groupLetters(groupCount);
  const assignments = {};
  let matchNumber = 0;
  orderCounter = 0;
  for (let gi = 0; gi < groups.length; gi++) {
    assignments[letters[gi]] = groups[gi];
    const rounds = circleRounds(groups[gi]);
    for (let r = 0; r < rounds.length; r++) {
      for (const pair of rounds[r]) {
        if (!pair[0] || !pair[1]) continue;
        matchNumber++;
        await createMatch({
          tournament: tournament.id, stage: 'group', stageLabel: 'Gruppe ' + letters[gi],
          groupName: letters[gi], roundNumber: r + 1, bracket: 'group', matchNumber,
          player1: pair[0], player2: pair[1],
          slot1Decided: true, slot2Decided: true, status: 'ready',
        });
      }
    }
  }
  await Tournament.updateOne({ id: tournament.id }).set({
    formatConfig: Object.assign({}, fc, { groupAssignments: assignments, groupCount }),
  });
  return assignments;
}

async function generateLeagueMatches(tournament, participantIds) {
  if (participantIds.length < 2) throw err('Mindestens 2 Teilnehmer nötig.');
  const rounds = circleRounds(participantIds);
  orderCounter = 0;
  let matchNumber = 0;
  for (let r = 0; r < rounds.length; r++) {
    for (const pair of rounds[r]) {
      if (!pair[0] || !pair[1]) continue;
      matchNumber++;
      await createMatch({
        tournament: tournament.id, stage: 'league', stageLabel: 'Liga · Runde ' + (r + 1),
        groupName: 'Liga', roundNumber: r + 1, bracket: 'league', matchNumber,
        player1: pair[0], player2: pair[1],
        slot1Decided: true, slot2Decided: true, status: 'ready',
      });
    }
  }
  const fc = Object.assign({}, tournament.formatConfig || {}, { groupAssignments: { Liga: participantIds } });
  await Tournament.updateOne({ id: tournament.id }).set({ formatConfig: fc });
}

async function generateSingleElimination(tournament, entrants, opts) {
  opts = opts || {};
  if (entrants.length < 2) throw err('Mindestens 2 Teilnehmer für die K.-o.-Phase nötig.');
  const size = nextPow2(entrants.length);
  const rounds = Math.log2(size);
  const byRound = []; // array of match records
  const createdIds = [];
  const startOrder = orderCounter;
  // first round
  const order = seedOrder(size);
  const first = [];
  for (let i = 0; i < size / 2; i++) {
    const s1 = order[i * 2]; const s2 = order[i * 2 + 1];
    const p1 = entrants[s1 - 1] || null;
    const p2 = entrants[s2 - 1] || null;
    const info = roundInfo(size / 2);
    const m = await createMatch({
      tournament: tournament.id, stage: info.stage, stageLabel: info.label,
      bracket: opts.bracket || 'knockout', roundNumber: 1, matchNumber: i + 1,
      player1: p1, player2: p2, slot1Decided: true, slot2Decided: true,
      status: (p1 && p2) ? 'ready' : 'pending',
    });
    first.push(m); createdIds.push(m.id);
  }
  byRound.push(first);
  for (let r = 2; r <= rounds; r++) {
    const count = size / Math.pow(2, r);
    const info = roundInfo(count);
    const arr = [];
    for (let i = 0; i < count; i++) {
      const m = await createMatch({
        tournament: tournament.id, stage: info.stage, stageLabel: info.label,
        bracket: opts.bracket || 'knockout', roundNumber: r, matchNumber: i + 1,
        status: 'pending',
      });
      arr.push(m); createdIds.push(m.id);
    }
    byRound.push(arr);
  }
  let thirdPlace = null;
  if (opts.thirdPlace && rounds >= 2) {
    thirdPlace = await createMatch({
      tournament: tournament.id, stage: 'third-place', stageLabel: 'Spiel um Platz 3',
      bracket: 'third-place', roundNumber: rounds, matchNumber: 1, status: 'pending',
    });
    createdIds.push(thirdPlace.id);
  }
  // links
  for (let r = 0; r < rounds - 1; r++) {
    for (let i = 0; i < byRound[r].length; i++) {
      const nm = byRound[r + 1][Math.floor(i / 2)];
      await Match.updateOne({ id: byRound[r][i].id }).set({ nextMatch: nm.id, nextMatchSlot: (i % 2) + 1 });
    }
  }
  if (thirdPlace && rounds >= 2) {
    const semis = byRound[rounds - 2];
    for (let i = 0; i < semis.length; i++) {
      await Match.updateOne({ id: semis[i].id }).set({ loserNextMatch: thirdPlace.id, loserNextMatchSlot: i + 1 });
    }
  }
  // settle byes in creation order
  for (const id of createdIds) await settleMatch(id);
  return createdIds;
}

async function generateDoubleElimination(tournament, entrants) {
  if (entrants.length < 4) throw err('Doppel-K.o. braucht mindestens 4 Teilnehmer.');
  const size = nextPow2(entrants.length);
  const k = Math.log2(size);
  orderCounter = 0;
  const createdIds = [];
  // Winner bracket
  const wb = [];
  const order = seedOrder(size);
  for (let r = 1; r <= k; r++) {
    const count = size / Math.pow(2, r);
    const info = roundInfo(count);
    const arr = [];
    for (let i = 0; i < count; i++) {
      let p1 = null; let p2 = null; let d1 = false; let d2 = false; let st = 'pending';
      if (r === 1) {
        p1 = entrants[order[i * 2] - 1] || null;
        p2 = entrants[order[i * 2 + 1] - 1] || null;
        d1 = true; d2 = true; st = (p1 && p2) ? 'ready' : 'pending';
      }
      const m = await createMatch({
        tournament: tournament.id, stage: info.stage, stageLabel: info.label,
        bracket: 'winner', roundNumber: r, matchNumber: i + 1,
        player1: p1, player2: p2, slot1Decided: d1, slot2Decided: d2, status: st,
      });
      arr.push(m); createdIds.push(m.id);
    }
    wb.push(arr);
  }
  // Loser bracket rounds: [consolidation, drop, consolidation, drop, ...]
  const lbRounds = []; // {type:'pool'|'drop', matches:[], wbRoundForLosers}
  let poolCount = wb[0].length / 2; // losers of WB round 1 paired
  for (let i = 1; i <= k - 1; i++) {
    const pool = [];
    for (let j = 0; j < poolCount; j++) {
      const m = await createMatch({
        tournament: tournament.id, stage: 'loser-bracket',
        stageLabel: 'Verliererbaum · Runde ' + (lbRounds.length + 1),
        bracket: 'loser', roundNumber: lbRounds.length + 1, matchNumber: j + 1, status: 'pending',
      });
      pool.push(m); createdIds.push(m.id);
    }
    lbRounds.push({ type: 'pool', matches: pool });
    const drop = [];
    for (let j = 0; j < pool.length; j++) {
      const m = await createMatch({
        tournament: tournament.id, stage: 'loser-bracket',
        stageLabel: 'Verliererbaum · Runde ' + (lbRounds.length + 2),
        bracket: 'loser', roundNumber: lbRounds.length + 2, matchNumber: j + 1, status: 'pending',
      });
      drop.push(m); createdIds.push(m.id);
    }
    lbRounds.push({ type: 'drop', matches: drop, wbLoserRound: i + 1 });
    poolCount = drop.length / 2;
  }
  const gf = await createMatch({
    tournament: tournament.id, stage: 'grand-final', stageLabel: 'Grand Final',
    bracket: 'grand-final', roundNumber: k + 1, matchNumber: 1, status: 'pending',
  });
  createdIds.push(gf.id);
  const gf2 = await createMatch({
    tournament: tournament.id, stage: 'grand-final-reset', stageLabel: 'Grand Final · Reset',
    bracket: 'grand-final', roundNumber: k + 2, matchNumber: 1, status: 'pending',
  });
  createdIds.push(gf2.id);

  // WB winner links
  for (let r = 0; r < k - 1; r++) {
    for (let i = 0; i < wb[r].length; i++) {
      await Match.updateOne({ id: wb[r][i].id }).set({
        nextMatch: wb[r + 1][Math.floor(i / 2)].id, nextMatchSlot: (i % 2) + 1,
      });
    }
  }
  // WB final winner -> GF slot1
  await Match.updateOne({ id: wb[k - 1][0].id }).set({ nextMatch: gf.id, nextMatchSlot: 1 });
  await Match.updateOne({ id: gf.id }).set({ nextMatch: gf2.id, nextMatchSlot: null });
  // WB loser links
  // W1 losers -> first pool round paired
  const firstPool = lbRounds[0].matches;
  wb[0].forEach(async () => {});
  for (let i = 0; i < wb[0].length; i++) {
    await Match.updateOne({ id: wb[0][i].id }).set({
      loserNextMatch: firstPool[Math.floor(i / 2)].id, loserNextMatchSlot: (i % 2) + 1,
    });
  }
  // pools (i>1): winners of previous drop paired
  for (let idx = 0; idx < lbRounds.length; idx++) {
    const lr = lbRounds[idx];
    if (lr.type === 'pool' && idx > 0) {
      const prevDrop = lbRounds[idx - 1].matches;
      for (let j = 0; j < lr.matches.length; j++) {
        await Match.updateOne({ id: prevDrop[j * 2].id }).set({ nextMatch: lr.matches[j].id, nextMatchSlot: 1 });
        await Match.updateOne({ id: prevDrop[j * 2 + 1].id }).set({ nextMatch: lr.matches[j].id, nextMatchSlot: 2 });
      }
    }
    if (lr.type === 'drop') {
      const pool = lbRounds[idx - 1].matches;
      const wbLosers = wb[lr.wbLoserRound - 1];
      for (let j = 0; j < lr.matches.length; j++) {
        await Match.updateOne({ id: pool[j].id }).set({ nextMatch: lr.matches[j].id, nextMatchSlot: 1 });
        await Match.updateOne({ id: wbLosers[j].id }).set({ loserNextMatch: lr.matches[j].id, loserNextMatchSlot: 2 });
      }
    }
  }
  // last LB winner -> GF slot2
  const lastLb = lbRounds[lbRounds.length - 1].matches;
  await Match.updateOne({ id: lastLb[0].id }).set({ nextMatch: gf.id, nextMatchSlot: 2 });
  // settle byes
  for (const id of createdIds) await settleMatch(id);
  return createdIds;
}

async function generateKnockoutFromGroups(tournament) {
  const existing = await Match.find({ tournament: tournament.id });
  if (existing.some((m) => m.stage !== 'group')) throw err('Die K.-o.-Phase wurde bereits erstellt.', 409);
  if (!existing.length) throw err('Noch keine Gruppenspiele vorhanden.', 409);
  const players = await Player.find({ id: tournament.participantOrder || [] });
  const playerMap = {};
  players.forEach((p) => { playerMap[p.id] = p; });
  const fresh = await Tournament.findOne({ id: tournament.id });
  const standings = computeStandings(fresh, existing, playerMap);
  const advance = Math.max(1, parseInt((fresh.formatConfig || {}).advancePerGroup, 10) || 2);
  const groupNames = Object.keys(standings).sort();
  const seeds = [];
  for (let rank = 1; rank <= advance; rank++) {
    for (const g of groupNames) {
      const row = (standings[g] || []).find((r) => r.rank === rank);
      if (row) seeds.push(row.playerId);
    }
  }
  if (seeds.length < 2) throw err('Nicht genug qualifizierte Spieler für die K.-o.-Phase.');
  orderCounter = existing.reduce((mx, m) => Math.max(mx, m.orderIndex || 0), 0);
  const third = !!(fresh.formatConfig && fresh.formatConfig.includeThirdPlace);
  await generateSingleElimination(fresh, seeds, { thirdPlace: third, bracket: 'knockout' });
  await Tournament.updateOne({ id: tournament.id }).set({ status: 'knockout' });
  return seeds;
}

async function generatePlayoffsFromLeague(tournament) {
  const fresh = await Tournament.findOne({ id: tournament.id });
  const existing = await Match.find({ tournament: tournament.id });
  if (hasPlayoffMatches(existing)) throw err('Die Playoffs wurden bereits erstellt.', 409);
  const players = await Player.find({ id: fresh.participantOrder || [] });
  const playerMap = {};
  players.forEach((p) => { playerMap[p.id] = p; });
  const standings = computeStandings(fresh, existing, playerMap);
  const rows = standings.Liga || Object.values(standings)[0] || [];
  const wanted = parseInt((fresh.formatConfig || {}).playoffSize, 10) || 4;
  const size = isPow2(wanted) ? wanted : 4;
  if (rows.length < size) throw err('Für ' + size + ' Playoff-Plätze werden mindestens ' + size + ' Spieler in der Liga benötigt.');
  const seeds = rows.slice(0, size).map((r) => r.playerId);
  orderCounter = existing.reduce((mx, m) => Math.max(mx, m.orderIndex || 0), 0);
  const third = !!(fresh.formatConfig && fresh.formatConfig.includeThirdPlace);
  await generateSingleElimination(fresh, seeds, { thirdPlace: third, bracket: 'playoff' });
  await Tournament.updateOne({ id: tournament.id }).set({ status: 'knockout' });
  return seeds;
}

// ------------------------- result submission -------------------------

async function submitResult(tournament, match, sets, opts) {
  opts = opts || {};
  const cfg = GameRules.normalizeScoring(tournament.game, tournament.scoringConfig || {});
  const isLive = !!opts.live;
  const ev = GameRules.evaluateSets(tournament.game, cfg, sets, { allowPartialLast: isLive, allowUnfinished: isLive });
  if (!ev.valid) throw err(ev.error, 400);
  const fresh = await fetchMatchRaw(match.id);
  if (!fresh.player1 || !fresh.player2) throw err('Dieses Spiel hat noch nicht beide Spieler (Platzierung fehlt noch).', 409);
  if (fresh.status === 'bye' || fresh.status === 'void') throw err('Dieses Spiel ist ein Freilos / wird nicht gespielt.', 409);
  if (fresh.status === 'done') {
    await assertOutcomeCanBeCleared(fresh.nextMatch);
    await assertOutcomeCanBeCleared(fresh.loserNextMatch);
    if (fresh.stage === 'grand-final') await assertOutcomeCanBeCleared(fresh.nextMatch);
  }
  if (ev.winnerSide && !opts.liveOnly) {
    // if previously propagated with a different outcome, targets will be overwritten by propagateOutcome
    const winnerId = ev.winnerSide === 1 ? fresh.player1 : fresh.player2;
    await Match.updateOne({ id: fresh.id }).set({
      sets: ev.clean, score1: ev.wins1, score2: ev.wins2,
      winner: winnerId, status: 'done', isWalkover: false,
    });
    await propagateOutcome(fresh);
  } else {
    if (fresh.status === 'done') await clearOutcomePropagation(fresh);
    await Match.updateOne({ id: fresh.id }).set({
      sets: ev.clean, score1: ev.wins1, score2: ev.wins2,
      winner: null, status: 'live', isWalkover: false,
    });
  }
  await refreshTournamentStatus(tournament.id);
  return fetchMatch(fresh.id);
}

async function clearResult(match) {
  const fresh = await fetchMatchRaw(match.id);
  if (fresh.status === 'done' || fresh.status === 'live') {
    await assertOutcomeCanBeCleared(fresh.nextMatch);
    await assertOutcomeCanBeCleared(fresh.loserNextMatch);
  }
  await clearOutcomePropagation(fresh);
  await Match.updateOne({ id: fresh.id }).set({
    sets: [], score1: null, score2: null, winner: null, isWalkover: false,
    status: (fresh.player1 && fresh.player2) ? 'ready' : 'pending',
  });
  await refreshTournamentStatus(fresh.tournament);
  return fetchMatch(fresh.id);
}

async function submitWalkover(match, winnerId) {
  const fresh = await fetchMatchRaw(match.id);
  if (!fresh.player1 || !fresh.player2) throw err('Dieses Spiel hat noch nicht beide Spieler.', 409);
  if (String(winnerId) !== String(fresh.player1) && String(winnerId) !== String(fresh.player2)) {
    throw err('Sieger muss einer der beiden Spieler sein.');
  }
  if (fresh.status === 'done') {
    await assertOutcomeCanBeCleared(fresh.nextMatch);
    await assertOutcomeCanBeCleared(fresh.loserNextMatch);
  }
  await Match.updateOne({ id: fresh.id }).set({
    sets: [], score1: null, score2: null, winner: winnerId, status: 'done', isWalkover: true,
  });
  await propagateOutcome(fresh);
  await refreshTournamentStatus(fresh.tournament);
  return fetchMatch(fresh.id);
}

function broadcastTournament(tournamentId, type, extra) {
  try {
    const payload = Object.assign({ tournamentId: Number(tournamentId) || tournamentId, type: type || 'changed', at: Date.now() }, extra || {});
    if (sails.sockets && sails.sockets.broadcast) {
      sails.sockets.broadcast('tournament-' + tournamentId, 'tournamentChanged', payload);
      sails.sockets.broadcast('global', 'tournamentChanged', payload);
    }
  } catch (e) { /* sockets optional (tests / CLI) */ }
}
function broadcastGlobal(type, extra) {
  try {
    if (sails.sockets && sails.sockets.broadcast) {
      sails.sockets.broadcast('global', type, Object.assign({ at: Date.now() }, extra || {}));
    }
  } catch (e) {}
}

module.exports = {
  err,
  nextPow2, isPow2, seedOrder, roundInfo, circleRounds, distributeSnake, groupLetters,
  computeStandings, computeChampion, hasPlayoffMatches, refreshTournamentStatus,
  generateGroupMatches, generateLeagueMatches, generateSingleElimination, generateDoubleElimination,
  generateKnockoutFromGroups, generatePlayoffsFromLeague,
  submitResult, clearResult, submitWalkover, propagateOutcome, settleMatch,
  assertOutcomeCanBeCleared, clearOutcomePropagation,
  broadcastTournament, broadcastGlobal, fetchMatch, fetchMatchRaw,
};
