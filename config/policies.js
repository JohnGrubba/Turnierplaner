// Defense in depth: routes in config/routes.js carry a singular `policy:` too.
// Controller mapping here applies the same rules even if a route is added later.
// Blueprints are disabled, so only explicitly routed actions are reachable.
module.exports.policies = {
  '*': true,
  AuthController: {
    login: true,
    logout: true,
    me: 'isAuthenticated',
    updateProfile: 'isAuthenticated',
  },
  UserController: {
    '*': ['isAuthenticated', 'isAdmin'],
    shareable: 'isAuthenticated',
  },
  PlayerController: {
    '*': 'isAuthenticated',
  },
  TournamentController: {
    '*': 'isAuthenticated',
    publicView: true,
  },
  MatchController: {
    '*': 'isAuthenticated',
  },
  VersionController: { '*': true },
  SocketController: {
    subscribe: true, // rooms are validated inside the action
  },
};
