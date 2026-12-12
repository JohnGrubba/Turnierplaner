function publicUser(u) {
  if (!u) return null;
  const o = (u.id !== undefined) ? Object.assign({}, u) : u;
  delete o.password;
  return o;
}
function pid(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'object') return v.id !== undefined ? v.id : null;
  return v;
}
function playerName(v, map) {
  if (typeof v === 'object' && v && v.name) return v.name;
  const id = pid(v);
  return id && map && map[id] ? map[id].name : null;
}

function normalizeMatch(m, playerMap) {
  const sets = Array.isArray(m.sets) ? m.sets : [];
  let pts1 = 0; let pts2 = 0;
  sets.forEach((s) => { pts1 += Number(s.s1) || 0; pts2 += Number(s.s2) || 0; });
  return {
    id: m.id,
    tournament: pid(m.tournament),
    stage: m.stage,
    stageLabel: m.stageLabel || m.stage,
    groupName: m.groupName || null,
    roundNumber: m.roundNumber || null,
    bracket: m.bracket || null,
    matchNumber: m.matchNumber || null,
    orderIndex: m.orderIndex || 0,
    player1: pid(m.player1),
    player2: pid(m.player2),
    player1Name: playerName(m.player1, playerMap),
    player2Name: playerName(m.player2, playerMap),
    winner: pid(m.winner),
    winnerName: playerName(m.winner, playerMap),
    sets,
    score1: m.score1 !== undefined ? m.score1 : null,
    score2: m.score2 !== undefined ? m.score2 : null,
    points1: pts1, points2: pts2,
    status: m.status,
    isWalkover: !!m.isWalkover,
    court: m.court || null,
    scheduledAt: m.scheduledAt || null,
    notes: m.notes || null,
  };
}

function rawMatch(m) {
  return {
    id: m.id, stage: m.stage, groupName: m.groupName, bracket: m.bracket,
    player1: pid(m.player1), player2: pid(m.player2), winner: pid(m.winner),
    sets: Array.isArray(m.sets) ? m.sets : [], status: m.status, orderIndex: m.orderIndex || 0,
    isWalkover: !!m.isWalkover,
  };
}

function detail(t, opts) {
  opts = opts || {};
  const participantsRaw = opts.participants || t.participants || [];
  const order = Array.isArray(t.participantOrder) ? t.participantOrder : [];
  const byId = {};
  participantsRaw.forEach((p) => { byId[p.id] = p; });
  const ordered = [];
  order.forEach((id) => { if (byId[id]) ordered.push(byId[id]); });
  participantsRaw.forEach((p) => { if (!ordered.find((x) => String(x.id) === String(p.id))) ordered.push(p); });
  const playerMap = {};
  ordered.forEach((p) => { playerMap[p.id] = p; });
  // also include players referenced in matches but not participants (shouldn't happen)
  (opts.matches || []).forEach((m) => {
    [m.player1, m.player2, m.winner].forEach((v) => {
      if (v && typeof v === 'object' && v.id && !playerMap[v.id]) playerMap[v.id] = v;
    });
  });

  const matchesRaw = (opts.matches || []).map(rawMatch);
  const matches = (opts.matches || []).map((m) => normalizeMatch(m, playerMap));
  if (t.game === 'schnapsen') {
    // score = Bummerl points derived from the entered Augen per Partie
    matches.forEach((m) => {
      if (!m.sets || !m.sets.length) return;
      let b1 = 0; let b2 = 0; let any = false;
      m.sets.forEach((s) => {
        const hi = Math.max(s.s1, s.s2); const lo = Math.min(s.s1, s.s2);
        if (hi >= 66 && lo < 66) {
          any = true;
          const award = lo === 0 ? 3 : (lo < 33 ? 2 : 1);
          if (s.s1 > s.s2) b1 += award; else b2 += award;
        }
      });
      if (any) { m.score1 = b1; m.score2 = b2; }
    });
  }
  const standings = TournamentEngine.computeStandings(t, matchesRaw, playerMap);

  let championId = TournamentEngine.computeChampion(t, matchesRaw);
  const playerRef = (id) => (id && playerMap[id]) ? { id: playerMap[id].id, name: playerMap[id].name } : (id ? { id, name: 'Spieler ' + id } : null);
  if (!championId && t.format === 'round-robin' && !TournamentEngine.hasPlayoffMatches(matchesRaw)) {
    const league = matchesRaw.filter((m) => m.stage === 'league');
    if (league.length && league.every((m) => m.status === 'done' || m.status === 'bye' || m.status === 'void')) {
      const rows = standings.Liga || Object.values(standings)[0] || [];
      if (rows[0]) championId = rows[0].playerId;
    }
  }

  // podium
  const podium = [];
  const finalM = (opts.matches || []).find((m) => m.stage === 'final');
  const gfM = (opts.matches || []).find((m) => m.stage === 'grand-final');
  const gf2M = (opts.matches || []).find((m) => m.stage === 'grand-final-reset');
  const actualFinal = gf2M && gf2M.status === 'done' ? gf2M : (gfM || finalM);
  if (championId) podium.push({ place: 1, label: '1. Platz', player: playerRef(championId) });
  if (actualFinal && pid(actualFinal.winner)) {
    const loserId = String(pid(actualFinal.player1)) === String(pid(actualFinal.winner)) ? pid(actualFinal.player2) : pid(actualFinal.player1);
    if (loserId) podium.push({ place: 2, label: '2. Platz', player: playerRef(loserId) });
  }
  const thirdM = (opts.matches || []).find((m) => m.stage === 'third-place' && pid(m.winner));
  if (thirdM) podium.push({ place: 3, label: '3. Platz', player: playerRef(pid(thirdM.winner)) });
  else if (championId && t.format !== 'double-elimination' && !(opts.matches || []).some((m) => m.stage === 'third-place')) {
    // losing semifinalists as joint 3rd (display only, no duplicate place numbers clash avoided)
    const semis = (opts.matches || []).filter((m) => m.stage === 'semifinal' && m.status === 'done' && pid(m.winner));
    semis.forEach((sm) => {
      const loserId = String(pid(sm.player1)) === String(pid(sm.winner)) ? pid(sm.player2) : pid(sm.player1);
      if (loserId) podium.push({ place: 3, label: '3. Platz (Halbfinalist)', player: playerRef(loserId) });
    });
  }
  // prizes by place
  const prizes = Array.isArray(t.prizes) ? t.prizes : [];
  podium.forEach((pod) => {
    const pr = pod.place === 1 ? prizes[0] : pod.place === 2 ? prizes[1] : prizes[2];
    pod.prize = pr ? pr.amount : null;
    pod.prizeLabel = pr ? pr.label : null;
  });

  const doneCount = matches.filter((m) => m.status === 'done' || m.status === 'bye' || m.status === 'void').length;
  const currentUser = opts.currentUser || null;
  const ownerId = pid(t.owner);
  const collabIds = (opts.collaborators || t.collaborators || []).map((c) => pid(c));
  const isAdmin = currentUser && currentUser.role === 'admin';
  const isOwner = currentUser && ownerId && String(ownerId) === String(currentUser.id);
  const isCollab = currentUser && collabIds.some((id) => String(id) === String(currentUser.id));
  const canManage = !!(isAdmin || isOwner || isCollab);
  const canShare = !!(isAdmin || isOwner);
  const isPublicView = !currentUser;

  const out = {
    id: t.id,
    name: t.name,
    game: t.game,
    gameLabel: (GameRules.GAMES[t.game] || {}).label || t.game,
    format: t.format,
    formatConfig: t.formatConfig || {},
    scoringConfig: GameRules.normalizeScoring(t.game, t.scoringConfig || {}),
    status: t.status,
    venue: t.venue || null,
    scheduledDate: t.scheduledDate || null,
    description: t.description || null,
    prizePool: t.prizePool || 0,
    entryFee: t.entryFee || 0,
    prizes,
    isPublic: !!t.isPublic,
    publicSlug: t.isPublic ? t.publicSlug : null,
    owner: publicUser(typeof t.owner === 'object' ? t.owner : (opts.owner || null)),
    ownerId,
    collaborators: (opts.collaborators || t.collaborators || []).map(publicUser),
    participants: ordered.map((p) => ({ id: p.id, name: p.name, nickname: p.nickname || null, club: p.club || null })),
    participantOrder: order,
    matches,
    standings,
    champion: playerRef(championId),
    championId: championId || null,
    podium,
    progress: { total: matches.length, done: doneCount, percent: matches.length ? Math.round((doneCount / matches.length) * 100) : 0 },
    createdAt: t.createdAt, updatedAt: t.updatedAt,
    myRole: isPublicView ? 'public' : (isAdmin ? 'admin' : isOwner ? 'owner' : isCollab ? 'collaborator' : 'viewer'),
    canManage, canShare, isOwner: !!isOwner,
  };
  return out;
}

function summary(t, extra) {
  extra = extra || {};
  const out = {
    id: t.id,
    name: t.name,
    game: t.game,
    gameLabel: (GameRules.GAMES[t.game] || {}).label || t.game,
    format: t.format,
    status: t.status,
    venue: t.venue || null,
    scheduledDate: t.scheduledDate || null,
    prizePool: t.prizePool || 0,
    entryFee: t.entryFee || 0,
    prizes: Array.isArray(t.prizes) ? t.prizes : [],
    isPublic: !!t.isPublic,
    ownerId: pid(t.owner),
    participantCount: extra.participantCount !== undefined ? extra.participantCount : (t.participants ? t.participants.length : 0),
    matchTotal: extra.matchTotal || 0,
    matchDone: extra.matchDone || 0,
    progressPercent: extra.matchTotal ? Math.round((extra.matchDone / extra.matchTotal) * 100) : 0,
    championId: extra.championId || null,
    championName: extra.championName || null,
    myRole: extra.myRole || null,
    createdAt: t.createdAt,
  };
  return out;
}

module.exports = { publicUser, detail, summary, pid };
