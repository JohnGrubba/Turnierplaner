function fail(res, e) {
  return res.status((e && e.statusCode) || 500).json({ error: (e && e.message) || 'Serverfehler' });
}
async function loadMatchForUser(req, res) {
  const matchId = (req.params && req.params.id) || (req.body && req.body.matchId);
  const raw = await Match.findOne({ id: matchId });
  if (!raw) { const e = new Error('Spiel nicht gefunden.'); e.statusCode = 404; throw e; }
  const t = await TournamentAccess.assertManage(raw.tournament, req.currentUser);
  return { match: raw, tournament: t };
}

module.exports = {
  async create(req, res) {
    try {
      const tid = (req.params && req.params.id) || (req.body && req.body.tournamentId);
      const t = await TournamentAccess.assertManage(tid, req.currentUser);
      const body = req.body || {};
      const p1 = body.player1 || body.player1Id;
      const p2 = body.player2 || body.player2Id;
      if (!p1 || !p2) return res.status(400).json({ error: 'Bitte beide Spieler auswählen.' });
      if (String(p1) === String(p2)) return res.status(400).json({ error: 'Beide Spieler müssen verschieden sein.' });
      const order = await Match.find({ tournament: t.id }).sort('orderIndex DESC');
      const maxOrder = order.length ? (order[0].orderIndex || 0) : 0;
      const match = await Match.create({
        tournament: t.id, stage: 'extra', stageLabel: body.stageLabel ? String(body.stageLabel).slice(0, 80) : 'Zusatzspiel',
        bracket: 'extra', player1: p1, player2: p2, slot1Decided: true, slot2Decided: true,
        status: 'ready', orderIndex: maxOrder + 1,
        court: body.court ? String(body.court).slice(0, 80) || null : null,
        scheduledAt: body.scheduledAt ? String(body.scheduledAt).slice(0, 64) || null : null,
        notes: body.notes ? String(body.notes).slice(0, 2000) || null : null,
      }).fetch();
      const detail = await TournamentAccess.loadDetail(t.id, req.currentUser);
      TournamentEngine.broadcastTournament(t.id, 'matchChanged');
      return res.status(201).json({ tournament: detail, match: match.id });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async updateMeta(req, res) {
    try {
      const { match, tournament } = await loadMatchForUser(req, res);
      const body = req.body || {};
      const upd = {};
      if (body.court !== undefined) upd.court = body.court ? String(body.court).slice(0, 80) || null : null;
      if (body.scheduledAt !== undefined) upd.scheduledAt = body.scheduledAt ? String(body.scheduledAt).slice(0, 64) || null : null;
      if (body.notes !== undefined) upd.notes = body.notes ? String(body.notes).slice(0, 2000) || null : null;
      if (body.stageLabel !== undefined && match.stage === 'extra') upd.stageLabel = String(body.stageLabel || 'Zusatzspiel').slice(0, 80);
      if (Object.keys(upd).length) await Match.updateOne({ id: match.id }).set(upd);
      const detail = await TournamentAccess.loadDetail(tournament.id, req.currentUser);
      TournamentEngine.broadcastTournament(tournament.id, 'matchChanged');
      return res.json({ tournament: detail });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async submitResult(req, res) {
    try {
      const { match, tournament } = await loadMatchForUser(req, res);
      const body = req.body || {};
      await TournamentEngine.submitResult(tournament, match, body.sets || [], { live: !!body.live || !!body.liveOnly, liveOnly: !!body.liveOnly });
      const detail = await TournamentAccess.loadDetail(tournament.id, req.currentUser);
      TournamentEngine.broadcastTournament(tournament.id, 'matchChanged');
      return res.json({ tournament: detail });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async clearResult(req, res) {
    try {
      const { match, tournament } = await loadMatchForUser(req, res);
      await TournamentEngine.clearResult(match);
      const detail = await TournamentAccess.loadDetail(tournament.id, req.currentUser);
      TournamentEngine.broadcastTournament(tournament.id, 'matchChanged');
      return res.json({ tournament: detail });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async walkover(req, res) {
    try {
      const { match, tournament } = await loadMatchForUser(req, res);
      const winnerId = (req.body && req.body.winnerId) || (req.body && req.body.winner);
      if (!winnerId) return res.status(400).json({ error: 'Bitte Sieger auswählen.' });
      await TournamentEngine.submitWalkover(match, winnerId);
      const detail = await TournamentAccess.loadDetail(tournament.id, req.currentUser);
      TournamentEngine.broadcastTournament(tournament.id, 'matchChanged');
      return res.json({ tournament: detail });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async destroy(req, res) {
    try {
      const { match, tournament } = await loadMatchForUser(req, res);
      if (match.stage !== 'extra') return res.status(409).json({ error: 'Nur manuell hinzugefügte Zusatzspiele können gelöscht werden. Turnierspiele (Gruppe/K.o.) bleiben bestehen.' });
      if (match.status === 'done' || match.status === 'live') return res.status(409).json({ error: 'Bitte zuerst das Ergebnis zurücksetzen, dann löschen.' });
      await Match.destroyOne({ id: match.id });
      const detail = await TournamentAccess.loadDetail(tournament.id, req.currentUser);
      TournamentEngine.broadcastTournament(tournament.id, 'matchChanged');
      return res.json({ tournament: detail });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },
};
