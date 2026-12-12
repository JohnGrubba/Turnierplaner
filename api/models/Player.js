module.exports = {
  attributes: {
    name: { type: 'string', required: true, unique: true, maxLength: 120 },
    nickname: { type: 'string', allowNull: true, maxLength: 80 },
    club: { type: 'string', allowNull: true, maxLength: 120 },
    notes: { type: 'string', allowNull: true, columnType: 'text' },
    archived: { type: 'boolean', defaultsTo: false },
    createdBy: { model: 'user' },
    tournaments: { collection: 'tournament', via: 'participants' },
  },
};
