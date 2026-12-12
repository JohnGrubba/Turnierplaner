const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let cachedVersion = null;
function computeVersion() {
  if (cachedVersion) return cachedVersion;
  try {
    const files = ['assets/js/app.js', 'assets/js/wizard.js', 'assets/js/tournament.js', 'assets/sw.js', 'assets/styles/app.css'];
    const hash = crypto.createHash('sha1');
    for (const f of files) {
      hash.update(fs.readFileSync(path.join(__dirname, '..', '..', f)));
      hash.update('\n');
    }
    cachedVersion = hash.digest('hex').slice(0, 12);
  } catch (e) {
    cachedVersion = 'dev-' + Date.now();
  }
  return cachedVersion;
}

module.exports = {
  index(req, res) {
    return res.json({ version: computeVersion() });
  },
};
