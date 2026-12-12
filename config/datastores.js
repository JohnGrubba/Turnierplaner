module.exports.datastores = {
  default: process.env.DATABASE_URL
    ? { adapter: 'sails-postgresql', url: process.env.DATABASE_URL }
    : { adapter: 'sails-disk' },
};
