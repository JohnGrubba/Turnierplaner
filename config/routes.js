module.exports.routes = {
  // SPA shell (hash routing on the client)
  '/': { view: 'pages/homepage' },
  '/public/:slug': { view: 'pages/homepage' },
  '/tournament/:id': { view: 'pages/homepage' },
  '/players': { view: 'pages/homepage' },
  '/admin': { view: 'pages/homepage' },
  '/tournaments/new': { view: 'pages/homepage' },

  'GET /api/version': { controller: 'VersionController', action: 'index' },

  // Auth
  'POST /api/auth/login': { controller: 'AuthController', action: 'login' },
  'POST /api/auth/logout': { controller: 'AuthController', action: 'logout' },
  'GET /api/auth/me': { controller: 'AuthController', action: 'me', policy: 'isAuthenticated' },
  'PATCH /api/me/profile': { controller: 'AuthController', action: 'updateProfile', policy: 'isAuthenticated' },
  'PUT /api/me/profile': { controller: 'AuthController', action: 'updateProfile', policy: 'isAuthenticated' },

  // Admin: user management
  'GET /api/users/shareable': { controller: 'UserController', action: 'shareable', policy: 'isAuthenticated' },
  'GET /api/users': { controller: 'UserController', action: 'index', policy: 'isAdmin' },
  'POST /api/users': { controller: 'UserController', action: 'create', policy: 'isAdmin' },
  'PATCH /api/users/:id': { controller: 'UserController', action: 'update', policy: 'isAdmin' },
  'PUT /api/users/:id': { controller: 'UserController', action: 'update', policy: 'isAdmin' },
  'DELETE /api/users/:id': { controller: 'UserController', action: 'destroy', policy: 'isAdmin' },

  // Players
  'GET /api/players': { controller: 'PlayerController', action: 'index', policy: 'isAuthenticated' },
  'POST /api/players': { controller: 'PlayerController', action: 'create', policy: 'isAuthenticated' },
  'PATCH /api/players/:id': { controller: 'PlayerController', action: 'update', policy: 'isAuthenticated' },
  'PUT /api/players/:id': { controller: 'PlayerController', action: 'update', policy: 'isAuthenticated' },
  'DELETE /api/players/:id': { controller: 'PlayerController', action: 'destroy', policy: 'isAuthenticated' },

  // Tournaments
  'GET /api/tournaments': { controller: 'TournamentController', action: 'index', policy: 'isAuthenticated' },
  'POST /api/tournaments': { controller: 'TournamentController', action: 'create', policy: 'isAuthenticated' },
  'GET /api/tournaments/public/:slug': { controller: 'TournamentController', action: 'publicView' },
  'GET /api/tournaments/:id': { controller: 'TournamentController', action: 'findOne', policy: 'isAuthenticated' },
  'PATCH /api/tournaments/:id': { controller: 'TournamentController', action: 'update', policy: 'isAuthenticated' },
  'PUT /api/tournaments/:id': { controller: 'TournamentController', action: 'update', policy: 'isAuthenticated' },
  'DELETE /api/tournaments/:id': { controller: 'TournamentController', action: 'destroy', policy: 'isAuthenticated' },
  'POST /api/tournaments/:id/share': { controller: 'TournamentController', action: 'share', policy: 'isAuthenticated' },
  'DELETE /api/tournaments/:id/share/:userId': { controller: 'TournamentController', action: 'unshare', policy: 'isAuthenticated' },
  'POST /api/tournaments/:id/participants': { controller: 'TournamentController', action: 'addParticipant', policy: 'isAuthenticated' },
  'DELETE /api/tournaments/:id/participants/:playerId': { controller: 'TournamentController', action: 'removeParticipant', policy: 'isAuthenticated' },
  'POST /api/tournaments/:id/shuffle': { controller: 'TournamentController', action: 'shuffleParticipants', policy: 'isAuthenticated' },
  'POST /api/tournaments/:id/generate-knockout': { controller: 'TournamentController', action: 'generateKnockout', policy: 'isAuthenticated' },
  'POST /api/tournaments/:id/duplicate': { controller: 'TournamentController', action: 'duplicate', policy: 'isAuthenticated' },

  // Matches
  'POST /api/tournaments/:id/matches': { controller: 'MatchController', action: 'create', policy: 'isAuthenticated' },
  'PATCH /api/matches/:id': { controller: 'MatchController', action: 'updateMeta', policy: 'isAuthenticated' },
  'PUT /api/matches/:id': { controller: 'MatchController', action: 'updateMeta', policy: 'isAuthenticated' },
  'POST /api/matches/:id/result': { controller: 'MatchController', action: 'submitResult', policy: 'isAuthenticated' },
  'POST /api/matches/:id/clear-result': { controller: 'MatchController', action: 'clearResult', policy: 'isAuthenticated' },
  'POST /api/matches/:id/walkover': { controller: 'MatchController', action: 'walkover', policy: 'isAuthenticated' },
  'DELETE /api/matches/:id': { controller: 'MatchController', action: 'destroy', policy: 'isAuthenticated' },

  // Realtime room subscription (over socket.io / sails.io.js)
  'GET /api/subscribe': { controller: 'SocketController', action: 'subscribe' },
  'POST /api/subscribe': { controller: 'SocketController', action: 'subscribe' },
};
