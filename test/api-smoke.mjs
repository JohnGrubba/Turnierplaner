// API smoke/e2e test – run against a lifted app:  bun test/api-smoke.mjs
// Override target with BASE_URL env var. Creates uniquely-named test data.
const BASE = process.env.BASE_URL || 'http://localhost:1337';
let cookie = '';
let cookie2 = '';
const results = [];
function check(name, cond, extra='') {
  results.push([name, !!cond, extra]);
  console.log((cond?'PASS':'FAIL')+' '+name+(extra?' :: '+extra:''));
}
async function req(method, path, body, useCookie) {
  const headers = {'Content-Type':'application/json'};
  const c = useCookie===2?cookie2:cookie;
  if (c) headers.cookie = c;
  const res = await fetch(BASE+path, {method, headers, body: body?JSON.stringify(body):undefined});
  const setc = res.headers.get('set-cookie');
  if (setc && useCookie!==2) cookie = setc.split(';')[0];
  if (setc && useCookie===2) cookie2 = setc.split(';')[0];
  let data={}; try{ data=await res.json(); }catch(e){}
  return {status:res.status, data};
}
async function login(email,pw,which){
  const r = await req('POST','/api/auth/login',{email,password:pw}, which||1);
  return r;
}
const S = Date.now().toString().slice(-6);

// admin login
let r = await login('jo.grubbauer@gmail.com','Kennwort1!');
check('admin login', r.status===200 && r.data.user.role==='admin', JSON.stringify(r.data).slice(0,120));

// create manager user (admin only)
r = await req('POST','/api/users',{name:'Test Manager '+S,email:`mgr${S}@test.de`,password:'Manager1!',role:'manager'});
check('admin creates manager', r.status===201, JSON.stringify(r.data).slice(0,160));
const mgrId = r.data.user?.id;
// manager login, try create user -> 403
let r2 = await login(`mgr${S}@test.de`,'Manager1!',2);
check('manager login', r2.status===200, JSON.stringify(r2.data).slice(0,120));
r2 = await req('POST','/api/users',{name:'Evil',email:`evil${S}@test.de`,password:'Evilpass1!',role:'manager'},2);
check('manager cannot create users (403)', r2.status===403, 'status='+r2.status+' '+JSON.stringify(r2.data).slice(0,120));
r2 = await req('GET','/api/users',null,2);
check('manager cannot list users (403)', r2.status===403, 'status='+r2.status);

// players
let players=[];
for (let i=1;i<=8;i++){
  const rr = await req('POST','/api/players',{name:`Spieler${i} ${S}`});
  if (rr.data.player) players.push(rr.data.player);
}
check('created 8 players', players.length===8, 'got '+players.length+' '+JSON.stringify(players[0]||rr?.data||''));
const ids = players.map(p=>p.id);

// --- Tischtennis group+knockout ---
r = await req('POST','/api/tournaments',{
  name:'TT Gruppen Test '+S, game:'tischtennis', format:'group-knockout',
  formatConfig:{groupSize:4, advancePerGroup:2, includeThirdPlace:true},
  scoringConfig:{setTarget:11, setsToWin:3, pointsWin:2, pointsLoss:0},
  participantIds: ids, seeding:'order',
  entryFee:25, prizes:[{label:'1. Platz',amount:100},{label:'2. Platz',amount:60},{label:'3. Platz',amount:40}],
  isPublic:true,
});
check('create TT group tournament', r.status===201, JSON.stringify(r.data).slice(0,300));
const tt = r.data.tournament;
check('TT matches = 12 group matches (2 groups x 6)', tt.matches.length===12, 'got '+tt.matches.length);
check('TT servers sets=3 target11', tt.scoringConfig.setsToWin===3 && tt.scoringConfig.setTarget===11);
check('TT public slug present', !!tt.publicSlug);
check('prizePool auto = entryFee 25 x 8 participants = 200', tt.prizePool===200, 'pool='+tt.prizePool);
{
  const pr = await req('PATCH',`/api/tournaments/${tt.id}`,{entryFee:10, prizePool:9999});
  check('PATCH entryFee recomputes pool (10x8=80, manual 9999 ignored)', pr.data.tournament.prizePool===80, 'pool='+pr.data.tournament.prizePool);
  const pr2 = await req('PATCH',`/api/tournaments/${tt.id}`,{entryFee:25});
  check('PATCH entryFee back to 25 -> pool 200', pr2.data.tournament.prizePool===200, 'pool='+pr2.data.tournament.prizePool);
}
const ttId = tt.id, ttSlug = tt.publicSlug;

// invalid set: 11:10 incomplete
let gm = tt.matches[0];
r = await req('POST',`/api/matches/${gm.id}/result`,{sets:[{s1:11,s2:10},{s1:11,s2:3},{s1:11,s2:3}]});
check('TT 11:10 rejected', r.status===400, JSON.stringify(r.data).slice(0,160));
// valid deuce 12:10
r = await req('POST',`/api/matches/${gm.id}/result`,{sets:[{s1:12,s2:10},{s1:11,s2:3},{s1:11,s2:3}]});
check('TT deuce 12:10 accepted, done', r.status===200 && r.data.tournament.matches.find(m=>m.id===gm.id).status==='done', JSON.stringify(r.data).slice(0,200));
// live partial
gm = tt.matches[1];
r = await req('POST',`/api/matches/${gm.id}/result`,{sets:[{s1:5,s2:3}], live:true});
check('TT live partial saved', r.status===200 && r.data.tournament.matches.find(m=>m.id===gm.id).status==='live', JSON.stringify(r.data).slice(0,200));
r = await req('POST',`/api/matches/${gm.id}/result`,{sets:[{s1:11,s2:3},{s1:11,s2:3},{s1:11,s2:3}], live:true, liveOnly:true});
check('TT liveOnly autosave keeps match LIVE (not done) even at decided score', r.status===200 && r.data.tournament.matches.find(m=>m.id===gm.id).status==='live' && !r.data.tournament.matches.find(m=>m.id===gm.id).winner, JSON.stringify(r.data.tournament.matches.find(m=>m.id===gm.id)).slice(0,200));
r = await req('POST',`/api/matches/${gm.id}/result`,{sets:[{s1:11,s2:3},{s1:11,s2:3},{s1:11,s2:3}]});
check('TT live finished', r.status===200 && r.data.tournament.matches.find(m=>m.id===gm.id).status==='done');
// clear result
r = await req('POST',`/api/matches/${gm.id}/clear-result`,{});
check('TT clear result', r.status===200 && r.data.tournament.matches.find(m=>m.id===gm.id).status!=='done');

// finish all remaining group matches with player1 wins 3:0 (quick)
let detail = (await req('GET',`/api/tournaments/${ttId}`)).data.tournament;
for (const m of detail.matches.filter(m=>m.stage==='group' && m.status!=='done')) {
  const rr2 = await req('POST',`/api/matches/${m.id}/result`,{sets:[{s1:11,s2:5},{s1:11,s2:5},{s1:11,s2:5}]});
  if (rr2.status!==200) console.log('  group finish fail', m.id, JSON.stringify(rr2.data));
}
detail = (await req('GET',`/api/tournaments/${ttId}`)).data.tournament;
const stA = detail.standings['A'], stB = detail.standings['B'];
check('standings groups A/B 4 rows', stA?.length===4 && stB?.length===4, JSON.stringify(Object.keys(detail.standings)));
check('standings leader has 6 pts (3 wins x2)', stA[0].points===6 && stA[0].won===3, JSON.stringify(stA[0]));
// manager (not shared yet) cannot see tournament
r2 = await req('GET',`/api/tournaments/${ttId}`,null,2);
check('manager read-only before share (public link)', r2.status===200 && r2.data.tournament.canManage===false, 'status='+r2.status+' canManage='+(r2.data.tournament&&r2.data.tournament.canManage));
// share with manager
r = await req('POST',`/api/tournaments/${ttId}/share`,{userId:mgrId});
check('share with manager', r.status===200 && r.data.tournament.collaborators.some(c=>String(c.id)===String(mgrId)), JSON.stringify(r.data).slice(0,200));
r2 = await req('GET',`/api/tournaments/${ttId}`,null,2);
check('manager sees after share', r2.status===200, 'status='+r2.status);
check('manager canManage', r2.data.tournament.canManage===true && r2.data.tournament.myRole==='collaborator');
// public view unauthenticated: need fresh fetch without cookie — use cookie='' hack: temporarily
{
  const res = await fetch(BASE+`/api/tournaments/public/${ttSlug}`);
  const d = await res.json();
  check('public view unauth', res.status===200 && d.tournament.canManage===false && d.tournament.myRole==='public', JSON.stringify(d).slice(0,160));
}
// generate knockout
r = await req('POST',`/api/tournaments/${ttId}/generate-knockout`,{});
check('generate knockout', r.status===200, JSON.stringify(r.data).slice(0,200));
detail = r.data.tournament;
const ko = detail.matches.filter(m=>m.bracket==='knockout');
const tp = detail.matches.filter(m=>m.stage==='third-place');
check('knockout = semi x2 + final', ko.length===3, 'ko='+ko.length+' stages='+ko.map(m=>m.stage).join(','));
check('third place match exists', tp.length===1);
// play semis + final: player1 wins; propagation check
let semis = ko.filter(m=>m.stage==='semifinal');
for (const m of semis) await req('POST',`/api/matches/${m.id}/result`,{sets:[{s1:11,s2:1},{s1:11,s2:1},{s1:11,s2:1}]});
detail = (await req('GET',`/api/tournaments/${ttId}`)).data.tournament;
const fin = detail.matches.find(m=>m.stage==='final');
check('final has both players after semis', !!(fin.player1 && fin.player2), JSON.stringify(fin));
const thirdM = detail.matches.find(m=>m.stage==='third-place');
check('third-place has both players', !!(thirdM.player1 && thirdM.player2), JSON.stringify(thirdM));
// try changing a semi result while final not played -> allowed (final no result) ; then play final, then try change semi -> 409
let r3 = await req('POST',`/api/matches/${semis[0].id}/result`,{sets:[{s1:11,s2:9},{s1:11,s2:9},{s1:11,s2:9}]});
check('change semi before final played ok', r3.status===200, JSON.stringify(r3.data).slice(0,120));
await req('POST',`/api/matches/${fin.id}/result`,{sets:[{s1:11,s2:2},{s1:11,s2:2},{s1:11,s2:2}]});
detail = (await req('GET',`/api/tournaments/${ttId}`)).data.tournament;
check('champion set after final', !!detail.champion, JSON.stringify(detail.champion));
check('podium has 1st', detail.podium.some(p=>p.place===1), JSON.stringify(detail.podium));
r2 = await req('POST',`/api/matches/${semis[0].id}/result`,{sets:[{s1:11,s2:1},{s1:11,s2:1},{s1:11,s2:1}]},2);
check('manager blocked changing semi after final (409)', r2.status===409, 'status='+r2.status+' '+JSON.stringify(r2.data).slice(0,160));

// --- Schnapsen single elimination (5 players -> byes) ---
r = await req('POST','/api/tournaments',{
  name:'Schnapsen KO '+S, game:'schnapsen', format:'single-elimination',
  formatConfig:{includeThirdPlace:true},
  scoringConfig:{setTarget:66, setsToWin:2, pointsWin:2, pointsLoss:0},
  participantIds: ids.slice(0,5), seeding:'order',
});
check('create schnapsen KO 5p', r.status===201, JSON.stringify(r.data).slice(0,200));
const sn = r.data.tournament;
const byes = sn.matches.filter(m=>m.status==='bye');
check('schnapsen byes for top seeds (3 byes pad to 8)', byes.length===3, 'byes='+byes.length+' total='+sn.matches.length+' statuses='+sn.matches.map(m=>m.status).join(','));
// schnapsen: per-Bummerl scores entered (7:2, 5:7, ...), match to 2 won Bummerl, no individual parties
let sm = sn.matches.find(m=>m.status==='ready');
r = await req('POST',`/api/matches/${sm.id}/result`,{sets:[{s1:7,s2:7}]});
check('schnapsen Bummerl 7:7 invalid (both >=7)', r.status===400, JSON.stringify(r.data).slice(0,160));
r = await req('POST',`/api/matches/${sm.id}/result`,{sets:[{s1:66,s2:47}]});
check('schnapsen partie score 66:47 rejected', r.status===400, JSON.stringify(r.data).slice(0,160));
r = await req('POST',`/api/matches/${sm.id}/result`,{sets:[{s1:7,s2:2}]});
check('schnapsen one Bummerl does not finish first-to-2 match (400)', r.status===400, JSON.stringify(r.data).slice(0,160));
r = await req('POST',`/api/matches/${sm.id}/result`,{sets:[{s1:7,s2:2},{s1:4,s2:2}], live:true});
check('schnapsen live: Bummerl 7:2 + current 4:2 saved, match score 1:0', r.status===200 && r.data.tournament.matches.find(m=>m.id===sm.id).status==='live' && r.data.tournament.matches.find(m=>m.id===sm.id).score1===1, JSON.stringify(r.data).slice(0,200));
r = await req('POST',`/api/matches/${sm.id}/result`,{sets:[{s1:7,s2:2},{s1:5,s2:7},{s1:7,s2:4}]});
{
  const fm = r.data.tournament && r.data.tournament.matches.find(m=>m.id===sm.id);
  check('schnapsen 7:2,5:7,7:4 -> done, Bummerlstand 2:1', r.status===200 && fm && fm.status==='done' && fm.score1===2 && fm.score2===1, JSON.stringify(fm).slice(0,200));
}
// --- Drehfussball double elimination 8 ---
r = await req('POST','/api/tournaments',{
  name:'Drehfuss DE '+S, game:'drehfussball', format:'double-elimination',
  scoringConfig:{setTarget:5, setsToWin:2, pointsWin:2, pointsLoss:0},
  participantIds: ids, seeding:'order',
});
check('create drehfussball double-elim', r.status===201, JSON.stringify(r.data).slice(0,200));
const deId = r.data.tournament.id;
{
  let d = (await req('GET',`/api/tournaments/${deId}`)).data.tournament;
  const counts = {};
  d.matches.forEach(m=>{ const k=m.bracket+'/'+m.stage; counts[k]=(counts[k]||0)+1; });
  console.log('  DE match counts:', JSON.stringify(counts), 'total', d.matches.length);
  check('DE total matches 14 (7 WB incl? WB7 + LB6 + GF + GFreset = 15?)', d.matches.length>=14, 'got '+d.matches.length);
  // play all matches player1 wins, iterating until champion (GF reset may appear)
  for (let iter=0; iter<30; iter++) {
    d = (await req('GET',`/api/tournaments/${deId}`)).data.tournament;
    if (d.champion) break;
    const ready = d.matches.filter(m=>m.status==='ready' && m.player1 && m.player2);
    if (!ready.length) { console.log('  DE stuck, champion=', d.champion); break; }
    for (const m of ready) {
      const cur = (await req('GET',`/api/tournaments/${deId}`)).data.tournament.matches.find(x=>x.id===m.id);
      if (cur.status!=='ready') continue;
      const rr3 = await req('POST',`/api/matches/${m.id}/result`,{sets:[{s1:5,s2:2},{s1:5,s2:2}]});
      if (rr3.status!==200) console.log('  DE play fail', m.id, m.stage, JSON.stringify(rr3.data).slice(0,200));
    }
  }
  d = (await req('GET',`/api/tournaments/${deId}`)).data.tournament;
  check('DE champion decided', !!d.champion, 'champion='+JSON.stringify(d.champion)+' progress='+JSON.stringify(d.progress));
  const gf2 = d.matches.find(m=>m.stage==='grand-final-reset');
  console.log('  GF reset status:', gf2?.status, 'GF winner==player1 path');
}
// DE reset path test: make WB champ lose GF to LB champ
{
  r = await req('POST','/api/tournaments',{
    name:'Drehfuss DE Reset '+S, game:'drehfussball', format:'double-elimination',
    scoringConfig:{setTarget:5, setsToWin:2, pointsWin:2, pointsLoss:0},
    participantIds: ids.slice(0,4), seeding:'order',
  });
  const did = r.data.tournament.id;
  let d = r.data.tournament;
  // play WB matches player1 wins; GF: player2 (LB champ) wins -> reset ready; then reset player1 (=WB champ) wins -> champion
  for (let iter=0; iter<20; iter++) {
    d = (await req('GET',`/api/tournaments/${did}`)).data.tournament;
    if (d.champion) break;
    const ready = d.matches.filter(m=>m.status==='ready' && m.player1 && m.player2);
    for (const m of ready) {
      const isGF = m.stage==='grand-final';
      const sets = isGF ? [{s1:1,s2:5},{s1:2,s2:5}] : [{s1:5,s2:1},{s1:5,s2:1}];
      const rr4 = await req('POST',`/api/matches/${m.id}/result`,{sets});
      if (rr4.status!==200) console.log('  DEreset play fail', m.stage, JSON.stringify(rr4.data).slice(0,180));
    }
  }
  d = (await req('GET',`/api/tournaments/${did}`)).data.tournament;
  const gf2 = d.matches.find(m=>m.stage==='grand-final-reset');
  check('DE reset champion (WB champ wins reset as player1)', !!d.champion && String(d.champion.id)===String(gf2.player1), 'champ='+JSON.stringify(d.champion)+' gf2='+JSON.stringify({p1:gf2.player1,p2:gf2.player2,w:gf2.winner,st:gf2.status}));
}

// --- Round robin ---
r = await req('POST','/api/tournaments',{
  name:'Liga Test '+S, game:'tischtennis', format:'round-robin',
  formatConfig:{includePlayoffs:true, playoffSize:4, includeThirdPlace:false},
  scoringConfig:{setTarget:11, setsToWin:3, pointsWin:2, pointsLoss:0},
  participantIds: ids.slice(0,5),
});
check('create round-robin 5p (10 matches)', r.status===201 && r.data.tournament.matches.length===10, 'got '+r.data.tournament.matches.length);

// --- validation edges ---
r = await req('POST','/api/tournaments',{name:'Bad '+S, game:'tischtennis', format:'double-elimination', participantIds: ids.slice(0,3)});
check('double-elim <4 rejected', r.status===400, 'status='+r.status);
r = await req('POST','/api/players',{name: players[0].name});
check('duplicate player rejected 409', r.status===409, 'status='+r.status+' '+JSON.stringify(r.data).slice(0,120));

const fails = results.filter(x=>!x[1]);
console.log(`\n=== ${results.length-fails.length}/${results.length} passed ===`);
if (fails.length) process.exit(1);
