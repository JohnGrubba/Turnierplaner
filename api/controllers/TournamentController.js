const crypto = require('crypto');

function fail(res, e) {
  if (e && e.code === 'E_UNIQUE') return res.status(409).json({ error: 'Ein Eintrag mit diesem Wert existiert bereits.' });
  return res.status((e && e.statusCode) || 500).json({ error: (e && e.message) || 'Serverfehler' });
}
function genSlug() { return crypto.randomBytes(6).toString('hex'); }
// Total prize money is always derived: entry fee x participant count (no manual field).
function computedPool(entryFee, participantCount) {
  return Math.round((Math.max(0, Number(entryFee) || 0) * Math.max(0, participantCount || 0)) * 100) / 100;
}
function cleanPrizes(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  raw.slice(0, 12).forEach((p, i) => {
    const amount = Math.max(0, Math.round((Number(p && p.amount) || 0) * 100) / 100);
    let label = String((p && p.label) || '').trim().slice(0, 60);
    if (!label && amount > 0) label = 'Platz ' + (i + 1);
    if (label || amount > 0) out.push({ label, amount });
  });
  return out;
}
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}

async function resolveParticipants(body, currentUser) {
  const ids = [];
  const push = (id) => { if (id && !ids.some((x) => String(x) === String(id))) ids.push(id); };
  const rawIds = Array.isArray(body.participantIds) ? body.participantIds : [];
  for (const id of rawIds) {
    const p = await Player.findOne({ id });
    if (!p) throw Object.assign(new Error('Ein ausgewählter Spieler wurde nicht gefunden (evtl. gelöscht).'), { statusCode: 400 });
    push(p.id);
  }
  const names = Array.isArray(body.newPlayerNames) ? body.newPlayerNames : (body.newPlayerName ? [body.newPlayerName] : []);
  for (const rawName of names) {
    const name = String(rawName || '').trim();
    if (!name) continue;
    let p = await Player.findOne({ name });
    if (!p) p = await Player.create({ name: name.slice(0, 120), createdBy: currentUser.id }).fetch();
    push(p.id);
  }
  return ids;
}

function validateCounts(format, count) {
  if (format === 'group-knockout' && count < 4) throw Object.assign(new Error('Für „Gruppen + K.o.“ werden mindestens 4 Teilnehmer empfohlen (sonst wird die Gruppenphase zu klein).'), { statusCode: 400 });
  if (format === 'double-elimination' && count < 4) throw Object.assign(new Error('Doppel-K.o. braucht mindestens 4 Teilnehmer.'), { statusCode: 400 });
  if (count < 2) throw Object.assign(new Error('Mindestens 2 Teilnehmer nötig.'), { statusCode: 400 });
}

async function generateInitial(tournament, participantIds) {
  if (tournament.format === 'group-knockout') await TournamentEngine.generateGroupMatches(tournament, participantIds);
  else if (tournament.format === 'round-robin') await TournamentEngine.generateLeagueMatches(tournament, participantIds);
  else if (tournament.format === 'single-elimination') {
    const third = !!(tournament.formatConfig && tournament.formatConfig.includeThirdPlace);
    await TournamentEngine.generateSingleElimination(tournament, participantIds, { thirdPlace: third });
  } else if (tournament.format === 'double-elimination') {
    await TournamentEngine.generateDoubleElimination(tournament, participantIds);
  }
}

async function rebuild(tournament, participantIds) {
  const matches = await Match.find({ tournament: tournament.id });
  if (matches.some((m) => m.status === 'done' || m.status === 'live' || m.status === 'bye' && m.winner)) {
    // note: bye matches at generation are structural; still block if any real result exists
    const played = matches.some((m) => m.status === 'done' || m.status === 'live');
    if (played) throw Object.assign(new Error('Es wurde bereits ein Ergebnis eingetragen – Teilnehmer können jetzt nicht mehr geändert werden.'), { statusCode: 409 });
  }
  validateCounts(tournament.format, participantIds.length);
  await Match.destroy({ tournament: tournament.id });
  await Tournament.replaceCollection(tournament.id, 'participants').with(participantIds);
  await Tournament.updateOne({ id: tournament.id }).set({ participantOrder: participantIds, status: 'active', prizePool: computedPool(tournament.entryFee, participantIds.length) });
  const fresh = await Tournament.findOne({ id: tournament.id });
  // reset generated config (group assignments etc.)
  await Tournament.updateOne({ id: tournament.id }).set({ formatConfig: Object.assign({}, fresh.formatConfig, { groupAssignments: undefined }) });
  const fresh2 = await Tournament.findOne({ id: tournament.id });
  await generateInitial(fresh2, participantIds);
  await TournamentEngine.refreshTournamentStatus(tournament.id);
}

module.exports = {
  async index(req, res) {
    try {
      const user = req.currentUser;
      let all = await Tournament.find().sort('updatedAt DESC')
        .populate('participants').populate('collaborators').populate('owner');
      if (user.role !== 'admin') {
        all = all.filter((t) => String(TournamentAccess.pid(t.owner)) === String(user.id) ||
          (t.collaborators || []).some((c) => String(TournamentAccess.pid(c)) === String(user.id)));
      }
      const out = [];
      for (const t of all) {
        const matches = await Match.find({ tournament: t.id });
        const done = matches.filter((m) => m.status === 'done' || m.status === 'bye').length;
        let championId = TournamentEngine.computeChampion(t, matches);
        let championName = null;
        if (!championId && t.format === 'round-robin' && !TournamentEngine.hasPlayoffMatches(matches) && matches.length &&
            matches.every((m) => m.status === 'done' || m.status === 'bye' || m.status === 'void')) {
          const playerMap = {};
          (t.participants || []).forEach((p) => { playerMap[p.id] = p; });
          const st = TournamentEngine.computeStandings(t, matches, playerMap);
          const rows = st.Liga || Object.values(st)[0] || [];
          if (rows[0]) championId = rows[0].playerId;
        }
        if (championId) {
          const champ = (t.participants || []).find((p) => String(p.id) === String(championId));
          championName = champ ? champ.name : null;
        }
        const myRole = user.role === 'admin' ? 'admin'
          : String(TournamentAccess.pid(t.owner)) === String(user.id) ? 'owner'
          : (t.collaborators || []).some((c) => String(TournamentAccess.pid(c)) === String(user.id)) ? 'collaborator' : 'viewer';
        out.push(Serialize.summary(t, {
          participantCount: (t.participants || []).length,
          matchTotal: matches.length, matchDone: done,
          championId: championId || null, championName, myRole,
        }));
      }
      return res.json({ tournaments: out });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async create(req, res) {
    let created = null;
    try {
      const body = req.body || {};
      const name = String(body.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Bitte einen Turniernamen eingeben.' });
      const game = body.game;
      const format = body.format;
      if (!GameRules.GAMES[game]) return res.status(400).json({ error: 'Bitte ein Spiel auswählen.' });
      if (!['group-knockout', 'single-elimination', 'double-elimination', 'round-robin'].includes(format)) {
        return res.status(400).json({ error: 'Bitte einen Turniermodus auswählen.' });
      }
      let participantIds = await resolveParticipants(body, req.currentUser);
      validateCounts(format, participantIds.length);
      if (body.seeding === 'random') participantIds = shuffle(participantIds);
      else if (body.seeding === 'name') {
        const ps = await Player.find({ id: participantIds });
        const byId = {}; ps.forEach((p) => { byId[p.id] = p; });
        participantIds.sort((a, b) => String(byId[a].name).localeCompare(String(byId[b].name), 'de'));
      }
      const scoringConfig = GameRules.normalizeScoring(game, body.scoringConfig || {});
      const fc = Object.assign({}, body.formatConfig || {});
      if (format === 'group-knockout') {
        fc.groupSize = Math.max(2, parseInt(fc.groupSize, 10) || 4);
        fc.advancePerGroup = Math.max(1, parseInt(fc.advancePerGroup, 10) || 2);
      }
      if (format === 'round-robin') {
        fc.playoffSize = [4, 8, 16].includes(parseInt(fc.playoffSize, 10)) ? parseInt(fc.playoffSize, 10) : 4;
        fc.includePlayoffs = !!fc.includePlayoffs;
      }
      fc.includeThirdPlace = !!fc.includeThirdPlace;
      const prizes = cleanPrizes(body.prizes);
      const entryFeeVal = Math.max(0, Math.round((Number(body.entryFee) || 0) * 100) / 100);
      const prizePool = computedPool(entryFeeVal, participantIds.length);
      created = await Tournament.create({
        name: name.slice(0, 160),
        game, format, formatConfig: fc, scoringConfig,
        venue: body.venue ? String(body.venue).trim().slice(0, 160) || null : null,
        scheduledDate: body.scheduledDate ? String(body.scheduledDate).slice(0, 32) || null : null,
        description: body.description ? String(body.description).slice(0, 4000) || null : null,
        prizePool, entryFee: entryFeeVal,
        prizes, participantOrder: participantIds,
        owner: req.currentUser.id, status: 'active',
        isPublic: !!body.isPublic, publicSlug: body.isPublic ? genSlug() : null,
      }).fetch();
      await Tournament.addToCollection(created.id, 'participants').members(participantIds);
      try {
        await generateInitial(created, participantIds);
      } catch (genErr) {
        await Match.destroy({ tournament: created.id });
        await Tournament.destroyOne({ id: created.id });
        created = null;
        throw genErr;
      }
      const detail = await TournamentAccess.loadDetail(created.id, req.currentUser);
      TournamentEngine.broadcastTournament(created.id, 'created');
      TournamentEngine.broadcastGlobal('tournamentsChanged', {});
      return res.status(201).json({ tournament: detail });
    } catch (e) {
      sails.log.error(e);
      if (created) { try { await Match.destroy({ tournament: created.id }); await Tournament.destroyOne({ id: created.id }); } catch (_) {} }
      return fail(res, e);
    }
  },

  async findOne(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.query && req.query.id);
      const detail = await TournamentAccess.loadDetail(id, req.currentUser);
      return res.json({ tournament: detail });
    } catch (e) { return fail(res, e); }
  },

  async publicView(req, res) {
    try {
      const slug = req.params && req.params.slug;
      const t = await Tournament.findOne({ publicSlug: slug }).populate('participants').populate('collaborators').populate('owner');
      if (!t || !t.isPublic) return res.status(404).json({ error: 'Kein öffentliches Turnier mit diesem Link (oder Link deaktiviert).' });
      let viewer = null;
      if (req.session && req.session.userId) { try { viewer = await User.findOne({ id: req.session.userId }); } catch (_) {} }
      const detail = await TournamentAccess.loadDetail(t.id, viewer);
      return res.json({ tournament: detail });
    } catch (e) { return fail(res, e); }
  },

  async update(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.body && req.body.id);
      const t = await TournamentAccess.assertManage(id, req.currentUser);
      const body = req.body || {};
      const upd = {};
      if (body.name !== undefined) {
        const name = String(body.name).trim();
        if (!name) return res.status(400).json({ error: 'Name darf nicht leer sein.' });
        upd.name = name.slice(0, 160);
      }
      if (body.venue !== undefined) upd.venue = body.venue ? String(body.venue).trim().slice(0, 160) || null : null;
      if (body.scheduledDate !== undefined) upd.scheduledDate = body.scheduledDate ? String(body.scheduledDate).slice(0, 32) || null : null;
      if (body.description !== undefined) upd.description = body.description ? String(body.description).slice(0, 4000) || null : null;
      // prizePool is derived (entryFee x participants) and never set manually
      if (body.entryFee !== undefined) {
        upd.entryFee = Math.max(0, Math.round((Number(body.entryFee) || 0) * 100) / 100);
        upd.prizePool = computedPool(upd.entryFee, (t.participantOrder || t.participants || []).length);
      }
      if (body.prizes !== undefined) upd.prizes = cleanPrizes(body.prizes);
      if (body.isPublic !== undefined) {
        upd.isPublic = !!body.isPublic;
        if (upd.isPublic && !t.publicSlug) upd.publicSlug = genSlug();
      }
      if (body.scoringConfig !== undefined) {
        const matches = await Match.find({ tournament: t.id });
        const played = matches.some((m) => m.status === 'done' || m.status === 'live');
        if (played) return res.status(409).json({ error: 'Wertungsregeln können nach dem ersten Ergebnis nicht mehr geändert werden.' });
        upd.scoringConfig = GameRules.normalizeScoring(t.game, body.scoringConfig);
      }
      if (body.status !== undefined) {
        if (!['draft', 'active', 'knockout', 'finished', 'archived'].includes(body.status)) return res.status(400).json({ error: 'Ungültiger Status.' });
        upd.status = body.status;
      }
      if (Object.keys(upd).length) await Tournament.updateOne({ id: t.id }).set(upd);
      const detail = await TournamentAccess.loadDetail(t.id, req.currentUser);
      TournamentEngine.broadcastTournament(t.id, 'updated');
      return res.json({ tournament: detail });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async destroy(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.body && req.body.id);
      const t = await TournamentAccess.loadPopulated(id);
      if (!(req.currentUser.role === 'admin' || String(TournamentAccess.pid(t.owner)) === String(req.currentUser.id))) {
        return res.status(403).json({ error: 'Nur der Besitzer oder Administrator kann ein Turnier löschen.' });
      }
      await Match.destroy({ tournament: t.id });
      await Tournament.destroyOne({ id: t.id });
      TournamentEngine.broadcastTournament(t.id, 'deleted');
      TournamentEngine.broadcastGlobal('tournamentsChanged', {});
      return res.json({ ok: true });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async share(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.body && req.body.tournamentId);
      const t = await TournamentAccess.assertShare(id, req.currentUser);
      const body = req.body || {};
      let target = null;
      if (body.userId) target = await User.findOne({ id: body.userId });
      else if (body.email) target = await User.findOne({ email: String(body.email).trim().toLowerCase() });
      if (!target) return res.status(404).json({ error: 'Kein Benutzer mit dieser E-Mail gefunden. Der Benutzer muss zuerst vom Administrator angelegt werden.' });
      if (String(target.id) === String(TournamentAccess.pid(t.owner))) return res.status(400).json({ error: 'Der Besitzer hat bereits Vollzugriff.' });
      if (target.disabled) return res.status(400).json({ error: 'Dieser Benutzer ist deaktiviert.' });
      await Tournament.addToCollection(t.id, 'collaborators').members([target.id]);
      const detail = await TournamentAccess.loadDetail(t.id, req.currentUser);
      TournamentEngine.broadcastTournament(t.id, 'shared');
      return res.json({ tournament: detail, sharedWith: Serialize.publicUser(target) });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async unshare(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.body && req.body.tournamentId);
      const userId = (req.params && req.params.userId) || (req.body && req.body.userId);
      const t = await TournamentAccess.assertShare(id, req.currentUser);
      await Tournament.removeFromCollection(t.id, 'collaborators').members([userId]);
      const detail = await TournamentAccess.loadDetail(t.id, req.currentUser);
      TournamentEngine.broadcastTournament(t.id, 'shared');
      return res.json({ tournament: detail });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async addParticipant(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.body && req.body.tournamentId);
      const t = await TournamentAccess.assertManage(id, req.currentUser);
      const body = req.body || {};
      let participantIds = (t.participantOrder || []).slice();
      let pidToAdd = body.playerId;
      if (!pidToAdd && body.name) {
        const name = String(body.name).trim();
        if (!name) return res.status(400).json({ error: 'Bitte Name eingeben.' });
        let p = await Player.findOne({ name });
        if (!p) p = await Player.create({ name: name.slice(0, 120), createdBy: req.currentUser.id }).fetch();
        pidToAdd = p.id;
      }
      if (!pidToAdd) return res.status(400).json({ error: 'Bitte einen Spieler auswählen oder einen neuen Namen eingeben.' });
      if (participantIds.some((x) => String(x) === String(pidToAdd))) return res.status(409).json({ error: 'Dieser Spieler ist bereits Teilnehmer.' });
      participantIds.push(pidToAdd);
      await rebuild(t, participantIds);
      const detail = await TournamentAccess.loadDetail(t.id, req.currentUser);
      TournamentEngine.broadcastTournament(t.id, 'participantsChanged');
      return res.json({ tournament: detail });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async removeParticipant(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.body && req.body.tournamentId);
      const playerId = (req.params && req.params.playerId) || (req.body && req.body.playerId);
      const t = await TournamentAccess.assertManage(id, req.currentUser);
      const participantIds = (t.participantOrder || []).filter((x) => String(x) !== String(playerId));
      await rebuild(t, participantIds);
      const detail = await TournamentAccess.loadDetail(t.id, req.currentUser);
      TournamentEngine.broadcastTournament(t.id, 'participantsChanged');
      return res.json({ tournament: detail });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async shuffleParticipants(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.body && req.body.tournamentId);
      const t = await TournamentAccess.assertManage(id, req.currentUser);
      await rebuild(t, shuffle((t.participantOrder || []).slice()));
      const detail = await TournamentAccess.loadDetail(t.id, req.currentUser);
      TournamentEngine.broadcastTournament(t.id, 'participantsChanged');
      return res.json({ tournament: detail });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async generateKnockout(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.body && req.body.tournamentId);
      const t = await TournamentAccess.assertManage(id, req.currentUser);
      if (t.format === 'group-knockout') await TournamentEngine.generateKnockoutFromGroups(t);
      else if (t.format === 'round-robin') await TournamentEngine.generatePlayoffsFromLeague(t);
      else return res.status(400).json({ error: 'Dieses Format hat keine nachträgliche K.-o.-Erstellung.' });
      const detail = await TournamentAccess.loadDetail(t.id, req.currentUser);
      TournamentEngine.broadcastTournament(t.id, 'knockoutGenerated');
      return res.json({ tournament: detail });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async duplicate(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.body && req.body.tournamentId);
      const src = await TournamentAccess.assertManage(id, req.currentUser);
      const participantIds = (src.participantOrder || []).slice();
      const copy = await Tournament.create({
        name: (src.name + ' (Kopie)').slice(0, 160),
        game: src.game, format: src.format,
        formatConfig: Object.assign({}, src.formatConfig || {}, { groupAssignments: undefined }),
        scoringConfig: src.scoringConfig || {},
        venue: src.venue, scheduledDate: src.scheduledDate, description: src.description,
        prizePool: computedPool(src.entryFee, participantIds.length), entryFee: src.entryFee || 0, prizes: src.prizes || [],
        participantOrder: participantIds, owner: req.currentUser.id, status: 'active',
        isPublic: false, publicSlug: null,
      }).fetch();
      await Tournament.addToCollection(copy.id, 'participants').members(participantIds);
      await generateInitial(copy, participantIds);
      const detail = await TournamentAccess.loadDetail(copy.id, req.currentUser);
      TournamentEngine.broadcastGlobal('tournamentsChanged', {});
      return res.status(201).json({ tournament: detail });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },
};
