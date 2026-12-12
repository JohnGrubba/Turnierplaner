// Serve the `assets/` folder directly as the public directory.
// (The generated app normally relies on the Grunt hook copying assets to
// `.tmp/public`; we disabled Grunt for a lean Bun-friendly setup, so point
// Sails' built-in static file serving at assets/ instead.)
module.exports.http = {};
module.exports.paths = {
  public: 'assets',
};
