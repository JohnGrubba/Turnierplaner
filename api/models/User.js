module.exports = {
  attributes: {
    email: { type: 'string', required: true, unique: true, maxLength: 254 },
    password: { type: 'string', required: true, protect: true },
    name: { type: 'string', required: true, maxLength: 120 },
    role: { type: 'string', isIn: ['admin', 'manager'], defaultsTo: 'manager' },
    disabled: { type: 'boolean', defaultsTo: false },
    ownedTournaments: { collection: 'tournament', via: 'owner' },
    sharedTournaments: { collection: 'tournament', via: 'collaborators' },
    createdPlayers: { collection: 'player', via: 'createdBy' },
  },
};
