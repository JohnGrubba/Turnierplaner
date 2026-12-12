const bcrypt = require('bcryptjs');

module.exports.bootstrap = async function () {
  try {
    const email = (process.env.ADMIN_EMAIL || 'jo.grubbauer@gmail.com').trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || 'Kennwort1!';
    const name = (process.env.ADMIN_NAME || 'Jo Grubbauer').trim() || 'Administrator';
    let admin = await User.findOne({ email });
    if (!admin) {
      const hash = await bcrypt.hash(password, 10);
      admin = await User.create({ email, name, password: hash, role: 'admin', disabled: false }).fetch();
      sails.log.info('★ Administrator erstellt:', email);
    } else if (admin.role !== 'admin' || admin.disabled) {
      await User.updateOne({ id: admin.id }).set({ role: 'admin', disabled: false });
      sails.log.info('★ Administrator wiederhergestellt:', email);
    }
  } catch (e) {
    sails.log.error('Bootstrap (Admin) fehlgeschlagen:', e);
  }
};
