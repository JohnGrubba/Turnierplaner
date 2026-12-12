/* Tournament creation wizard */
(function () {
  'use strict';
  var TP = window.TP = window.TP || {};
  var esc = TP.esc, api = TP.api, $ = TP.$;

  var EXAMPLE_PLAYERS = ['Anna Müller', 'Jonas Grubbauer', 'Lisa Steiner', 'Max Huber', 'Sophie Wagner', 'Paul Berger', 'Mia Fischer', 'Lukas Weber'];

  function defaultWizard() {
    return {
      step: 1,
      name: '', game: 'tischtennis', format: 'group-knockout',
      groupSize: 4, advancePerGroup: 2, includeThirdPlace: false, includePlayoffs: false, playoffSize: 4,
      scoring: { setTarget: 11, setsToWin: 3, pointsWin: 2, pointsLoss: 0 },
      participantIds: [], newNames: '', seeding: 'order',
      scheduledDate: '', venue: '', entryFee: '', prizePool: '',
      prizes: [{ label: '1. Platz', amount: '' }, { label: '2. Platz', amount: '' }, { label: '3. Platz', amount: '' }],
      description: '', isPublic: false,
      playerSearch: '',
    };
  }

  function collect() {
    var w = TP.state.wizard; if (!w) return;
    var set = function (id, key) { var el = $(id); if (el) w[key] = el.value; };
    set('wz-name', 'name');
    var g = document.querySelector('input[name=wz-game]:checked'); if (g) w.game = g.value;
    var f = document.querySelector('input[name=wz-format]:checked'); if (f) w.format = f.value;
    set('wz-groupSize', 'groupSize'); set('wz-advance', 'advancePerGroup');
    set('wz-playoffSize', 'playoffSize');
    set('wz-setTarget', 'scoring_setTarget'); set('wz-setsToWin', 'scoring_setsToWin');
    set('wz-pointsWin', 'scoring_pointsWin'); set('wz-pointsLoss', 'scoring_pointsLoss');
    if ($('wz-newnames')) w.newNames = $('wz-newnames').value;
    var s = document.querySelector('input[name=wz-seeding]:checked'); if (s) w.seeding = s.value;
    set('wz-date', 'scheduledDate'); set('wz-venue', 'venue'); set('wz-entry', 'entryFee');
    set('wz-desc', 'description');
    if ($('wz-third')) w.includeThirdPlace = $('wz-third').checked;
    if ($('wz-playoffs')) w.includePlayoffs = $('wz-playoffs').checked;
    if ($('wz-public')) w.isPublic = $('wz-public').checked;
    // prizes
    var rows = document.querySelectorAll('.wz-prize-row');
    if (rows.length) {
      w.prizes = Array.prototype.map.call(rows, function (row) {
        var l = row.querySelector('.pz-label'), a = row.querySelector('.pz-amount');
        return { label: l ? l.value : '', amount: a ? a.value : '' };
      });
    }
    // sync scoring sub-object
    w.scoring = {
      setTarget: w.game === 'schnapsen' ? 66 : (parseInt(w.scoring_setTarget, 10) || TP.GAMES[w.game].defaults.setTarget),
      setsToWin: w.game === 'schnapsen' ? Math.min(3, Math.max(1, parseInt(w.scoring_setsToWin, 10) || 2)) : (parseInt(w.scoring_setsToWin, 10) || TP.GAMES[w.game].defaults.setsToWin),
      pointsWin: w.scoring_pointsWin === undefined || w.scoring_pointsWin === '' ? 2 : Number(w.scoring_pointsWin),
      pointsLoss: w.scoring_pointsLoss === undefined || w.scoring_pointsLoss === '' ? 0 : Number(w.scoring_pointsLoss),
    };
  }

  function applyGameDefaults() {
    var w = TP.state.wizard;
    var d = TP.GAMES[w.game].defaults;
    w.scoring = Object.assign({}, d);
    w.scoring_setTarget = d.setTarget; w.scoring_setsToWin = d.setsToWin; w.scoring_pointsWin = d.pointsWin; w.scoring_pointsLoss = d.pointsLoss;
  }

  function stepsBar(step) {
    var labels = ['Spiel & Modus', 'Teilnehmer', 'Preise & Details', 'Prüfen'];
    return '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px">' + labels.map(function (l, i) {
      var n = i + 1;
      var active = n === step, done = n < step;
      return '<span class="badge" style="padding:7px 12px;font-size:.85rem;' + (active ? 'background:var(--primary);color:#fff;border-color:transparent' : done ? 'background:var(--primary-soft);color:var(--primary-2)' : '') + '">' + (done ? '✓ ' : n + '. ') + esc(l) + '</span>';
    }).join('') + '</div>';
  }

  function prizeRowsHtml(prizes) {
    return prizes.map(function (p, i) {
      return '<div class="prize-row wz-prize-row"><span class="place">Platz ' + (i + 1) + '</span>' +
        '<input type="text" class="pz-label" value="' + esc(p.label) + '" placeholder="Bezeichnung, z. B. Sieger">' +
        '<input type="number" class="pz-amount" min="0" step="0.01" value="' + esc(p.amount) + '" placeholder="0,00 €">' +
        '<button type="button" class="icon-btn" onclick="TP.wzRemovePrize(' + i + ')" title="Zeile entfernen">×</button></div>';
    }).join('');
  }

  function step1Html(w) {
    var g = TP.GAMES[w.game];
    var fmtBoxes = Object.keys(TP.FORMATS).map(function (k) {
      var f = TP.FORMATS[k];
      return '<label class="choice"><input type="radio" name="wz-format" value="' + k + '"' + (w.format === k ? ' checked' : '') + ' onchange="TP.wzFormatChanged()">' +
        '<span class="box"><b>' + esc(f.label) + '</b><span>' + esc(f.desc) + '</span></span></label>';
    }).join('');
    var gameBoxes = Object.keys(TP.GAMES).map(function (k) {
      var gm = TP.GAMES[k];
      return '<label class="choice"><input type="radio" name="wz-game" value="' + k + '"' + (w.game === k ? ' checked' : '') + ' onchange="TP.wzGameChanged()">' +
        '<span class="box"><span class="game-ic" style="color:' + gm.color + '">' + gm.icon + '</span><b>' + esc(gm.label) + '</b></span></label>';
    }).join('');

    var fmtOptions = '';
    if (w.format === 'group-knockout') {
      fmtOptions = '<div class="form-grid">' +
        '<div class="field"><label for="wz-groupSize">Spieler pro Gruppe</label><select id="wz-groupSize">' +
        [3, 4, 5, 6, 8].map(function (n) { return '<option value="' + n + '"' + (String(w.groupSize) === String(n) ? ' selected' : '') + '>' + n + ' Spieler</option>'; }).join('') + '</select>' +
        '<div class="hint">Die Gruppeneinteilung erfolgt automatisch (gesetzt/snake), sodass Starke verteilt werden.</div></div>' +
        '<div class="field"><label for="wz-advance">Pro Gruppe weiter ins Viertelfinale/K.o.</label><select id="wz-advance">' +
        [1, 2, 3].map(function (n) { return '<option value="' + n + '"' + (String(w.advancePerGroup) === String(n) ? ' selected' : '') + '>Die besten ' + n + (n === 1 ? 'er' : '') + '</option>'; }).join('') + '</select>' +
        '<div class="hint">Tipp: 8 Spieler = 2 Gruppen à 4, Top 2 → Halbfinale. 16 Spieler = 4 Gruppen à 4, Top 2 → Viertelfinale.</div></div></div>';
    } else if (w.format === 'round-robin') {
      fmtOptions = '<div class="form-grid">' +
        '<div class="field"><label class="check-item"><input type="checkbox" id="wz-playoffs"' + (w.includePlayoffs ? ' checked' : '') + ' onchange="TP.wzCollect()"> <span>Danach Playoffs spielen<small>Die besten Spieler spielen anschließend ein K.o. (Halb- & Finale)</small></span></label></div>' +
        '<div class="field"><label for="wz-playoffSize">Playoff-Größe</label><select id="wz-playoffSize"><option value="4"' + (String(w.playoffSize) === '4' ? ' selected' : '') + '>Top 4 (Halbfinale + Finale)</option><option value="8"' + (String(w.playoffSize) === '8' ? ' selected' : '') + '>Top 8 (Viertelfinale …)</option></select><div class="hint">Der Button „Playoffs erstellen“ erscheint, sobald du die Liga ausgewertet hast.</div></div></div>';
    } else if (w.format === 'single-elimination') {
      fmtOptions = '<div class="help-box">Der Turnierbaum wird sofort erstellt. Bei nicht passender Teilnehmerzahl (keine Zweierpotenz) erhalten die Topgesetzten ein Freilos. Die Setzreihenfolge wird im nächsten Schritt gewählt.</div>';
    } else if (w.format === 'double-elimination') {
      fmtOptions = '<div class="help-box">Im Verliererbaum geht es weiter, bis das <b>Grand Final</b> steht. Gewinnt der Verliererbaum-Sieger das Finale, gibt es ein entscheidendes Reset-Spiel. Mindestens 4 Teilnehmer.</div>';
    }

    var thirdRow = (w.format !== 'double-elimination') ?
      '<div class="field"><label class="check-item"><input type="checkbox" id="wz-third"' + (w.includeThirdPlace ? ' checked' : '') + ' onchange="TP.wzCollect()"> <span>Spiel um Platz 3<small>Die beiden Halbfinal-Verlierer spielen um Bronze</small></span></label></div>' : '';

    return stepsBar(1) +
      '<div id="wz-err"></div>' +
      '<div class="field"><label for="wz-name">Turniername *</label><input id="wz-name" type="text" value="' + esc(w.name) + '" placeholder="z. B. Vereinsmeisterschaft 2026" required></div>' +
      '<div class="field"><label>Welches Spiel?</label><div class="choice-grid">' + gameBoxes + '</div></div>' +
      '<div class="field"><label>Welcher Modus?</label><div class="choice-grid two">' + fmtBoxes + '</div></div>' +
      '<div id="wz-fmt-opts">' + fmtOptions + '</div>' + thirdRow +
      '<h3 style="margin-top:18px">Wertungsregeln für ' + esc(g.label) + '</h3>' +
      '<div class="help-box" id="wz-game-help">' + g.help + '<br><span class="muted small">Beispiel: ' + esc(g.example) + '</span></div>' +
      '<div class="form-grid" style="margin-top:12px">' +
      '<div class="field"><label for="wz-setTarget">' + (w.game === 'drehfussball' ? 'Toreziel pro Spiel' : w.game === 'schnapsen' ? 'Partie-Ziel (Erklärung, wird nicht eingetragen)' : 'Punkteziel pro Satz') + '</label>' +
      (w.game === 'schnapsen'
        ? '<input id="wz-setTarget" type="text" value="66 Augen – nur Info" disabled>'
        : '<input id="wz-setTarget" type="number" min="1" value="' + esc(w.scoring.setTarget) + '">') +
      '<div class="hint">' + (w.game === 'schnapsen' ? 'Nur zur Erklärung: Eine Partie endet bei 66 Augen – eingetragen werden nur die Bummerl-Endstände (Spielpunkte).' : w.game === 'tischtennis' ? 'Verlängerung um 2 bei Gleichstand ist fest eingestellt.' : 'Üblich sind 5 Tore (schnell) oder 10 Tore (lang).') + '</div></div>' +
      (w.game === 'schnapsen'
        ? '<div class="field"><label for="wz-setsToWin">Match gewinnt, wer zuerst … Bummerl gewinnt</label><select id="wz-setsToWin">' + [1, 2, 3].map(function (n) { return '<option value="' + n + '"' + (String(w.scoring.setsToWin) === String(n) ? ' selected' : '') + '>' + n + ' Bummerl' + (n === 2 ? ' (Turnier-Standard)' : n === 1 ? ' (einzelnes Bummerl)' : '') + '</option>'; }).join('') + '</select><div class="hint">Pro Bummerl wird nur sein Spielpunkte-Endstand eingetragen (z. B. 7:2) – nie die einzelnen Partien.</div></div>'
        : '<div class="field"><label for="wz-setsToWin">Match gewinnt, wer zuerst … ' + (w.game === 'tischtennis' ? 'Sätze' : 'Spiele') + ' gewinnt</label>' +
      '<select id="wz-setsToWin">' + [1, 2, 3, 4].map(function (n) {
        var bo = n === 1 ? 'Einzelspiel' : 'Best of ' + (n * 2 - 1);
        return '<option value="' + n + '"' + (String(w.scoring.setsToWin) === String(n) ? ' selected' : '') + '>' + n + ' · ' + bo + '</option>';
      }).join('') + '</select></div>') +
      '<div class="field"><label for="wz-pointsWin">Gruppenpunkte bei Sieg</label><select id="wz-pointsWin">' +
      [1, 2, 3].map(function (n) { return '<option value="' + n + '"' + (String(w.scoring.pointsWin) === String(n) ? ' selected' : '') + '>' + n + ' Punkte</option>'; }).join('') + '</select>' +
      '<div class="hint">Für Tabellen in Gruppen- und Ligaphase. Standard 2 (Tischtennis-üblich).</div></div>' +
      '<div class="field"><label for="wz-pointsLoss">Gruppenpunkte bei Niederlage</label><select id="wz-pointsLoss">' +
      [0, 1].map(function (n) { return '<option value="' + n + '"' + (String(w.scoring.pointsLoss) === String(n) ? ' selected' : '') + '>' + n + ' Punkte</option>'; }).join('') + '</select></div>' +
      '</div>' +
      '<div style="display:flex;justify-content:flex-end;margin-top:16px"><button class="btn large" onclick="TP.wzNext(2)">Weiter zu den Teilnehmern →</button></div>';
  }

  function participantCount(w) {
    var fromList = (w.participantIds || []).length;
    var fromNames = String(w.newNames || '').split(/[\n,;]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    // de-dupe names against selected player names roughly
    return { list: fromList, names: fromNames, total: fromList + fromNames.length };
  }

  function step2Html(w, players) {
    var q = (w.playerSearch || '').toLowerCase();
    var visible = players.filter(function (p) {
      return !p.archived && (!q || (p.name + ' ' + (p.nickname || '') + ' ' + (p.club || '')).toLowerCase().indexOf(q) >= 0);
    });
    var counts = participantCount(w);
    var selNames = players.filter(function (p) { return (w.participantIds || []).some(function (id) { return String(id) === String(p.id); }); })
      .map(function (p) { return p.name; });
    var chips = selNames.map(function (n, i) {
      return '<span class="player-chip">' + esc(n) + '</span>';
    }).join('');
    var minHint = w.format === 'group-knockout' ? 'Mindestens 4 Teilnehmer (empfohlen: 8, 12 oder 16)' :
      w.format === 'double-elimination' ? 'Mindestens 4 Teilnehmer (ideal: 4, 8 oder 16)' :
      'Mindestens 2 Teilnehmer';
    return stepsBar(2) +
      '<div id="wz-err"></div>' +
      '<div class="help-box" style="margin-bottom:14px"><b>' + counts.total + ' Teilnehmer ausgewählt.</b> ' + esc(minHint) + '. Gespeicherte Spieler einfach antippen – neue Namen (z. B. Gastspieler) werden automatisch gespeichert und stehen beim nächsten Turnier bereit.</div>' +
      '<div class="field"><label for="wz-ps">Gespeicherte Spieler suchen</label><input type="search" id="wz-ps" value="' + esc(w.playerSearch) + '" placeholder="Name oder Verein …"></div>' +
      '<div class="check-list" id="wz-plist">' +
      (visible.length ? visible.map(function (p) {
        var sel = (w.participantIds || []).some(function (id) { return String(id) === String(p.id); });
        return '<label class="check-item' + (sel ? ' sel' : '') + '"><input type="checkbox" ' + (sel ? 'checked' : '') + ' onchange="TP.wzTogglePlayer(' + p.id + ', this.checked)"><span>' + esc(p.name) + (p.club ? '<small>' + esc(p.club) + '</small>' : '') + '</span></label>';
      }).join('') : '<p class="muted" style="padding:12px">Keine Spieler gefunden. Lege unten neue Namen an – sie werden gespeichert.</p>') +
      '</div>' +
      (chips ? '<div class="field" style="margin-top:10px"><label>Ausgewählt</label><div class="chip-row">' + chips + '</div></div>' : '') +
      '<div class="form-grid" style="margin-top:14px;align-items:start">' +
      '<div class="field"><label for="wz-newnames">Neue Spieler / Teams hinzufügen</label><textarea id="wz-newnames" placeholder="Ein Name pro Zeile, z. B.:&#10;Anna Müller&#10;Lisa & Jonas (Drehfußball-Team)">' + esc(w.newNames) + '</textarea>' +
      '<div class="hint">Oder erst Spieler unter „Spieler“ anlegen und hier auswählen.</div></div>' +
      '<div class="field"><label>Setzreihenfolge</label>' +
      '<label class="check-item" style="margin-bottom:8px"><input type="radio" name="wz-seeding" value="order" onchange="TP.wzCollect()"' + (w.seeding === 'order' ? ' checked' : '') + '> <span>Reihenfolge wie ausgewählt<small>Erster = Gesetzter Nr. 1 (nur bei K.o.-Start relevant, Gruppen werden gesetzt verteilt)</small></span></label>' +
      '<label class="check-item" style="margin-bottom:8px"><input type="radio" name="wz-seeding" value="random" onchange="TP.wzCollect()"' + (w.seeding === 'random' ? ' checked' : '') + '> <span>Zufällig auslosen<small>Fair für alle – Empfehlung bei reinen Spaßturnieren</small></span></label>' +
      '<label class="check-item"><input type="radio" name="wz-seeding" value="name" onchange="TP.wzCollect()"' + (w.seeding === 'name' ? ' checked' : '') + '> <span>Alphabetisch<small>Nach Namen sortiert setzen</small></span></label>' +
      '</div></div>' +
      '<div style="display:flex;gap:8px;justify-content:space-between;margin-top:16px;flex-wrap:wrap"><button class="btn secondary" onclick="TP.wzNext(1)">← Zurück</button><button class="btn large" onclick="TP.wzNext(3)">Weiter zu Preisen & Details →</button></div>';
  }

  function wzComputedPool(w) {
    return Math.round(((Number(w.entryFee) || 0) * participantCount(w).total) * 100) / 100;
  }

  function step3Html(w) {
    var prizeSum = w.prizes.reduce(function (s, p) { return s + (Number(p.amount) || 0); }, 0);
    var pool = wzComputedPool(w);
    var pCount = participantCount(w).total;
    return stepsBar(3) +
      '<div id="wz-err"></div>' +
      '<div class="form-grid">' +
      '<div class="field"><label for="wz-date">Datum (optional)</label><input id="wz-date" type="date" value="' + esc(w.scheduledDate) + '"></div>' +
      '<div class="field"><label for="wz-venue">Ort / Halle (optional)</label><input id="wz-venue" type="text" value="' + esc(w.venue) + '" placeholder="z. B. Turnhalle, Tisch 1–4"></div>' +
      '<div class="field"><label for="wz-entry">Startgeld pro Teilnehmer (€)</label><input id="wz-entry" type="number" min="0" step="0.01" value="' + esc(w.entryFee) + '" placeholder="0" oninput="TP.wzEntryChanged()"><div class="hint">Das Gesamt-Preisgeld wird automatisch daraus berechnet.</div></div>' +
      '<div class="field"><label>Gesamt-Preisgeld (automatisch)</label><div class="help-box" id="wz-pool-auto" style="font-size:1.02rem"><b>' + TP.money(pool) + '</b> <span class="muted small">= ' + TP.money(Number(w.entryFee) || 0) + ' × ' + pCount + ' Teilnehmer</span></div><div class="hint">Kein Eingabefeld – ändert sich mit Startgeld & Teilnehmerzahl.</div></div>' +
      '</div>' +
      '<h3 style="margin-top:8px">Preisgeld-Verteilung</h3>' +
      '<p class="muted small">Trage nur die <b>Verteilung</b> ein: was die Platzierten erhalten. Die Summe darf vom automatisch berechneten Gesamt-Preisgeld abweichen (z. B. zusätzlich Sachpreise) – ein Hinweis wird angezeigt. Mit dem Button unten kannst du 50/30/20 des Gesamt-Preisgelds vorschlagen lassen.</p>' +
      '<div id="wz-prizes">' + prizeRowsHtml(w.prizes) + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px">' +
      '<button type="button" class="btn secondary small" onclick="TP.wzAddPrize()">+ Platz hinzufügen</button>' +
      '<button type="button" class="btn secondary small" onclick="TP.wzAutoPrizes()">✨ 50/30/20 aus Preisgeld vorschlagen</button></div>' +
      '<div id="wz-prize-hint">' + (pool || prizeSum ? '<p class="small muted">Preisgeld gesamt: <b>' + TP.money(pool) + '</b> · Summe der Platz-Preise: <b>' + TP.money(prizeSum) + '</b>' +
        (pool && prizeSum && Math.abs(pool - prizeSum) < 0.005 ? ' · <span style="color:var(--green);font-weight:700">✓ passt zusammen</span>' : ' · <span style="color:var(--amber-dark);font-weight:700">weicht ab</span>') + '</p>' : '') + '</div>' +
      '<div class="field"><label for="wz-desc">Beschreibung / Hinweise (optional)</label><textarea id="wz-desc" placeholder="Ablauf, Zeitplan, Regeln …">' + esc(w.description) + '</textarea></div>' +
      '<div class="field"><label class="check-item"><input type="checkbox" id="wz-public"' + (w.isPublic ? ' checked' : '') + '> <span>Öffentlichen Live-Link aktivieren<small>Jeder mit dem Link kann Spielstände & Tabellen live ansehen (nur lesen, kein Eintragen). Ideal für Zuschauer.</small></span></label></div>' +
      '<div style="display:flex;gap:8px;justify-content:space-between;margin-top:16px;flex-wrap:wrap"><button class="btn secondary" onclick="TP.wzNext(2)">← Zurück</button><button class="btn large" onclick="TP.wzNext(4)">Weiter zur Prüfung →</button></div>';
  }

  function previewText(w) {
    var c = participantCount(w);
    var n = c.total;
    if (!n) return 'Noch keine Teilnehmer gewählt.';
    if (w.format === 'group-knockout') {
      var gs = parseInt(w.groupSize, 10) || 4;
      var groups = Math.ceil(n / gs);
      return n + ' Spieler in ' + groups + ' Gruppen à max. ' + gs + ' · Jeder gegen Jeden in der Gruppe. Die besten ' + (w.advancePerGroup) + ' je Gruppe kommen ins K.o. (insgesamt ' + (groups * parseInt(w.advancePerGroup, 10)) + ' Qualifizierte, Freilose falls nötig).';
    }
    if (w.format === 'single-elimination') {
      var size = 2; while (size < n) size *= 2;
      return 'K.o.-Baum mit ' + size + (size !== n ? ' Plätzen (' + (size - n) + ' Freilos' + (size - n === 1 ? '' : 'e') + ' für Topgesetzte)' : ' Plätzen') + ' · ' + (size - 1) + ' Spiele bis zum Finale.';
    }
    if (w.format === 'double-elimination') {
      var s2 = 2; while (s2 < n) s2 *= 2;
      return 'Doppel-K.o. für ' + n + ' Spieler (Baumgröße ' + s2 + '): Gewinnerbaum, Verliererbaum und Grand Final (ggf. Reset).';
    }
    var matches = n * (n - 1) / 2;
    return 'Liga: Jeder gegen Jeden = ' + matches + ' Spiele in einer Tabelle' + (w.includePlayoffs ? ', danach Playoffs der besten ' + w.playoffSize + '.' : '. Der Tabellen-Erste ist Turniersieger.');
  }

  function step4Html(w) {
    var c = participantCount(w);
    var g = TP.GAMES[w.game];
    var fmt = TP.FORMATS[w.format];
    var pool = wzComputedPool(w);
    var prizeSum = w.prizes.reduce(function (s, p) { return s + (Number(p.amount) || 0); }, 0);
    return stepsBar(4) +
      '<div id="wz-err"></div>' +
      '<div class="card" style="box-shadow:none;margin-bottom:14px"><h3>' + esc(w.name || 'Turnier') + '</h3>' +
      '<div class="kv">' +
      '<div class="k"><span>Spiel</span><b>' + esc(g.label) + '</b></div>' +
      '<div class="k"><span>Modus</span><b>' + esc(fmt.label) + '</b></div>' +
      '<div class="k"><span>Teilnehmer</span><b>' + c.total + '</b></div>' +
      '<div class="k"><span>Setzreihenfolge</span><b>' + (w.seeding === 'random' ? 'Zufällig' : w.seeding === 'name' ? 'Alphabetisch' : 'Wie ausgewählt') + '</b></div>' +
      '<div class="k"><span>Matchziel</span><b>Zuerst ' + w.scoring.setsToWin + ' ' + (w.game === 'schnapsen' ? 'Bummerl (gewonnene Bummerl)' : (w.game === 'tischtennis' ? 'Sätze' : 'Spiele')) + '</b></div>' +
      '<div class="k"><span>pro ' + g.setNoun + '</span><b>bis ' + w.scoring.setTarget + ' ' + g.unit + '</b></div>' +
      '<div class="k"><span>Preisgeld</span><b>' + TP.money(pool) + '</b></div>' +
      '<div class="k"><span>Startgeld</span><b>' + TP.money(Number(w.entryFee) || 0) + '</b></div>' +
      '</div>' +
      '<p style="margin-top:12px">' + esc(previewText(w)) + '</p>' +
      (w.scheduledDate || w.venue ? '<p class="muted">' + (w.scheduledDate ? '📅 ' + esc(TP.fmtDate(w.scheduledDate)) + ' ' : '') + (w.venue ? '📍 ' + esc(w.venue) : '') + '</p>' : '') +
      (prizeSum ? '<p><b>Preise:</b> ' + w.prizes.filter(function (p) { return Number(p.amount) > 0; }).map(function (p) { return esc(p.label) + ': ' + TP.money(p.amount); }).join(' · ') + (pool && Math.abs(pool - prizeSum) >= 0.005 ? ' <span class="muted small">(Summe ' + TP.money(prizeSum) + ' ≠ Preisgeld ' + TP.money(pool) + ')</span>' : '') + '</p>' : '') +
      '<p class="small muted">Nach dem Erstellen kannst du das Turnier mit anderen Konten teilen (Button „Teilen“), sodass mehrere Personen parallel Ergebnisse eintragen können – alles in Echtzeit.</p>' +
      '</div>' +
      (w.isPublic ? '<div class="ok-box">🌐 Öffentlicher Live-Link wird aktiviert – den Link findest du danach im Turnier über den Button „🔗 Leselink“.</div>' : '') +
      '<div style="display:flex;gap:8px;justify-content:space-between;margin-top:16px;flex-wrap:wrap"><button class="btn secondary" onclick="TP.wzNext(3)">← Zurück</button><button class="btn large" id="wz-create-btn" onclick="TP.wzCreate()">🏆 Turnier erstellen</button></div>';
  }

  function renderStep() {
    var w = TP.state.wizard;
    var page = $('page'); if (!page) return;
    var html = '<div class="page-head"><div><h1>Neues Turnier</h1><div class="sub">In 4 Schritten zum spielbereiten Turnier – der Spielplan wird automatisch erstellt.</div></div></div><div class="card">';
    if (w.step === 1) html += step1Html(w);
    else if (w.step === 2) {
      // players loaded async in renderWizard; here use cached list on state
      html += step2Html(w, TP.state._wzPlayers || []);
    }
    else if (w.step === 3) html += step3Html(w);
    else html += step4Html(w);
    html += '</div>';
    page.innerHTML = html;
    if (w.step === 2) {
      var ps = $('wz-ps');
      if (ps) ps.oninput = function (e) {
        collect(); w.playerSearch = e.target.value;
        var pos = e.target.selectionStart;
        renderStep();
        var el = $('wz-ps'); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} }
      };
      var nn = $('wz-newnames');
      if (nn) nn.oninput = function () { collect(); };
    }
  }

  TP.renderWizard = function () {
    if (!TP.state.wizard) TP.state.wizard = defaultWizard();
    document.getElementById('app').innerHTML = TP.shellHtml('new');
    TP.setupSocket(); TP.subscribeRooms(); TP.paintInstall();
    api('/api/players').then(function (d) {
      TP.state._wzPlayers = d.players || [];
      renderStep();
    }).catch(function (err) {
      TP.state._wzPlayers = [];
      renderStep();
      TP.toast(err.message, 'error');
    });
  };

  TP.wzCollect = function () { collect(); };

  TP.wzGameChanged = function () {
    var prevGame = TP.state.wizard.game;
    collect(); // collect() already syncs w.game from the checked radio
    var chosen = document.querySelector('input[name=wz-game]:checked');
    if (chosen && chosen.value !== prevGame) {
      TP.state.wizard.game = chosen.value;
      applyGameDefaults();
    }
    renderStep();
  };
  TP.wzFormatChanged = function () { collect(); renderStep(); };

  TP.wzTogglePlayer = function (id, checked) {
    collect();
    var w = TP.state.wizard;
    w.participantIds = w.participantIds || [];
    if (checked) { if (!w.participantIds.some(function (x) { return String(x) === String(id); })) w.participantIds.push(id); }
    else w.participantIds = w.participantIds.filter(function (x) { return String(x) !== String(id); });
    renderStep();
  };

  TP.wzAddPrize = function () {
    collect();
    var w = TP.state.wizard;
    w.prizes.push({ label: 'Platz ' + (w.prizes.length + 1), amount: '' });
    renderStep();
  };
  TP.wzRemovePrize = function (i) {
    collect();
    TP.state.wizard.prizes.splice(i, 1);
    renderStep();
  };
  TP.wzAutoPrizes = function () {
    collect();
    var w = TP.state.wizard;
    var pool = wzComputedPool(w);
    if (!pool) { TP.toast('Bitte zuerst Startgeld eintragen – das Gesamt-Preisgeld wird daraus berechnet (Startgeld × Teilnehmer).', 'error'); return; }
    var third = w.prizes.length >= 3;
    var a = Math.round(pool * 0.5 * 100) / 100;
    var b = Math.round(pool * 0.3 * 100) / 100;
    var c = Math.round((pool - a - b) * 100) / 100;
    w.prizes = [{ label: '1. Platz', amount: a }, { label: '2. Platz', amount: b }];
    if (c > 0 || third) w.prizes.push({ label: '3. Platz', amount: c });
    renderStep();
  };
  TP.wzEntryChanged = function () {
    collect();
    var w = TP.state.wizard;
    var pool = wzComputedPool(w);
    var el = $('wz-pool-auto');
    if (el) el.innerHTML = '<b>' + TP.money(pool) + '</b> <span class="muted small">= ' + TP.money(Number(w.entryFee) || 0) + ' × ' + participantCount(w).total + ' Teilnehmer</span>';
    var prizeSum = w.prizes.reduce(function (s, p) { return s + (Number(p.amount) || 0); }, 0);
    var hint = $('wz-prize-hint');
    if (hint) hint.innerHTML = (pool || prizeSum) ? '<p class="small muted">Preisgeld gesamt (automatisch): <b>' + TP.money(pool) + '</b> · Summe der Platz-Preise: <b>' + TP.money(prizeSum) + '</b>' +
      (pool && prizeSum && Math.abs(pool - prizeSum) < 0.005 ? ' · <span style="color:var(--green);font-weight:700">✓ passt zusammen</span>' : ' · <span style="color:var(--amber-dark);font-weight:700">weicht ab</span>') + '</p>' : '';
  };
  TP.wzPoolChanged = TP.wzEntryChanged;

  function wzError(msg) {
    var el = $('wz-err');
    if (el) el.innerHTML = '<div class="error-box">' + esc(msg) + '</div>';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  TP.wzNext = function (step) {
    collect();
    var w = TP.state.wizard;
    if (step >= 2 && w.step === 1) {
      if (!String(w.name || '').trim()) { wzError('Bitte gib dem Turnier einen Namen.'); return; }
    }
    if (step >= 3 && w.step === 2) {
      var c = participantCount(w);
      if (w.format === 'group-knockout' && c.total < 4) { wzError('Für „Gruppen + K.o.“ werden mindestens 4 Teilnehmer benötigt.'); return; }
      if (w.format === 'double-elimination' && c.total < 4) { wzError('Doppel-K.o. braucht mindestens 4 Teilnehmer.'); return; }
      if (c.total < 2) { wzError('Bitte mindestens 2 Teilnehmer auswählen oder neue Namen eintragen.'); return; }
      // warn duplicate names between list and typed names
      var typed = c.names.map(function (s) { return s.toLowerCase(); });
      var dup = typed.filter(function (n, i) { return typed.indexOf(n) !== i; });
      if (dup.length) { wzError('„' + dup[0] + '“ ist doppelt eingetragen – bitte jeden Namen nur einmal schreiben.'); return; }
    }
    w.step = step;
    if (step === 2 && !TP.state._wzPlayers) {
      api('/api/players').then(function (d) { TP.state._wzPlayers = d.players || []; renderStep(); });
    } else renderStep();
  };

  TP.wzCreate = function () {
    collect();
    var w = TP.state.wizard;
    var btn = $('wz-create-btn'); if (btn) { btn.disabled = true; btn.textContent = 'Wird erstellt …'; }
    var body = {
      name: w.name.trim(), game: w.game, format: w.format,
      formatConfig: {
        groupSize: parseInt(w.groupSize, 10) || 4,
        advancePerGroup: parseInt(w.advancePerGroup, 10) || 2,
        includeThirdPlace: !!w.includeThirdPlace,
        includePlayoffs: !!w.includePlayoffs,
        playoffSize: parseInt(w.playoffSize, 10) || 4,
      },
      scoringConfig: w.scoring,
      participantIds: w.participantIds,
      newPlayerNames: String(w.newNames || '').split(/[\n,;]+/).map(function (s) { return s.trim(); }).filter(Boolean),
      seeding: w.seeding,
      scheduledDate: w.scheduledDate || null, venue: w.venue || null,
      entryFee: Number(w.entryFee) || 0,
      prizes: w.prizes.map(function (p) { return { label: String(p.label || '').trim(), amount: Number(p.amount) || 0 }; }),
      description: w.description || null, isPublic: !!w.isPublic,
    };
    api('/api/tournaments', { method: 'POST', body: body }).then(function (d) {
      TP.state.wizard = null;
      TP.state.detail = d.tournament;
      TP.toast('Turnier „' + d.tournament.name + '“ erstellt – der Spielplan ist bereit!');
      TP.navigate('#/tournament/' + d.tournament.id);
      TP.route();
    }).catch(function (err) {
      if (btn) { btn.disabled = false; btn.textContent = '🏆 Turnier erstellen'; }
      wzError(err.message);
    });
  };
})();
