module.exports = {
  async subscribe(req, res) {
    try {
      if (!req.isSocket) return res.json({ ok: true });
      const q = req.query || (req.body || {});
      const rooms = [];
      // global room: logged-in users only
      if (req.session && req.session.userId) {
        rooms.push('global');
      }
      if (q.tournamentId) {
        const t = await Tournament.findOne({ id: q.tournamentId }).populate('collaborators').populate('owner');
        if (t) {
          let allowed = !!t.isPublic;
          if (req.session && req.session.userId) {
            const user = await User.findOne({ id: req.session.userId });
            if (user && TournamentAccess.canView(user, t)) allowed = true;
          }
          if (allowed) rooms.push('tournament-' + t.id);
        }
      }
      if (q.slug) {
        const t = await Tournament.findOne({ publicSlug: q.slug, isPublic: true });
        if (t) rooms.push('tournament-' + t.id);
      }
      for (const room of rooms) sails.sockets.join(req.socket, room);
      sails.log.debug('[socket] subscribed rooms:', rooms.join(','));
      return res.json({ ok: true, rooms });
    } catch (e) {
      return res.json({ ok: false });
    }
  },
};
