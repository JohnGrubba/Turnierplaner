const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter((s) => /^https?:\/\//.test(s));

const socketsCfg = { transports: ['websocket', 'polling'] };
if (allowedOrigins.length) {
  socketsCfg.onlyAllowOrigins = allowedOrigins;
} else {
  // Self-hosted default: allow any origin (the app is used same-origin; the
  // session cookie is SameSite=Lax). Set ALLOWED_ORIGINS=https://deine-domain.de
  // to restrict socket connections to specific origins.
  socketsCfg.beforeConnect = function (handshake, proceed) { return proceed(undefined, true); };
}

module.exports = {
  datastores: {
    default: process.env.DATABASE_URL
      ? { adapter: 'sails-postgresql', url: process.env.DATABASE_URL }
      : { adapter: 'sails-disk' },
  },
  models: { migrate: 'alter' },
  blueprints: { actions: false, shortcuts: false, rest: false },
  session: {
    secret: process.env.SESSION_SECRET || 'turnierplaner-dev-secret-change-me-in-production-please',
    cookie: { maxAge: 7 * 24 * 60 * 60 * 1000, httpOnly: true, sameSite: 'lax' },
  },
  http: { cache: 60 * 60 * 1000, trustProxy: true },
  sockets: socketsCfg,
  log: { level: 'info' },
  port: process.env.PORT || 1337,
};
