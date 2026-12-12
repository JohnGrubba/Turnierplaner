function pid(v) { return v && typeof v === 'object' ? v.id : v; }
function err(message, statusCode) { const e = new Error(message); e.statusCode = statusCode || 403; return e; }

async function loadPopulated(id) {
  const t = await Tournament.findOne({ id })
    .populate('participants').populate('collaborators').populate('owner');
  if (!t) throw err('Turnier nicht gefunden.', 404);
  return t;
}

function collabIds(t) {
  return (t.collaborators || []).map((c) => pid(c));
}
function isOwner(user, t) { return user && String(pid(t.owner)) === String(user.id); }
function isAdmin(user) { return user && user.role === 'admin'; }
function isCollab(user, t) { return user && collabIds(t).some((id) => String(id) === String(user.id)); }
function canView(user, t) { return !!(isAdmin(user) || isOwner(user, t) || isCollab(user, t) || t.isPublic); }
function canManage(user, t) { return !!(isAdmin(user) || isOwner(user, t) || isCollab(user, t)); }
function canShare(user, t) { return !!(isAdmin(user) || isOwner(user, t)); }

async function assertView(id, user) {
  const t = await loadPopulated(id);
  if (!user) {
    if (!t.isPublic) throw err('Bitte anmelden, um dieses Turnier zu sehen.', 401);
    return t;
  }
  if (!canView(user, t)) throw err('Du hast keinen Zugriff auf dieses Turnier. Bitte den Besitzer um eine Freigabe bitten.', 403);
  return t;
}
async function assertManage(id, user) {
  const t = await loadPopulated(id);
  if (!canManage(user, t)) throw err('Nur Besitzer, freigegebene Benutzer oder der Administrator dürfen hier etwas ändern.', 403);
  return t;
}
async function assertShare(id, user) {
  const t = await loadPopulated(id);
  if (!canShare(user, t)) throw err('Nur der Besitzer (oder Administrator) kann dieses Turnier freigeben.', 403);
  return t;
}

async function loadDetail(id, user) {
  const t = await assertView(id, user);
  const matches = await Match.find({ tournament: t.id }).sort('orderIndex ASC')
    .populate('player1').populate('player2').populate('winner');
  return Serialize.detail(t, { matches, currentUser: user || null });
}

module.exports = {
  pid,
  loadPopulated, collabIds, isOwner, isAdmin, isCollab, canView, canManage, canShare,
  assertView, assertManage, assertShare, loadDetail,
};
