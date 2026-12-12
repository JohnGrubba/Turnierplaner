module.exports = {
  attributes: {
    name: { type: 'string', required: true, maxLength: 160 },
    game: { type: 'string', required: true, isIn: ['schnapsen', 'tischtennis', 'drehfussball'] },
    format: {
      type: 'string', required: true,
      isIn: ['group-knockout', 'single-elimination', 'double-elimination', 'round-robin'],
    },
    formatConfig: { type: 'json', defaultsTo: {} },
    scoringConfig: { type: 'json', defaultsTo: {} },
    status: {
      type: 'string',
      isIn: ['draft', 'active', 'knockout', 'finished', 'archived'],
      defaultsTo: 'active',
    },
    venue: { type: 'string', allowNull: true, maxLength: 160 },
    scheduledDate: { type: 'string', allowNull: true, maxLength: 32 },
    description: { type: 'string', allowNull: true, columnType: 'text' },
    prizePool: { type: 'number', defaultsTo: 0 },
    entryFee: { type: 'number', defaultsTo: 0 },
    prizes: { type: 'json', defaultsTo: [] },
    participantOrder: { type: 'json', defaultsTo: [] },
    isPublic: { type: 'boolean', defaultsTo: false },
    // not `unique`: sails-disk forbids unique+nullable; slugs are 12-char random hex (collision-safe in practice)
    publicSlug: { type: 'string', allowNull: true, maxLength: 64 },
    owner: { model: 'user', required: true },
    participants: { collection: 'player', via: 'tournaments' },
    collaborators: { collection: 'user', via: 'sharedTournaments' },
    matches: { collection: 'match', via: 'tournament' },
  },
};
