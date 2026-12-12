const bcrypt = require('bcryptjs');

function fail(res, e) {
  if (e && e.code === 'E_UNIQUE') return res.status(409).json({ error: 'Diese E-Mail wird bereits verwendet.' });
  return res.status((e && e.statusCode) || 500).json({ error: (e && e.message) || 'Serverfehler' });
}
function clean(u) { return Serialize.publicUser(u); }

module.exports = {
  async index(req, res) {
    try {
      const users = await User.find().sort('createdAt ASC');
      const withCounts = [];
      for (const u of users) {
        const owned = await Tournament.count({ owner: u.id });
        withCounts.push(Object.assign(clean(u), { tournamentCount: owned }));
      }
      return res.json({ users: withCounts });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },


  async shareable(req, res) {
    try {
      const users = await User.find({ disabled: false }).sort('name ASC');
      return res.json({ users: users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role })) });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async create(req, res) {
    try {
      const body = req.body || {};
      const email = String(body.email || '').trim().toLowerCase();
      const name = String(body.name || '').trim();
      const password = String(body.password || '');
      const role = body.role === 'admin' ? 'admin' : 'manager';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Bitte eine gültige E-Mail eingeben.' });
      if (!name) return res.status(400).json({ error: 'Bitte einen Namen eingeben.' });
      if (password.length < 8) return res.status(400).json({ error: 'Passwort muss mindestens 8 Zeichen haben.' });
      const exists = await User.findOne({ email });
      if (exists) return res.status(409).json({ error: 'Ein Konto mit dieser E-Mail existiert bereits.' });
      const hash = await bcrypt.hash(password, 10);
      const user = await User.create({ email, name: name.slice(0, 120), password: hash, role }).fetch();
      TournamentEngine.broadcastGlobal('usersChanged', {});
      return res.status(201).json({ user: clean(user) });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async update(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.body && req.body.id);
      const target = await User.findOne({ id });
      if (!target) return res.status(404).json({ error: 'Benutzer nicht gefunden.' });
      const body = req.body || {};
      const upd = {};
      if (body.name !== undefined) {
        const name = String(body.name).trim();
        if (!name) return res.status(400).json({ error: 'Name darf nicht leer sein.' });
        upd.name = name.slice(0, 120);
      }
      if (body.email !== undefined) {
        const email = String(body.email).trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Bitte eine gültige E-Mail eingeben.' });
        const dup = await User.findOne({ email });
        if (dup && String(dup.id) !== String(target.id)) return res.status(409).json({ error: 'Diese E-Mail wird bereits verwendet.' });
        upd.email = email;
      }
      if (body.role !== undefined) {
        if (!['admin', 'manager'].includes(body.role)) return res.status(400).json({ error: 'Ungültige Rolle.' });
        if (target.role === 'admin' && body.role !== 'admin') {
          const admins = await User.count({ role: 'admin', disabled: false });
          if (admins <= 1) return res.status(400).json({ error: 'Der letzte aktive Administrator kann nicht herabgestuft werden.' });
        }
        upd.role = body.role;
      }
      if (body.disabled !== undefined) {
        if (String(target.id) === String(req.currentUser.id) && body.disabled) {
          return res.status(400).json({ error: 'Du kannst dich nicht selbst deaktivieren.' });
        }
        if (target.role === 'admin' && body.disabled) {
          const admins = await User.count({ role: 'admin', disabled: false });
          if (admins <= 1) return res.status(400).json({ error: 'Der letzte aktive Administrator kann nicht deaktiviert werden.' });
        }
        upd.disabled = !!body.disabled;
      }
      if (body.password) {
        if (String(body.password).length < 8) return res.status(400).json({ error: 'Passwort muss mindestens 8 Zeichen haben.' });
        upd.password = await bcrypt.hash(String(body.password), 10);
      }
      if (Object.keys(upd).length) await User.updateOne({ id: target.id }).set(upd);
      const fresh = await User.findOne({ id: target.id });
      TournamentEngine.broadcastGlobal('usersChanged', {});
      return res.json({ user: clean(fresh) });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },

  async destroy(req, res) {
    try {
      const id = (req.params && req.params.id) || (req.body && req.body.id);
      const target = await User.findOne({ id });
      if (!target) return res.status(404).json({ error: 'Benutzer nicht gefunden.' });
      if (String(target.id) === String(req.currentUser.id)) return res.status(400).json({ error: 'Du kannst dich nicht selbst löschen.' });
      if (target.role === 'admin') {
        const admins = await User.count({ role: 'admin' });
        if (admins <= 1) return res.status(400).json({ error: 'Der letzte Administrator kann nicht gelöscht werden.' });
      }
      const owned = await Tournament.count({ owner: target.id });
      if (owned > 0) return res.status(409).json({ error: 'Dieser Benutzer besitzt noch ' + owned + ' Turnier(e). Bitte zuerst Turniere übertragen oder löschen bzw. Konto deaktivieren statt löschen.' });
      await User.destroyOne({ id: target.id });
      TournamentEngine.broadcastGlobal('usersChanged', {});
      return res.json({ ok: true });
    } catch (e) { sails.log.error(e); return fail(res, e); }
  },
};
