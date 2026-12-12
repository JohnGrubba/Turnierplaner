module.exports = async function (req, res, next) {
  if (!req.currentUser) {
    const userId = req.session && req.session.userId;
    if (userId) {
      try { req.currentUser = await User.findOne({ id: userId }); } catch (e) {}
    }
  }
  if (!req.currentUser) {
    return res.status(401).json({ error: 'Bitte zuerst anmelden.' });
  }
  if (req.currentUser.disabled) {
    return res.status(403).json({ error: 'Dieses Konto wurde deaktiviert.' });
  }
  if (req.currentUser.role !== 'admin') {
    return res.status(403).json({ error: 'Nur der Administrator darf das.' });
  }
  return next();
};
