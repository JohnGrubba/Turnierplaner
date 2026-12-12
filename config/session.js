module.exports.session = {
  secret: process.env.SESSION_SECRET || 'turnierplaner-dev-secret-change-me-1234567890',
  cookie: { maxAge: 7 * 24 * 60 * 60 * 1000, httpOnly: true, sameSite: 'lax' },
};
