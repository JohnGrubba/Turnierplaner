module.exports = async function (req, res, next) {
  const userId = req.session && req.session.userId;
  if (!userId) {
    return res.status(401).json({ error: 'Bitte zuerst anmelden.' });
  }
  try {
    const user = await User.findOne({ id: userId });
    if (!user || user.disabled) {
      req.session.destroy(() => {});
      return res.status(401).json({ error: 'Sitzung ungültig. Bitte neu anmelden.' });
    }
    req.currentUser = user;
    req.session.userRole = user.role;
    return next();
  } catch (e) {
    return res.status(500).json({ error: 'Serverfehler' });
  }
};
