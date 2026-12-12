function fail(res, e) {
  if (e && e.code === 'E_UNIQUE') return res.status(409).json({ error: 'Ein Spieler mit diesem Namen existiert bereits.' });
  if (e && e.raw && e.raw.message && /unique/i.test(e.raw.message)) return res.status(409).json({ error: 'Ein Spieler mit diesem Namen existiert bereits.' });
  return res.status((e && e.statusCode) || 500).json({ error: (e && e.message) || 'Serverfehler' });
}
function clean(p) {
  return { id: p.id, name: p.name, nickname: p.nickname || null, club: p.club || null, notes: p.notes || null, archived: !!p.archived, createdAt: p.createdAt };
}

module.exports = {
  async index(req, res) {
    try {
      let players = await Player.find().sort('name ASC');
      const q = String((req.query && req.query.q) || '').toLowerCase();
      if (q) players = players.filter((p) => (p.name + ' ' + (p.nickname || '') + ' ' + (p.club || '')).toLowerCase().includes(q));
      const showArchived = req.query && (req.query.archived === '1' || req.query.archived === 'true');
      if (!showArchived) players = players.filter((p) => !p.archived);
      // annotate tournament usage count (cheap for expected sizes)
      const out = [];
      for (const p of players) {
        const matches = await Match.count({ or: [{ player1: p.id }, { player2: p.id }, { winner: p.id }] });
        out.push(Object.assign(clean(p), { matchCount: matches }));
      }
      return res.json({ players: out });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async create(req, res) {
    try {
      const body = req.body || {};
      const name = String(body.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Bitte einen Namen eingeben.' });
      const dup = await Player.findOne({ name });
      if (dup) return res.status(409).json({ error: '„' + name + '“ gibt es bereits als Spieler. Bitte anderen Namen (z. B. mit Nachname/Verein) wählen.' });
      const player = await Player.create({
        name: name.slice(0, 120),
        nickname: body.nickname ? String(body.nickname).trim().slice(0, 80) || null : null,
        club: body.club ? String(body.club).trim().slice(0, 120) || null : null,
        notes: body.notes ? String(body.notes).slice(0, 2000) || null : null,
        createdBy: req.currentUser.id,
      }).fetch();
      TournamentEngine.broadcastGlobal('playersChanged', {});
      return res.status(201).json({ player: clean(player) });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async update(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.body && req.body.id);
      const player = await Player.findOne({ id });
      if (!player) return res.status(404).json({ error: 'Spieler nicht gefunden.' });
      const body = req.body || {};
      const upd = {};
      if (body.name !== undefined) {
        const name = String(body.name).trim();
        if (!name) return res.status(400).json({ error: 'Name darf nicht leer sein.' });
        const dup = await Player.findOne({ name });
        if (dup && String(dup.id) !== String(player.id)) return res.status(409).json({ error: 'Ein Spieler mit diesem Namen existiert bereits.' });
        upd.name = name.slice(0, 120);
      }
      if (body.nickname !== undefined) upd.nickname = body.nickname ? String(body.nickname).trim().slice(0, 80) || null : null;
      if (body.club !== undefined) upd.club = body.club ? String(body.club).trim().slice(0, 120) || null : null;
      if (body.notes !== undefined) upd.notes = body.notes ? String(body.notes).slice(0, 2000) || null : null;
      if (body.archived !== undefined) upd.archived = !!body.archived;
      if (Object.keys(upd).length) await Player.updateOne({ id: player.id }).set(upd);
      const fresh = await Player.findOne({ id: player.id });
      TournamentEngine.broadcastGlobal('playersChanged', {});
      return res.json({ player: clean(fresh) });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async destroy(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.body && req.body.id);
      const player = await Player.findOne({ id });
      if (!player) return res.status(404).json({ error: 'Spieler nicht gefunden.' });
      const matches = await Match.count({ or: [{ player1: player.id }, { player2: player.id }, { winner: player.id }] });
      if (matches > 0) {
        await Player.updateOne({ id: player.id }).set({ archived: true });
        TournamentEngine.broadcastGlobal('playersChanged', {});
        return res.json({ ok: true, archived: true, message: 'Spieler wird noch in ' + matches + ' Spielen verwendet und wurde archiviert statt gelöscht.' });
      }
      await Player.destroyOne({ id: player.id });
      TournamentEngine.broadcastGlobal('playersChanged', {});
      return res.json({ ok: true });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },
};
