const bcrypt = require('bcryptjs');

module.exports = {
  async login(req, res) {
    try {
      const email = String((req.body && req.body.email) || '').trim().toLowerCase();
      const password = String((req.body && req.body.password) || '');
      if (!email || !password) return res.status(400).json({ error: 'Bitte E-Mail und Passwort eingeben.' });
      const user = await User.findOne({ email });
      if (!user) {
        // timing equalisation (rough)
        await bcrypt.compare(password, '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv');
        return res.status(401).json({ error: 'E-Mail oder Passwort falsch.' });
      }
      if (user.disabled) return res.status(403).json({ error: 'Dieses Konto wurde deaktiviert. Bitte an den Administrator wenden.' });
      const ok = await bcrypt.compare(password, user.password);
      if (!ok) return res.status(401).json({ error: 'E-Mail oder Passwort falsch.' });
      req.session.userId = user.id;
      req.session.userRole = user.role;
      req.session.userEmail = user.email;
      return res.json({ user: Serialize.publicUser(user) });
    } catch (e) {
      sails.log.error(e);
      return res.status(500).json({ error: 'Serverfehler beim Anmelden.' });
    }
  },

  logout(req, res) {
    req.session.destroy(() => res.json({ ok: true }));
  },

  async me(req, res) {
    if (!req.currentUser) return res.status(401).json({ error: 'Nicht angemeldet.' });
    return res.json({ user: Serialize.publicUser(req.currentUser) });
  },

  async updateProfile(req, res) {
    try {
      const user = req.currentUser;
      const body = req.body || {};
      const upd = {};
      if (body.name !== undefined) {
        const name = String(body.name).trim();
        if (!name) return res.status(400).json({ error: 'Name darf nicht leer sein.' });
        upd.name = name.slice(0, 120);
      }
      if (body.newPassword) {
        if (!body.currentPassword) return res.status(400).json({ error: 'Für ein neues Passwort bitte aktuelles Passwort eingeben.' });
        const ok = await bcrypt.compare(String(body.currentPassword), user.password);
        if (!ok) return res.status(401).json({ error: 'Aktuelles Passwort falsch.' });
        if (String(body.newPassword).length < 8) return res.status(400).json({ error: 'Neues Passwort muss mindestens 8 Zeichen haben.' });
        upd.password = await bcrypt.hash(String(body.newPassword), 10);
      }
      if (Object.keys(upd).length) await User.updateOne({ id: user.id }).set(upd);
      const fresh = await User.findOne({ id: user.id });
      return res.json({ user: Serialize.publicUser(fresh) });
    } catch (e) {
      sails.log.error(e);
      return res.status(500).json({ error: 'Serverfehler.' });
    }
  },
};
