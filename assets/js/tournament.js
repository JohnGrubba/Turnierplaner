/* Tournament detail, bracket, scoring, sharing */
(function () {
  'use strict';
  var TP = window.TP = window.TP || {};
  var esc = TP.esc, api = TP.api, $ = TP.$;
  var state = TP.state;

  TP.loadDetail = function (id, slug) {
    var req = slug ? api('/api/tournaments/public/' + encodeURIComponent(slug))
      : api('/api/tournaments/' + id);
    return req.then(function (d) {
      state.detail = d.tournament;
      if (!slug) { state.publicSlug = null; }
      TP.subscribeRooms();
      return d.tournament;
    });
  };

  TP.renderTournamentRoute = function (id) {
    document.getElementById('app').innerHTML = TP.shellHtml('home');
    TP.setupSocket(); TP.paintInstall();
    TP.setPage('<div class="boot"><div class="boot-ball"></div><p>Turnier wird geladen …</p></div>');
    TP.loadDetail(id, null).then(function () { TP.renderDetail(); }).catch(function (err) {
      if (err.status === 401) { TP.renderLogin(); return; }
      TP.setPage('<div class="error-box">' + esc(err.message) + '</div><button class="btn secondary" onclick="TP.navigate(\'#/\')">← Zu meinen Turnieren</button>');
      TP.toast(err.message, 'error');
    });
  };

  TP.renderPublic = function (slug) {
    document.getElementById('app').innerHTML = TP.shellHtml('');
    TP.setupSocket(); TP.paintInstall();
    TP.setPage('<div class="boot"><div class="boot-ball"></div><p>Live-Turnier wird geladen …</p></div>');
    TP.loadDetail(null, slug).then(function () { TP.renderDetail(); }).catch(function (err) {
      TP.setPage('<div class="card empty"><span class="big">🔗</span><h3>Link nicht verfügbar</h3><p>' + esc(err.message) + '</p><a class="btn" href="#/">Zur App</a></div>');
    });
  };

  function statusLabel(s) {
    return { active: 'Läuft', knockout: 'K.-o.-Phase', finished: 'Beendet 🏁', archived: 'Archiviert', draft: 'Entwurf' }[s] || s;
  }
  function mStatusBadge(m) {
    if (m.status === 'live') return '<span class="badge live">● LIVE</span>';
    if (m.status === 'done') return '<span class="badge status-active">Beendet</span>';
    if (m.status === 'bye') return '<span class="badge">Freilos</span>';
    if (m.status === 'void') return '<span class="badge">—</span>';
    if (m.status === 'ready') return '<span class="badge shared">Bereit</span>';
    return '<span class="badge">Wartet</span>';
  }

  function playerNameOr(m, side) {
    var n = side === 1 ? m.player1Name : m.player2Name;
    return n || '<span class="muted" style="font-weight:500;font-style:italic">Noch offen</span>';
  }

  TP.matchCard = function (m, t, extraClass) {
    var can = t.canManage;
    var w1 = m.winner && String(m.winner) === String(m.player1);
    var w2 = m.winner && String(m.winner) === String(m.player2);
    var setsLine = (m.sets && m.sets.length)
      ? '<div class="sets-line">' + m.sets.map(function (s) { return s.s1 + ':' + s.s2; }).join(' · ') + (m.isWalkover ? '' : '') + '</div>' : '';
    var score = '';
    if ((m.status === 'done' || m.status === 'live') && m.score1 !== null && m.score1 !== undefined) {
      score = '<span class="sc big-score">' + m.score1 + ':' + m.score2 + '</span>';
    }
    var actions = '';
    if (can && m.player1 && m.player2 && m.status !== 'bye' && m.status !== 'void') {
      var resLabel = m.status === 'done'
        ? '<span class="lbl-full">✏️ Ergebnis ändern</span><span class="lbl-short">✏️ Ändern</span>'
        : m.status === 'live'
          ? '<span class="lbl-full">▶️ Weiter spielen / Ergebnis</span><span class="lbl-short">▶️ Weiter</span>'
          : '<span class="lbl-full">🏁 Ergebnis eintragen</span><span class="lbl-short">🏁 Ergebnis</span>';
      actions = '<div class="match-actions">' +
        '<button class="btn small match-main-btn" onclick="TP.openScore(' + m.id + ')">' + resLabel + '</button>' +
        '<button class="btn secondary small" onclick="TP.openMatchMeta(' + m.id + ')"><span class="lbl-full">⏰ Zeit / Tisch</span><span class="lbl-short">⏰ Zeit</span></button>' +
        (m.status === 'done' || m.status === 'live' ? '<button class="btn ghost small" onclick="TP.resetMatch(' + m.id + ')"><span class="lbl-full">↩ Ergebnis zurücksetzen</span><span class="lbl-short">↩ Zurücksetzen</span></button>' : '') +
        (m.stage === 'extra' ? '<button class="btn danger small" onclick="TP.deleteExtraMatch(' + m.id + ')">Löschen</button>' : '') +
        '</div>';
    } else if (can && (!m.player1 || !m.player2) && m.status !== 'void') {
      actions = '<div class="small muted" style="margin-top:6px">⏳ Wartet darauf, dass beide Spieler feststehen (z. B. nach dem vorigen Spiel).</div>';
    }
    return '<article class="match-card ' + esc(m.status) + (extraClass ? ' ' + esc(extraClass) : '') + '" data-mid="' + m.id + '">' +
      '<div class="match-top"><span>' + esc(m.stageLabel || m.stage) + (m.matchNumber ? ' · Spiel ' + m.matchNumber : '') + '</span>' +
      (m.court ? '<span>📍 ' + esc(m.court) + '</span>' : '') +
      (m.scheduledAt ? '<span>🕐 ' + esc(m.scheduledAt) + '</span>' : '') +
      '<span class="spacer"></span>' + (m.isWalkover && m.status === 'done' ? '<span class="badge">W.O.</span>' : '') + mStatusBadge(m) + '</div>' +
      '<div class="match-players">' +
      '<div class="mrow"><span class="check">' + (w1 ? '✓' : '') + '</span><span class="nm' + (w1 ? ' win' : (m.winner ? ' loser' : '')) + '">' + playerNameOr(m, 1) + '</span>' + (m.status === 'done' || m.status === 'live' ? '<span class="sc">' + m.score1 + '</span>' : '') + '</div>' +
      '<div class="mrow"><span class="check">' + (w2 ? '✓' : '') + '</span><span class="nm' + (w2 ? ' win' : (m.winner ? ' loser' : '')) + '">' + playerNameOr(m, 2) + '</span>' + (m.status === 'done' || m.status === 'live' ? '<span class="sc">' + m.score2 + '</span>' : '') + '</div>' +
      '</div>' + setsLine +
      (m.notes ? '<div class="small muted" style="margin-top:4px">' + esc(m.notes) + '</div>' : '') +
      actions + '</article>';
  };

  function standingsHtml(t, collapsible) {
    var groups = t.standings || {};
    var keys = Object.keys(groups);
    if (!keys.length) return '';
    var g = TP.GAMES[t.game] || {};
    var unitHeader = t.game === 'drehfussball' ? 'Tore' : 'Punkte';
    var fc = t.formatConfig || {};
    var hasKnockout = (t.matches || []).some(function (m) { return m.stage !== 'group' && m.stage !== 'league' && m.stage !== 'extra'; });
    var groupMatches = (t.matches || []).filter(function (m) { return m.stage === 'group' || m.stage === 'league'; });
    var groupComplete = groupMatches.length > 0 && groupMatches.every(function (m) { return m.status === 'done' || m.status === 'bye' || m.status === 'void'; });
    var html = '<h2 class="section-title">' + (t.format === 'round-robin' ? '📊 Ligatabelle' : '📊 Gruppentabellen') + '</h2>';
    keys.forEach(function (gk) {
      var rows = groups[gk] || [];
      if (!rows.length) return;
      html += '<h3 style="margin:12px 0 8px">' + (gk === 'Liga' ? 'Liga' : 'Gruppe ' + esc(gk)) + '</h3>' +
        '<div class="table-wrap"><table class="standings-table"><thead><tr><th>#</th><th>Spieler</th><th class="num">Sp</th><th class="num">Pkt</th><th class="num">S–N</th>' +
        '<th class="num">' + (t.game === 'schnapsen' ? 'Spielpunkte' : (t.game === 'tischtennis' ? 'Sätze' : g.setNounPlural)) + '</th>' + (t.game === 'schnapsen' ? '' : '<th class="num">' + unitHeader + '</th>') + '<th>Form</th></tr></thead><tbody>' +
        rows.map(function (r) {
          var qual = t.format === 'group-knockout' && r.rank <= (parseInt(fc.advancePerGroup, 10) || 2) && (hasKnockout || groupComplete);
          return '<tr' + (qual ? ' class="qual"' : '') + '><td><b>' + r.rank + '</b></td>' +
            '<td><b>' + esc(r.name) + '</b>' + (qual ? ' <span class="badge status-active">' + (hasKnockout ? 'im K.o.' : 'weiter') + '</span>' : '') + '</td>' +
            '<td class="num">' + r.played + '</td><td class="num"><b>' + r.points + '</b></td><td class="num">' + r.won + '–' + r.lost + '</td>' +
            '<td class="num">' + r.setsWon + ':' + r.setsLost + '</td>' + (t.game === 'schnapsen' ? '' : '<td class="num">' + r.pointsFor + ':' + r.pointsAgainst + '</td>') +
            '<td>' + (r.form || []).slice(-5).map(function (f) { return '<span class="form-dot ' + f + '">' + f + '</span>'; }).join('') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    });
    html += '<p class="small muted" style="margin-top:6px">' + (t.game === 'schnapsen'
      ? 'Sortierung: <b>Siege → Punktedifferenz (Spielpunkte) → Direktvergleich</b> (Spalte „Spielpunkte“ = gewonnene:verlorene Spielpunkte über alle Bummerl).'
      : 'Sortierung: Punkte → Siege → ' + (t.game === 'tischtennis' ? 'Satzdifferenz' : 'Spieldifferenz') + ' → Punktedifferenz → Direktvergleich. Sieg = ' + t.scoringConfig.pointsWin + ' Pkt., Niederlage = ' + t.scoringConfig.pointsLoss + ' Pkt.') + '</p>';
    if (collapsible) {
      var leaders = keys.map(function (gk) {
        var top = (groups[gk] || [])[0];
        return (gk === 'Liga' ? 'Liga' : 'Gruppe ' + gk) + (top ? ': <b>' + esc(top.name) + '</b>' : '');
      }).join(' · ');
      var title = t.format === 'round-robin' ? '📊 Ligatabelle' : '📊 Gruppenphase';
      var inner = html.replace('<h2 class="section-title">' + (t.format === 'round-robin' ? '📊 Ligatabelle' : '📊 Gruppentabellen') + '</h2>', '');
      return '<details class="group-details"><summary>' + title + ' <span class="summary-meta">' + leaders + '</span></summary><div>' + inner + '</div></details>';
    }
    return html;
  }

  function podiumHtml(t) {
    if (!t.podium || !t.podium.length || !t.champion) return '';
    var first = t.podium.find(function (p) { return p.place === 1; });
    var second = t.podium.find(function (p) { return p.place === 2; });
    var third = t.podium.find(function (p) { return p.place === 3; });
    function pod(p, cls, medal) {
      if (!p || !p.player) return '<div class="pod ' + cls + '"><span class="muted">—</span></div>';
      return '<div class="pod ' + cls + '"><div class="medal">' + medal + '</div><div class="pname">' + esc(p.player.name) + '</div>' +
        '<div class="small muted">' + esc(p.label) + '</div>' +
        (p.prize !== null && p.prize !== undefined && Number(p.prize) > 0 ? '<div class="prize">💰 ' + TP.money(p.prize) + '</div>' : '') +
        '<div class="bar"></div></div>';
    }
    return '<h2 class="section-title">🏆 Podium</h2><div class="podium">' +
      pod(second, 'second', '🥈') + pod(first, 'first', '🏆') + pod(third, 'third', '🥉') + '</div>';
  }

  function prizesHtml(t) {
    var prizes = t.prizes || [];
    var sum = prizes.reduce(function (s, p) { return s + (Number(p.amount) || 0); }, 0);
    var html = '<div class="card"><h3>💰 Preisgeld &amp; Preise</h3>';
    if (Number(t.prizePool) > 0 || prizes.length || Number(t.entryFee) > 0) {
      html += '<div class="kv" style="margin-bottom:10px">' +
        '<div class="k"><span>Gesamt-Preisgeld (automatisch)</span><b>' + TP.money(t.prizePool) + '</b></div>' +
        '<div class="k"><span>Startgeld / Person</span><b>' + TP.money(t.entryFee) + '</b></div>' +
        '<div class="k"><span>Summe Platz-Preise</span><b>' + TP.money(sum) + '</b></div></div>';
      if (prizes.length) {
        html += prizes.map(function (p, i) {
          var pod = (t.podium || []).find(function (x) { return x.place === i + 1; });
          return '<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid #eef3f1"><span><b>' + esc(p.label || ('Platz ' + (i + 1))) + '</b>' +
            (pod && pod.player ? ' <span class="muted small">– ' + esc(pod.player.name) + '</span>' : '') + '</span>' + (Number(p.amount) > 0 ? '<b class="money">' + TP.money(p.amount) + '</b>' : '<span class="muted small">—</span>') + '</div>';
        }).join('');
      }
      if (Number(t.prizePool) > 0 && sum && Math.abs(Number(t.prizePool) - sum) > 0.005) {
        html += '<p class="small muted" style="margin-top:8px">Hinweis: Die Platz-Preise ergeben nicht genau das Gesamt-Preisgeld.</p>';
      }
    } else {
      html += '<p class="muted">Kein Preisgeld eingetragen. Über „Bearbeiten“ kannst du Preisgeld, Startgeld und Preise pro Platz ergänzen.</p>';
    }
    return html + '</div>';
  }

  function bracketColumns(matches) {
    var byRound = {};
    matches.forEach(function (m) {
      var key = String(m.roundNumber || 99) + '|' + (m.stageLabel || m.stage);
      if (!byRound[key]) byRound[key] = { label: m.stageLabel || m.stage, round: m.roundNumber || 99, matches: [] };
      byRound[key].matches.push(m);
    });
    return Object.keys(byRound).map(function (k) { return byRound[k]; }).sort(function (a, b) { return a.round - b.round; });
  }

  function bracketSectionHtml(title, matches, t, mode) {
    if (!matches.length) return '';
    var cols = bracketColumns(matches);
    return '<h3 class="section-title">' + esc(title) + '</h3><div class="bracket-scroll"><div class="bracket-inner" data-mode="' + esc(mode || 'tree') + '">' + cols.map(function (col) {
      return '<div class="bracket-round"><h4>' + esc(col.label) + '</h4><div class="stack">' +
        col.matches.map(function (m) { return TP.matchCard(m, t, 'b-match'); }).join('') + '</div></div>';
    }).join('') + '<svg class="bracket-links" aria-hidden="true"></svg></div></div>';
  }

  // Draws curved connector branches between feeder matches and their target match.
  // Modes: 'tree' = classic single-elim pairing (2 feeders -> 1 target);
  // 'loser' = double-elim loser bracket (pool<->drop alternating pattern).
  TP.drawBracketLinks = function () {
    document.querySelectorAll('.bracket-inner').forEach(function (inner) {
      var svg = inner.querySelector('svg.bracket-links');
      if (!svg) return;
      var rounds = inner.querySelectorAll('.bracket-round');
      if (rounds.length < 2 || !inner.offsetWidth) { if (svg) svg.innerHTML = ''; return; }
      var base = inner.getBoundingClientRect();
      svg.setAttribute('width', inner.scrollWidth);
      svg.setAttribute('height', inner.scrollHeight);
      svg.style.width = inner.scrollWidth + 'px';
      svg.style.height = inner.scrollHeight + 'px';
      function center(el, right) {
        var r = el.getBoundingClientRect();
        return { x: (right ? r.right : r.left) - base.left, y: r.top + r.height / 2 - base.top };
      }
      function link(fromEl, toEl) {
        var a = center(fromEl, true); var b = center(toEl, false);
        var dx = Math.max(24, (b.x - a.x) / 2);
        var done = fromEl.classList.contains('done');
        var pendingStroke = document.documentElement.dataset.theme === 'dark' ? '#3d5a54' : '#c3d9d3';
        return '<path d="M ' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) +
          ' C ' + (a.x + dx).toFixed(1) + ' ' + a.y.toFixed(1) + ', ' + (b.x - dx).toFixed(1) + ' ' + b.y.toFixed(1) + ', ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1) +
          '" fill="none" stroke="' + (done ? '#5da99a' : pendingStroke) + '" stroke-width="' + (done ? 2.5 : 2) + '"/>';
      }
      var mode = inner.getAttribute('data-mode') || 'tree';
      var paths = '';
      var roundCards = [];
      rounds.forEach(function (r) { roundCards.push(Array.prototype.slice.call(r.querySelectorAll('.match-card'))); });
      if (mode === 'loser') {
        // rounds alternate: pool, drop, pool, drop ... pool[i] -> drop[i]; drop pairs -> next pool
        for (var ri = 0; ri < roundCards.length - 1; ri++) {
          var from = roundCards[ri]; var to = roundCards[ri + 1];
          var isPoolRound = (ri % 2 === 0);
          if (isPoolRound) {
            to.forEach(function (target, ti) { if (from[ti]) paths += link(from[ti], target); });
          } else {
            to.forEach(function (target, ti) {
              if (from[ti * 2]) paths += link(from[ti * 2], target);
              if (from[ti * 2 + 1]) paths += link(from[ti * 2 + 1], target);
            });
          }
        }
      } else {
        for (var rj = 1; rj < roundCards.length; rj++) {
          var prev = roundCards[rj - 1];
          roundCards[rj].forEach(function (target, ti) {
            if (prev[ti * 2]) paths += link(prev[ti * 2], target);
            if (prev[ti * 2 + 1]) paths += link(prev[ti * 2 + 1], target);
          });
        }
      }
      svg.innerHTML = paths;
    });
  };
  if (!TP._bracketWired) {
    TP._bracketWired = true;
    var bracketResizeTimer = null;
    window.addEventListener('resize', function () {
      if (bracketResizeTimer) clearTimeout(bracketResizeTimer);
      bracketResizeTimer = setTimeout(function () { TP.drawBracketLinks(); }, 150);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { TP.drawBracketLinks(); });
  }

  function bracketHtml(t) {
    var ms = t.matches || [];
    var html = '';
    if (t.format === 'double-elimination') {
      html += bracketSectionHtml('🌲 Gewinnerbaum', ms.filter(function (m) { return m.bracket === 'winner'; }), t, 'tree');
      html += bracketSectionHtml('🌿 Verliererbaum', ms.filter(function (m) { return m.bracket === 'loser'; }), t, 'loser');
      var gf = ms.filter(function (m) { return m.bracket === 'grand-final'; });
      if (gf.length) {
        html += '<h3 class="section-title">👑 Grand Final</h3><div class="match-list" style="max-width:460px">' +
          gf.map(function (m) { return TP.matchCard(m, t); }).join('') + '</div>' +
          '<p class="small muted">Gewinnt die Person aus dem Verliererbaum das erste Grand Final, folgt hier ein entscheidendes Reset-Spiel.</p>';
      }
      return html;
    }
    var ko = ms.filter(function (m) { return m.bracket === 'knockout' || m.bracket === 'playoff'; });
    var third = ms.filter(function (m) { return m.stage === 'third-place'; });
    html += bracketSectionHtml(t.format === 'round-robin' ? '🎯 Playoffs' : '🎯 K.o.-Baum', ko, t);
    if (third.length) {
      html += '<h3 class="section-title">🥉 Spiel um Platz 3</h3><div class="match-list" style="max-width:460px">' +
        third.map(function (m) { return TP.matchCard(m, t); }).join('') + '</div>';
    }
    if (!ko.length) {
      if (t.canManage && (t.format === 'group-knockout' || (t.format === 'round-robin' && t.formatConfig && t.formatConfig.includePlayoffs))) {
        html += '<div class="bracket-empty"><p style="margin-bottom:10px">Die K.-o.-Phase ist noch nicht erstellt.</p>' +
          '<button class="btn" onclick="TP.generateKnockout()">' + (t.format === 'round-robin' ? '🎯 Playoffs aus aktueller Tabelle erstellen' : '🎯 K.o.-Baum aus aktueller Tabelle erstellen') + '</button>' +
          '<p class="small" style="margin-top:8px">Erstellt wird anhand der aktuellen Tabellenplätze. Am fairsten: wenn alle Gruppenspiele beendet sind.</p></div>';
      } else {
        html += '<div class="bracket-empty">Die K.-o.-Phase wurde noch nicht erstellt.</div>';
      }
    }
    return html;
  }

  function matchesTabHtml(t) {
    var ms = (t.matches || []).slice();
    var f = state.matchFilter;
    if (f.q) {
      var q = f.q.toLowerCase();
      ms = ms.filter(function (m) { return ((m.player1Name || '') + ' ' + (m.player2Name || '') + ' ' + (m.court || '')).toLowerCase().indexOf(q) >= 0; });
    }
    if (f.stage !== 'all') ms = ms.filter(function (m) { return String(m.stageLabel || m.stage) === f.stage; });
    if (f.status !== 'all') ms = ms.filter(function (m) { return m.status === f.status; });
    var stages = [];
    (t.matches || []).forEach(function (m) { var s = m.stageLabel || m.stage; if (stages.indexOf(s) < 0) stages.push(s); });
    var groups = {}; var order = [];
    ms.forEach(function (m) {
      var key = (m.bracket === 'group' ? ('Gruppe ' + (m.groupName || '')) : (m.stageLabel || m.stage));
      if (!groups[key]) { groups[key] = []; order.push(key); }
      groups[key].push(m);
    });
    var body = order.length ? order.map(function (k) {
      return '<h3 class="section-title">' + esc(k) + '</h3><div class="match-list">' + groups[k].map(function (m) { return TP.matchCard(m, t); }).join('') + '</div>';
    }).join('') : '<div class="card empty">Keine Spiele für diese Filter-Auswahl.</div>';
    return '<div class="toolbar">' +
      '<div class="searchbox"><input type="search" id="mf-q" placeholder="Spieler oder Tisch suchen …" value="' + esc(f.q) + '"></div>' +
      '<select id="mf-stage" style="width:auto;min-width:170px"><option value="all">Alle Phasen</option>' +
      stages.map(function (s) { return '<option' + (f.stage === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>' +
      '<select id="mf-status" style="width:auto;min-width:150px">' +
      [['all', 'Alle Status'], ['ready', 'Bereit'], ['live', 'Live'], ['done', 'Beendet'], ['bye', 'Freilos']].map(function (o) {
        return '<option value="' + o[0] + '"' + (f.status === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></div>' + body;
  }

  function overviewHtml(t) {
    var g = TP.GAMES[t.game] || {};
    var html = '';
    if (t.champion) {
      html += '<div class="card champion-banner" style="margin-bottom:16px;text-align:center">' +
        '<div style="font-size:1.8rem">🏆</div><h2 style="margin-bottom:2px">' + esc(t.champion.name) + '</h2>' +
        '<p class="muted" style="margin:0">Turniersieger · ' + esc(g.label) + '</p>' +
        (t.podium && t.podium[0] && t.podium[0].prize > 0 ? '<p class="money" style="margin-top:6px">💰 ' + TP.money(t.podium[0].prize) + '</p>' : '') + '</div>';
    }
    html += podiumHtml(t);

    var koMatches = (t.matches || []).filter(function (m) {
      return m.bracket === 'knockout' || m.bracket === 'playoff' || m.bracket === 'winner' || m.bracket === 'loser' || m.bracket === 'grand-final' || m.stage === 'third-place';
    });
    var koActive = koMatches.length > 0 || t.status === 'knockout' || t.status === 'finished';

    var next = (t.matches || []).filter(function (m) { return m.status === 'live' || (m.status === 'ready' && m.player1 && m.player2); }).slice(0, 6);
    var nextHtml = next.length ? '<h2 class="section-title">▶️ Nächste / laufende Spiele</h2><div class="match-list">' +
      next.map(function (m) { return TP.matchCard(m, t); }).join('') + '</div>' : '';
    var recent = (t.matches || []).filter(function (m) { return m.status === 'done'; }).slice(-5).reverse();
    var recentHtml = recent.length ? '<h2 class="section-title">🧾 Zuletzt beendet</h2><div class="match-list">' +
      recent.map(function (m) { return TP.matchCard(m, t); }).join('') + '</div>' : '';
    var bracket = bracketHtml(t);
    var bracketHasCards = bracket.indexOf('match-card') >= 0;
    var helpHtml = '<details class="group-details"><summary>ℹ️ Wertung &amp; Regeln <span class="summary-meta">' + esc(g.label) + '</span></summary><div><p style="margin:10px 0 0">' + g.help.replace(/<[^>]+>/g, '') +
      ' Matchziel: zuerst <b>' + t.scoringConfig.setsToWin + '</b> ' + (t.game === 'schnapsen' ? 'Bummerl' : (t.game === 'tischtennis' ? 'Sätze' : 'Spiele')) + ' gewinnen. In Tabellen: Sieg = ' + t.scoringConfig.pointsWin + ' Pkt.</p></div></details>';

    if (koActive) {
      // K.o. is the main event now: next matches + bracket first, group phase collapsible below
      html += nextHtml;
      if (bracketHasCards) html += bracket;
      html += '<div style="margin-top:16px">' + prizesHtml(t) + '</div>';
      html += recentHtml;
      html += standingsHtml(t, true);
    } else {
      // group/league phase active: table first, then matches
      html += standingsHtml(t, false);
      html += nextHtml;
      html += recentHtml;
      if (bracketHasCards) html += bracket;
      html += '<div style="margin-top:16px">' + prizesHtml(t) + '</div>';
    }
    html += helpHtml;
    html += '<div class="card" style="margin-top:14px"><h3>👥 Teilnehmer (' + (t.participants || []).length + ')</h3><div class="chip-row">' +
      (t.participants || []).map(function (pp) { return '<span class="player-chip" style="cursor:default">' + esc(pp.name) + '</span>'; }).join('') + '</div></div>';
    if (t.description) html += '<div class="card" style="margin-top:14px"><h3>ℹ️ Beschreibung</h3><p style="white-space:pre-wrap;margin:0">' + esc(t.description) + '</p></div>';
    return html;
  }

  function dataTabHtml(t) {
    var collabs = t.collaborators || [];
    var html = '<div class="grid cols-2" style="align-items:start">';
    // participants
    html += '<div class="card"><h3>👥 Teilnehmer (' + (t.participants || []).length + ')</h3>' +
      '<p class="small muted">Teilnehmer ändern ist möglich, solange noch kein Ergebnis eingetragen wurde – der Spielplan wird dann neu erstellt.</p>' +
      '<div class="chip-row" style="margin-bottom:12px">' + (t.participants || []).map(function (p) {
        return '<span class="player-chip">' + esc(p.name) +
          (t.canManage ? '<button onclick="TP.removeParticipant(' + p.id + ')" title="Entfernen">×</button>' : '') + '</span>';
      }).join('') + '</div>';
    if (t.canManage) {
      html += '<div id="part-err"></div>' +
        '<div class="field"><label for="addp-sel">Vorhandenen Spieler hinzufügen</label><div style="display:flex;gap:8px"><select id="addp-sel"><option value="">– Spieler wählen –</option></select><button class="btn secondary" onclick="TP.addParticipantSel()">Hinzufügen</button></div></div>' +
        '<div class="field"><label for="addp-name">Neuer Spieler / Team</label><div style="display:flex;gap:8px"><input id="addp-name" type="text" placeholder="Name eingeben …"><button class="btn secondary" onclick="TP.addParticipantName()">Hinzufügen</button></div></div>';
    }
    html += '</div>';
    // share & public
    html += '<div class="card"><h3>🔗 Teilen &amp; Live-Link</h3>';
    if (t.canShare) {
      html += '<p class="small muted">Freigegebene Benutzer sehen dieses Turnier in ihrer Übersicht und können <b>Ergebnisse eintragen</b> – genau wie du.</p>';
    } else if (t.canManage) {
      html += '<p class="small muted">Du kannst hier Ergebnisse eintragen. Freigeben kann nur der Besitzer (oder Administrator).</p>';
    } else {
      html += '<p class="small muted">Nur Ansicht.</p>';
    }
    html += '<div style="margin-bottom:10px"><b>Besitzer:</b> ' + esc(t.owner ? t.owner.name : '—') + '</div>';
    if (collabs.length) {
      html += collabs.map(function (c) {
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #eef3f1"><span><b>' + esc(c.name) + '</b> <span class="muted small">' + esc(c.email) + '</span></span>' +
          (t.canShare ? '<button class="btn danger small" onclick="TP.unshareUser(' + c.id + ')">Entfernen</button>' : '<span class="badge shared">kann eintragen</span>') + '</div>';
      }).join('');
    } else {
      html += '<p class="muted small">Noch mit niemandem geteilt.</p>';
    }
    if (t.canShare) html += '<button class="btn" style="margin-top:12px" onclick="TP.openShareModal()">👥 Turnier freigeben</button>';
    html += '<hr class="sep"><b>Öffentlicher Live-Link</b>' +
      '<p class="small muted">Für Zuschauer: Wer den Link hat, sieht Spielstände &amp; Tabellen live – aber kann nichts ändern.</p>';
    if (t.isPublic && t.publicSlug) {
      var link = location.origin + '/public/' + t.publicSlug;
      html += '<div class="share-link"><input type="text" id="pub-link" readonly value="' + esc(link) + '"><button class="btn secondary" onclick="TP.copyPublicLink()">Kopieren</button></div>' +
        '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><a class="btn ghost small" href="/public/' + esc(t.publicSlug) + '" target="_blank" rel="noopener">Live-Ansicht öffnen ↗</a>' +
        (t.canShare ? '<button class="btn danger small" onclick="TP.togglePublic(false)">Link deaktivieren</button>' : '') + '</div>';
    } else {
      html += t.canShare ? '<button class="btn secondary" onclick="TP.togglePublic(true)">🌐 Öffentlichen Live-Link aktivieren</button>' : '<p class="small muted">Nicht aktiviert.</p>';
    }
    html += '</div>';
    // prizes + settings
    html += prizesHtml(t);
    html += '</div>';
    if (t.canManage) {
      html += '<div class="card" style="margin-top:14px;border-color:#f3c6c0"><h3 style="color:var(--danger)">⚠️ Gefahrenzone</h3>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<button class="btn secondary" onclick="TP.shuffleTournament()">🎲 Neu auslosen (Spielplan neu)</button>' +
        (t.isOwner || (state.user && state.user.role === 'admin') ? '<button class="btn danger-solid" onclick="TP.deleteTournament()">🗑 Turnier löschen</button>' : '') +
        '</div><p class="small muted" style="margin-top:8px">„Neu auslosen“ erstellt den Spielplan neu (nur möglich, solange kein Ergebnis eingetragen ist).</p></div>';
    }
    return html;
  }

  TP.renderDetail = function () {
    var t = state.detail;
    if (!t) return;
    var g = TP.GAMES[t.game] || {};
    var isPub = !!state.publicSlug;
    var backLink = isPub ? '' : '<a href="#/" class="small" style="font-weight:700">← Alle Turniere</a>';
    var roleText = isPub ? '<span class="badge live">● LIVE · nur Ansicht</span>'
      : t.myRole === 'owner' ? '<span class="badge">Mein Turnier</span>'
      : t.myRole === 'collaborator' ? '<span class="badge shared">Mit mir geteilt – ich kann eintragen</span>'
      : t.myRole === 'admin' ? '<span class="badge shared">Administrator</span>' : '';

    var actions = '';
    if (t.canManage) {
      actions = '<div class="tournament-actions">' +
        '<button class="btn small" onclick="TP.openEditModal()">✏️ Bearbeiten</button>' +
        (t.canShare ? '<button class="btn secondary small a-sec" onclick="TP.openShareModal()">👥 Teilen</button><button class="btn secondary small a-sec" onclick="TP.openPublicLinkModal()">🔗 Leselink</button>' : '') +
        '<button class="btn secondary small a-sec" onclick="TP.openExtraMatch()">+ Zusatzspiel</button>' +
        (t.status !== 'finished' && t.status !== 'archived'
          ? '<button class="btn secondary small a-sec" onclick="TP.finishTournament()">🏁 Als beendet markieren</button>'
          : '<button class="btn secondary small a-sec" onclick="TP.reopenTournament()">↩ Weiterführen</button>') +
        '<button class="btn ghost small a-sec" onclick="TP.duplicateTournament()">⧉ Kopieren</button>' +
        '<button class="btn secondary small actions-more" onclick="TP.toggleActionsMenu(event)" aria-haspopup="true">⋯ Mehr</button>' +
        '</div>';
    } else if (!isPub) {
      actions = '<p class="small muted" style="margin-top:8px">Du hast Zugriff auf dieses Turnier (nur Ansicht über diese Rolle).</p>';
    }

    var koBtn = '';
    if (t.canManage && t.format === 'group-knockout' && !(t.matches || []).some(function (m) { return m.stage !== 'group'; })) {
      koBtn = '<button class="btn small" onclick="TP.generateKnockout()">🎯 K.o. erstellen</button>';
    }
    if (t.canManage && t.format === 'round-robin' && t.formatConfig && t.formatConfig.includePlayoffs &&
        !(t.matches || []).some(function (m) { return ['final', 'semifinal', 'quarterfinal', 'third-place'].indexOf(m.stage) >= 0; })) {
      koBtn = '<button class="btn small" onclick="TP.generateKnockout()">🎯 Playoffs erstellen</button>';
    }

    var tabs = [
      ['overview', 'Übersicht'],
      ['matches', 'Spiele (' + (t.matches || []).length + ')'],
      ['bracket', 'K.o.-Baum'],
      ['data', 'Teilnehmer, Preise & Teilen'],
    ];
    var tabHtml = '';
    if (state.detailTab === 'matches') tabHtml = matchesTabHtml(t);
    else if (state.detailTab === 'bracket') tabHtml = bracketHtml(t);
    else if (state.detailTab === 'data') tabHtml = dataTabHtml(t);
    else tabHtml = overviewHtml(t);

    TP.setPage(
      backLink +
      '<div class="page-head" style="margin-top:8px"><div style="flex:1;min-width:240px">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">' +
      '<span class="badge game-' + esc(t.game) + '">' + esc(g.icon || '') + ' ' + esc(t.gameLabel) + '</span>' +
      '<span class="badge status-' + esc(t.status) + '">' + esc(statusLabel(t.status)) + '</span>' + roleText +
      (Number(t.prizePool) > 0 ? '<span class="badge prize-badge">💰 ' + TP.money(t.prizePool) + '</span>' : '') +
      '</div>' +
      '<h1>' + esc(t.name) + '</h1>' +
      '<div class="sub">' + esc(TP.FORMATS[t.format] ? TP.FORMATS[t.format].label : t.format) + ' · ' +
      (t.participants || []).length + ' Teilnehmer' +
      (t.scheduledDate ? ' · 📅 ' + esc(TP.fmtDate(t.scheduledDate)) : '') +
      (t.venue ? ' · 📍 ' + esc(t.venue) : '') + '</div>' +
      actions +
      (koBtn ? '<div style="margin-top:6px">' + koBtn + '</div>' : '') +
      '</div></div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px"><div class="progress" style="flex:1"><div style="width:' + t.progress.percent + '%"></div></div>' +
      '<span class="small muted" style="white-space:nowrap">' + t.progress.done + '/' + t.progress.total + ' Spiele · ' + t.progress.percent + '%</span></div>' +
      (isPub ? '' : '<div class="tabs">' + tabs.map(function (tb) {
        return '<button class="' + (state.detailTab === tb[0] ? 'active' : '') + '" onclick="TP.setDetailTab(\'' + tb[0] + '\')">' + esc(tb[1]) + '</button>';
      }).join('') + '</div>') +
      '<div id="detail-body">' + tabHtml + '</div>'
    );

    requestAnimationFrame(function () { TP.drawBracketLinks(); });
    // bind match filters
    var mfq = $('mf-q'), mfs = $('mf-stage'), mfst = $('mf-status');
    if (mfq) mfq.oninput = function (e) { state.matchFilter.q = e.target.value; TP.renderDetail(); var el = $('mf-q'); if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (_) {} } };
    if (mfs) mfs.onchange = function (e) { state.matchFilter.stage = e.target.value; TP.renderDetail(); };
    if (mfst) mfst.onchange = function (e) { state.matchFilter.status = e.target.value; TP.renderDetail(); };

    // populate add-participant select (data tab)
    var sel = $('addp-sel');
    if (sel && t.canManage) {
      api('/api/players').then(function (d) {
        var have = (t.participants || []).map(function (p) { return String(p.id); });
        var opts = (d.players || []).filter(function (p) { return have.indexOf(String(p.id)) < 0; });
        sel.innerHTML = '<option value="">– Spieler wählen –</option>' + opts.map(function (p) {
          return '<option value="' + p.id + '">' + esc(p.name) + (p.club ? ' (' + esc(p.club) + ')' : '') + '</option>';
        }).join('');
      }).catch(function () {});
    }
    TP.subscribeRooms();
  };

  TP.setDetailTab = function (tab) {
    state.detailTab = tab;
    try { history.replaceState(null, '', '#/tournament/' + state.detail.id + '?tab=' + tab); } catch (e) {}
    TP.renderDetail();
  };

  TP.toggleActionsMenu = function (ev) {
    if (ev) ev.stopPropagation();
    var c = document.querySelector('.tournament-actions');
    if (c) c.classList.toggle('open');
  };
  document.addEventListener('click', function () {
    var c = document.querySelector('.tournament-actions.open');
    if (c) c.classList.remove('open');
  });

  function applyDetail(d) {
    if (!d.tournament) return;
    state.detail = d.tournament;
    TP._scrollTopNext = false; // after a save/action: keep scroll position
    TP.renderDetail();
  }
  TP.applyDetail = applyDetail;

  // ---------- actions ----------
  TP.generateKnockout = async function () {
    var t = state.detail;
    var ok = await TP.confirmAsync(t.format === 'round-robin' ? 'Playoffs erstellen?' : 'K.o.-Baum erstellen?',
      'Die Teilnehmer werden aus der aktuellen Tabelle übernommen (Top ' + (t.format === 'round-robin' ? (t.formatConfig.playoffSize || 4) : (t.formatConfig.advancePerGroup || 2) + ' je Gruppe') + '). Wenn noch nicht alle Spiele der Gruppenphase beendet sind, zählt der aktuelle Stand.', 'Ja, erstellen');
    if (!ok) return;
    api('/api/tournaments/' + t.id + '/generate-knockout', { method: 'POST', body: {} })
      .then(function (d) { TP.toast('K.-o.-Phase wurde erstellt. Viel Glück!'); applyDetail(d); })
      .catch(function (e) { TP.toast(e.message, 'error'); });
  };

  TP.finishTournament = async function () {
    var ok = await TP.confirmAsync('Turnier beenden?', 'Das Turnier wird als „Beendet“ markiert. Du kannst es jederzeit wieder weiterführen.', 'Beenden');
    if (!ok) return;
    api('/api/tournaments/' + state.detail.id, { method: 'PATCH', body: { status: 'finished' } })
      .then(function (d) { TP.toast('Turnier beendet. 🏁'); applyDetail(d); }).catch(function (e) { TP.toast(e.message, 'error'); });
  };
  TP.reopenTournament = async function () {
    api('/api/tournaments/' + state.detail.id, { method: 'PATCH', body: { status: 'active' } })
      .then(function (d) { TP.toast('Turnier wird weitergeführt.'); applyDetail(d); }).catch(function (e) { TP.toast(e.message, 'error'); });
  };

  TP.duplicateTournament = async function () {
    var ok = await TP.confirmAsync('Turnier kopieren?', 'Es wird eine neue Kopie mit denselben Teilnehmern und Regeln erstellt (ohne Ergebnisse) – ideal für die nächste Runde nächste Woche.', 'Kopie erstellen');
    if (!ok) return;
    api('/api/tournaments/' + state.detail.id + '/duplicate', { method: 'POST', body: {} }).then(function (d) {
      TP.toast('Kopie erstellt.');
      TP.navigate('#/tournament/' + d.tournament.id); TP.route();
    }).catch(function (e) { TP.toast(e.message, 'error'); });
  };

  TP.deleteTournament = async function () {
    var ok = await TP.confirmAsync('Turnier endgültig löschen?', '„' + state.detail.name + '“ samt aller Ergebnisse wird gelöscht. Das kann nicht rückgängig gemacht werden.', 'Endgültig löschen');
    if (!ok) return;
    api('/api/tournaments/' + state.detail.id, { method: 'DELETE' }).then(function () {
      TP.toast('Turnier gelöscht.');
      TP.navigate('#/'); TP.route();
    }).catch(function (e) { TP.toast(e.message, 'error'); });
  };

  TP.shuffleTournament = async function () {
    var ok = await TP.confirmAsync('Spielplan neu auslosen?', 'Die Teilnehmer werden neu gemischt und der Spielplan wird neu erstellt. Nur möglich, solange noch kein Ergebnis eingetragen wurde.', 'Neu auslosen');
    if (!ok) return;
    api('/api/tournaments/' + state.detail.id + '/shuffle', { method: 'POST', body: {} })
      .then(function (d) { TP.toast('Neuer Spielplan wurde erstellt.'); applyDetail(d); }).catch(function (e) { TP.toast(e.message, 'error'); });
  };

  TP.addParticipantSel = function () {
    var v = $('addp-sel') ? $('addp-sel').value : '';
    if (!v) { TP.toast('Bitte zuerst einen Spieler auswählen.', 'error'); return; }
    TP._participantMutation({ playerId: Number(v) });
  };
  TP.addParticipantName = function () {
    var v = $('addp-name') ? $('addp-name').value.trim() : '';
    if (!v) { TP.toast('Bitte einen Namen eingeben.', 'error'); return; }
    TP._participantMutation({ name: v });
  };
  TP._participantMutation = function (body) {
    api('/api/tournaments/' + state.detail.id + '/participants', { method: 'POST', body: body })
      .then(function (d) { TP.toast('Teilnehmer hinzugefügt – Spielplan wurde neu erstellt.'); applyDetail(d); })
      .catch(function (e) { var el = $('part-err'); if (el) el.innerHTML = '<div class="error-box">' + esc(e.message) + '</div>'; else TP.toast(e.message, 'error'); });
  };
  TP.removeParticipant = async function (playerId) {
    var ok = await TP.confirmAsync('Teilnehmer entfernen?', 'Der Spieler wird entfernt und der Spielplan neu erstellt (nur möglich, solange kein Ergebnis eingetragen wurde).', 'Entfernen');
    if (!ok) return;
    api('/api/tournaments/' + state.detail.id + '/participants/' + playerId, { method: 'DELETE' })
      .then(function (d) { TP.toast('Teilnehmer entfernt.'); applyDetail(d); }).catch(function (e) { TP.toast(e.message, 'error'); });
  };

  TP.copyTextFrom = function (id) {
    var el = $(id); if (!el) return;
    function done() { TP.toast('Link kopiert – einfach weiterleiten!'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(el.value).then(done).catch(function () { el.select(); document.execCommand('copy'); done(); });
    } else { el.select(); document.execCommand('copy'); done(); }
  };
  TP.copyPublicLink = function () { TP.copyTextFrom('pub-link'); };
  TP.togglePublic = function (val, reopenModal) {
    api('/api/tournaments/' + state.detail.id, { method: 'PATCH', body: { isPublic: val } })
      .then(function (d) {
        TP.toast(val ? 'Leselink ist aktiv – jeder mit dem Link kann live mitlesen (ohne Anmeldung).' : 'Leselink deaktiviert.');
        applyDetail(d);
        if (reopenModal) TP.openPublicLinkModal();
      })
      .catch(function (e) { TP.toast(e.message, 'error'); });
  };
  TP.openPublicLinkModal = function () {
    var t = state.detail; if (!t) return;
    var body;
    if (t.isPublic && t.publicSlug) {
      var link = location.origin + '/public/' + t.publicSlug;
      body = '<div class="ok-box">🌐 Der Leselink ist <b>aktiv</b>. Jeder mit diesem Link sieht Spielstände &amp; Tabellen <b>live</b> – <b>ohne Anmeldung/Konto</b> und nur lesend (keine Ergebnisse eintragen).</div>' +
        '<div class="share-link"><input type="text" id="pub-link-modal" readonly value="' + esc(link) + '"><button class="btn secondary" onclick="TP.copyTextFrom(\'pub-link-modal\')">Kopieren</button></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;justify-content:flex-end">' +
        '<a class="btn secondary" href="/public/' + esc(t.publicSlug) + '" target="_blank" rel="noopener">Live-Ansicht öffnen ↗</a>' +
        '<button class="btn danger" onclick="TP.togglePublic(false,true)">Link deaktivieren</button></div>';
    } else {
      body = '<p class="muted">Aktiviere einen öffentlichen Leselink für dieses Turnier: Jeder mit dem Link kann Spielstände &amp; Tabellen <b>live verfolgen – ohne Anmeldung und nur lesend</b> (kein Konto nötig, keine Eingaben möglich). Ideal für Zuschauer, z. B. per WhatsApp oder Aushang (Link/QR-Code ausdrucken).</p>' +
        '<div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn large" onclick="TP.togglePublic(true,true)">🔗 Leselink aktivieren</button></div>';
    }
    TP.openModal('<div class="modal-head"><h3>🔗 Leselink teilen (ohne Anmeldung)</h3><button class="icon-btn" onclick="TP.closeModal()">×</button></div>' + body);
  };

  // ---------- sharing ----------
  TP.openShareModal = function () {
    var t = state.detail;
    TP.openModal('<div class="modal-head"><h3>👥 Turnier freigeben</h3><button class="icon-btn" onclick="TP.closeModal()">×</button></div>' +
      '<div id="share-err"></div>' +
      '<p class="small muted">„' + esc(t.name) + '“ wird für die gewählte Person freigegeben. Sie findet das Turnier dann in ihrer Übersicht und kann <b>Ergebnisse eintragen, ändern und zurücksetzen</b>.</p>' +
      '<div class="field"><label for="share-user">Benutzer auswählen</label><select id="share-user"><option value="">– Benutzer wählen –</option></select></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" onclick="TP.shareWithSelected()">Freigeben</button></div>' +
      '<hr class="sep">' +
      '<div class="field"><label for="share-email">Oder per E-Mail freigeben</label><div style="display:flex;gap:8px"><input id="share-email" type="email" placeholder="kollegin@beispiel.de"><button class="btn secondary" onclick="TP.shareWithEmail()">Freigeben</button></div>' +
      '<div class="hint">Der Benutzer muss schon ein Konto haben – neue Konten legt nur der Administrator unter „Benutzer“ an.</div></div>' +
      (t.canShare ? '<hr class="sep"><h4>🔗 Oder per Link teilen (ohne Anmeldung, nur lesen)</h4>' +
        (t.isPublic && t.publicSlug
          ? '<p class="small muted">Jeder mit diesem Link sieht das Turnier live – ohne Konto, aber nur lesend:</p><div class="share-link"><input type="text" id="pub-link-share" readonly value="' + esc(location.origin + '/public/' + t.publicSlug) + '"><button class="btn secondary" onclick="TP.copyTextFrom(\'pub-link-share\')">Kopieren</button></div>'
          : '<p class="small muted">Für Zuschauer ohne Konto: einen öffentlichen Leselink aktivieren und einfach weiterleiten.</p><button class="btn secondary" onclick="TP.closeModal();TP.openPublicLinkModal()">🔗 Leselink aktivieren / verwalten</button>')
        : '') +
      '');
    if (!t.canShare) {
      var su = $('share-user'); if (su) su.innerHTML = '<option value="">(nur Besitzer kann freigeben)</option>';
      return;
    }
    api('/api/users/shareable').then(function (d) {
      var ownerId = String(t.ownerId || (t.owner && t.owner.id));
      var collabIds = (t.collaborators || []).map(function (c) { return String(c.id); });
      var opts = (d.users || []).filter(function (u) { return String(u.id) !== ownerId && collabIds.indexOf(String(u.id)) < 0; });
      var el = $('share-user');
      if (el) el.innerHTML = '<option value="">– Benutzer wählen –</option>' + opts.map(function (u) {
        return '<option value="' + u.id + '">' + esc(u.name) + ' · ' + esc(u.email) + '</option>';
      }).join('');
    }).catch(function (e) { var el = $('share-err'); if (el) el.innerHTML = '<div class="error-box">' + esc(e.message) + '</div>'; });
  };
  TP.shareWithSelected = function () {
    var v = $('share-user') ? $('share-user').value : '';
    if (!v) { TP.toast('Bitte einen Benutzer auswählen.', 'error'); return; }
    TP._share({ userId: Number(v) });
  };
  TP.shareWithEmail = function () {
    var v = $('share-email') ? $('share-email').value.trim() : '';
    if (!v) { TP.toast('Bitte eine E-Mail eingeben.', 'error'); return; }
    TP._share({ email: v });
  };
  TP._share = function (body) {
    api('/api/tournaments/' + state.detail.id + '/share', { method: 'POST', body: body }).then(function (d) {
      TP.closeModal();
      var who = d.sharedWith ? d.sharedWith.name : 'Benutzer';
      TP.toast(who + ' kann jetzt an diesem Turnier mitarbeiten. 🎉');
      applyDetail(d);
    }).catch(function (e) { var el = $('share-err'); if (el) el.innerHTML = '<div class="error-box">' + esc(e.message) + '</div>'; else TP.toast(e.message, 'error'); });
  };
  TP.unshareUser = async function (userId) {
    var ok = await TP.confirmAsync('Freigabe entfernen?', 'Die Person sieht das Turnier danach nicht mehr (außer über einen öffentlichen Link).', 'Entfernen');
    if (!ok) return;
    api('/api/tournaments/' + state.detail.id + '/share/' + userId, { method: 'DELETE' })
      .then(function (d) { TP.toast('Freigabe entfernt.'); applyDetail(d); }).catch(function (e) { TP.toast(e.message, 'error'); });
  };

  // ---------- extra match & meta ----------
  TP.openExtraMatch = function () {
    var t = state.detail;
    var opts = (t.participants || []).map(function (p) { return '<option value="' + p.id + '">' + esc(p.name) + '</option>'; }).join('');
    TP.openModal('<div class="modal-head"><h3>+ Zusatzspiel</h3><button class="icon-btn" onclick="TP.closeModal()">×</button></div><div id="xm-err"></div><form id="xm-form">' +
      '<div class="form-grid"><div class="field"><label for="xm-p1">Spieler 1</label><select id="xm-p1">' + opts + '</select></div>' +
      '<div class="field"><label for="xm-p2">Spieler 2</label><select id="xm-p2">' + opts + '</select></div></div>' +
      '<div class="form-grid"><div class="field"><label for="xm-label">Bezeichnung</label><input id="xm-label" type="text" value="Zusatzspiel" maxlength="80"></div>' +
      '<div class="field"><label for="xm-court">Tisch / Platz</label><input id="xm-court" type="text" placeholder="z. B. Tisch 3"></div></div>' +
      '<div class="field"><label for="xm-at">Geplant (optional)</label><input id="xm-at" type="datetime-local"></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn secondary" onclick="TP.closeModal()">Abbrechen</button><button class="btn">Spiel hinzufügen</button></div></form>');
    $('xm-form').onsubmit = function (e) {
      e.preventDefault();
      api('/api/tournaments/' + t.id + '/matches', { method: 'POST', body: { player1: Number($('xm-p1').value), player2: Number($('xm-p2').value), stageLabel: $('xm-label').value.trim(), court: $('xm-court').value.trim(), scheduledAt: $('xm-at').value || null } })
        .then(function (d) { TP.closeModal(); TP.toast('Zusatzspiel hinzugefügt.'); applyDetail(d); })
        .catch(function (err) { $('xm-err').innerHTML = '<div class="error-box">' + esc(err.message) + '</div>'; });
    };
  };

  TP.openMatchMeta = function (matchId) {
    var m = (state.detail.matches || []).find(function (x) { return String(x.id) === String(matchId); });
    if (!m) return;
    TP.openModal('<div class="modal-head"><h3>⏰ Zeit, Tisch &amp; Notiz</h3><button class="icon-btn" onclick="TP.closeModal()">×</button></div>' +
      '<p class="muted small">' + esc(m.player1Name || '') + ' gegen ' + esc(m.player2Name || '') + ' · ' + esc(m.stageLabel || '') + '</p><div id="mm-err"></div><form id="mm-form">' +
      '<div class="form-grid"><div class="field"><label for="mm-court">Tisch / Platz</label><input id="mm-court" type="text" value="' + esc(m.court || '') + '" placeholder="z. B. Tisch 2"></div>' +
      '<div class="field"><label for="mm-at">Geplant</label><input id="mm-at" type="datetime-local" value="' + esc(m.scheduledAt ? String(m.scheduledAt).slice(0, 16) : '') + '"></div></div>' +
      '<div class="field"><label for="mm-notes">Notiz</label><textarea id="mm-notes">' + esc(m.notes || '') + '</textarea></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn secondary" onclick="TP.closeModal()">Abbrechen</button><button class="btn">Speichern</button></div></form>');
    $('mm-form').onsubmit = function (e) {
      e.preventDefault();
      api('/api/matches/' + m.id, { method: 'PATCH', body: { court: $('mm-court').value.trim(), scheduledAt: $('mm-at').value || null, notes: $('mm-notes').value } })
        .then(function (d) { TP.closeModal(); TP.toast('Gespeichert.'); applyDetail(d); })
        .catch(function (err) { $('mm-err').innerHTML = '<div class="error-box">' + esc(err.message) + '</div>'; });
    };
  };

  TP.deleteExtraMatch = async function (matchId) {
    var ok = await TP.confirmAsync('Zusatzspiel löschen?', 'Dieses manuell hinzugefügte Spiel wird entfernt.', 'Löschen');
    if (!ok) return;
    api('/api/matches/' + matchId, { method: 'DELETE' })
      .then(function (d) { TP.toast('Spiel gelöscht.'); applyDetail(d); }).catch(function (e) { TP.toast(e.message, 'error'); });
  };

  TP.resetMatch = async function (matchId) {
    var ok = await TP.confirmAsync('Ergebnis zurücksetzen?', 'Alle Sätze dieses Spiels werden gelöscht. Spieler in Folge-Runden werden zurückgesetzt (sofern dort noch nichts gespielt wurde).', 'Zurücksetzen');
    if (!ok) return;
    api('/api/matches/' + matchId + '/clear-result', { method: 'POST', body: {} })
      .then(function (d) { TP.toast('Ergebnis zurückgesetzt.'); applyDetail(d); }).catch(function (e) { TP.toast(e.message, 'error'); });
  };

  // ---------- score modal ----------
  function clientComplete(t, a, b) {
    a = Number(a); b = Number(b);
    if (isNaN(a) || isNaN(b)) return false;
    var hi = Math.max(a, b), lo = Math.min(a, b);
    if (hi === lo) return false;
    var cfg = t.scoringConfig || {};
    var target = cfg.setTarget || 11;
    if (t.game === 'schnapsen') return hi >= 7 && lo < 7;
    if (cfg.winByTwo) {
      if (hi < target) return false;
      if (hi === target) return lo <= target - 2;
      return hi - lo === 2;
    }
    return hi === target && lo < target;
  }
  function clientWins(t, sets) {
    var w1 = 0, w2 = 0;
    sets.forEach(function (s) {
      if (s.s1 === '' || s.s1 === null || s.s2 === '' || s.s2 === null) return;
      if (!clientComplete(t, s.s1, s.s2)) return;
      if (Number(s.s1) > Number(s.s2)) w1++; else w2++;
    });
    return [w1, w2];
  }

  function scoreModalHtml() {
    var s = TP._score;
    var t = state.detail;
    var m = s.match;
    var g = TP.GAMES[t.game] || {};
    var wins = clientWins(t, s.sets);
    var need = t.scoringConfig.setsToWin;
    var decided = wins[0] >= need || wins[1] >= need;
    var rows = s.sets.map(function (set, i) {
      return '<div class="set-row"><span class="lbl">' + (t.game === 'tischtennis' ? 'Satz' : (t.game === 'schnapsen' ? 'Bummerl' : 'Spiel')) + ' ' + (i + 1) + '</span>' +
        '<span style="display:flex;gap:4px;align-items:center"><button type="button" class="icon-btn" onclick="TP.scoreStep(' + i + ',1,-1)" aria-label="Minus">−</button>' +
        '<input style="min-width:0" type="number" min="0" inputmode="numeric" value="' + esc(set.s1) + '" oninput="TP.scoreInput(' + i + ',1,this.value)" placeholder="0" aria-label="' + esc(m.player1Name || 'Spieler 1') + '">' +
        '<button type="button" class="icon-btn" onclick="TP.scoreStep(' + i + ',1,1)" aria-label="Plus">+</button></span>' +
        '<span class="muted center">:</span>' +
        '<span style="display:flex;gap:4px;align-items:center"><button type="button" class="icon-btn" onclick="TP.scoreStep(' + i + ',2,-1)" aria-label="Minus">−</button>' +
        '<input style="min-width:0" type="number" min="0" inputmode="numeric" value="' + esc(set.s2) + '" oninput="TP.scoreInput(' + i + ',2,this.value)" placeholder="0" aria-label="' + esc(m.player2Name || 'Spieler 2') + '">' +
        '<button type="button" class="icon-btn" onclick="TP.scoreStep(' + i + ',2,1)" aria-label="Plus">+</button></span></div>';
    }).join('');
    // note: only - for left handled via steppers below simpler: rows already have steppers on outer sides
    return '<div class="modal-head"><h3>🏁 Ergebnis</h3><button class="icon-btn" onclick="TP.closeModal()">×</button></div>' +
      '<div id="score-err">' + (s.error ? '<div class="error-box">' + esc(s.error) + '</div>' : '') + '</div>' +
      '<div class="score-head"><div><div class="pn">' + esc(m.player1Name || 'Spieler 1') + '</div><div class="big-score" style="font-size:1.6rem;font-weight:900">' + wins[0] + '</div><div class="small muted">' + g.setNounPlural + '</div></div>' +
      '<div class="vs">gegen</div>' +
      '<div><div class="pn">' + esc(m.player2Name || 'Spieler 2') + '</div><div class="big-score" style="font-size:1.6rem;font-weight:900">' + wins[1] + '</div><div class="small muted">' + g.setNounPlural + '</div></div></div>' +
      '<p class="small muted score-help">' + esc(m.stageLabel || '') + ' · Ziel: zuerst <b>' + need + '</b> ' + (t.game === 'schnapsen' ? 'Bummerl' : (t.game === 'tischtennis' ? 'Sätze' : 'Spiele')) + ' gewinnen. ' +
      (t.game === 'schnapsen' ? 'Pro Bummerl den Spielpunkte-Endstand eintragen (z. B. 7:2, 5:7) – nicht die einzelnen Partien. Ein Bummerl endet bei 7 Spielpunkten.' : t.game === 'tischtennis' ? 'Satz bis 11, Verlängerung um 2.' : 'Spiel bis ' + t.scoringConfig.setTarget + ' Tore.') +
      ' Beispiel: ' + esc(g.example) + '</p>' +
      '<h4 style="margin-top:12px">' + (t.game === 'tischtennis' ? 'Sätze' : (t.game === 'schnapsen' ? 'Bummerl' : 'Spiele')) + ' eintragen</h4>' +
      '<div class="small muted score-col-labels" style="display:grid;grid-template-columns:86px 1fr 28px 1fr;gap:8px;margin-bottom:6px"><span></span><span class="center">' + esc(m.player1Name || 'Spieler 1') + '</span><span></span><span class="center">' + esc(m.player2Name || 'Spieler 2') + '</span></div>' +
      '<div id="score-rows">' + rows + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 4px">' +
      '<button type="button" class="btn secondary small" onclick="TP.scoreAddSet()">+ ' + (t.game === 'tischtennis' ? 'Satz' : (t.game === 'schnapsen' ? 'Bummerl' : 'Spiel')) + ' hinzufügen</button>' +
      '<button type="button" class="btn ghost small" onclick="TP.scoreRemoveLast()">Letzte Zeile löschen</button></div>' +
      (decided ? '<div class="ok-box">✓ Match entschieden: <b>' + esc(wins[0] > wins[1] ? (m.player1Name || '') : (m.player2Name || '')) + '</b> gewinnt ' + wins[0] + ':' + wins[1] + '.</div>' : '') +
      '<div class="modal-actions">' +
      '<button class="btn secondary" onclick="TP.closeModal()">Abbrechen</button>' +
      '<button class="btn" id="score-save-btn" onclick="TP.scoreSave(false)" title="Ergebnis speichern und an alle übertragen">💾 Speichern</button></div>' +
      '<details class="more-options"><summary>Weitere Optionen</summary><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">' +
      '<button class="btn secondary small" onclick="TP.scoreWalkover(1)">W.O. für ' + esc(m.player1Name || 'Spieler 1') + '</button>' +
      '<button class="btn secondary small" onclick="TP.scoreWalkover(2)">W.O. für ' + esc(m.player2Name || 'Spieler 2') + '</button>' +
      ((m.status === 'done' || m.status === 'live') ? '<button class="btn danger small" onclick="TP.scoreResetInModal()">↩ Ergebnis zurücksetzen</button>' : '') +
      '</div></details>';
  }
  function renderScoreModal() {
    var html = scoreModalHtml();
    var root = $('modal-root');
    if (!root || !root.innerHTML) { TP.openModal(html); return; }
    root.innerHTML = '<div class="modal-back" id="modal-back"><div class="modal" role="dialog" aria-modal="true">' + html + '</div></div>';
    var back = $('modal-back');
    back.addEventListener('click', function (e) { if (e.target === back) TP.closeModal(); });
  }

  TP.openScore = function (matchId) {
    var m = (state.detail.matches || []).find(function (x) { return String(x.id) === String(matchId); });
    if (!m) return;
    var sets = (m.sets && m.sets.length) ? m.sets.map(function (s) { return { s1: String(s.s1), s2: String(s.s2) }; }) : [{ s1: '', s2: '' }];
    TP._score = { match: m, sets: sets, error: '' };
    renderScoreModal();
  };
  TP.scoreInput = function (i, side, val) {
    var s = TP._score; if (!s) return;
    if (side === 1) s.sets[i].s1 = val; else s.sets[i].s2 = val;
    // lightweight: refresh score head/wins without full modal rerender (keep focus)
    var wins = clientWins(state.detail, s.sets);
    var nums = document.querySelectorAll('.score-head .big-score');
    if (nums[0]) nums[0].textContent = wins[0];
    if (nums[1]) nums[1].textContent = wins[1];
  };
  TP.scoreStep = function (i, side, delta) {
    var s = TP._score; if (!s) return;
    var cur = side === 1 ? s.sets[i].s1 : s.sets[i].s2;
    var n = (parseInt(cur, 10) || 0) + delta;
    if (n < 0) n = 0;
    if (side === 1) s.sets[i].s1 = String(n); else s.sets[i].s2 = String(n);
    renderScoreModal();
    var inputs = document.querySelectorAll('#score-rows input');
    // rows have 2 inputs each; focus the stepped one
    var idx = i * 2 + (side - 1);
    if (inputs[idx]) { inputs[idx].focus(); }
  };
  TP.scoreAddSet = function () {
    var s = TP._score; if (!s) return;
    s.sets.push({ s1: '', s2: '' });
    renderScoreModal();
    var inputs = document.querySelectorAll('#score-rows input');
    if (inputs.length) inputs[inputs.length - 2].focus();
  };
  TP.scoreRemoveLast = function () {
    var s = TP._score; if (!s || s.sets.length <= 1) { if (s) { s.sets = [{ s1: '', s2: '' }]; renderScoreModal(); } return; }
    s.sets.pop(); renderScoreModal();
  };
  TP.scoreSave = function (live) {
    var s = TP._score; if (!s) return;
    var clean = s.sets.filter(function (x) { return !(x.s1 === '' && x.s2 === ''); })
      .map(function (x) { return { s1: x.s1 === '' ? null : Number(x.s1), s2: x.s2 === '' ? null : Number(x.s2) }; });
    if (!clean.length) { s.error = 'Bitte mindestens einen Satz / ein Spiel eintragen.'; renderScoreModal(); return; }
    api('/api/matches/' + s.match.id + '/result', { method: 'POST', body: { sets: clean, live: !!live } })
      .then(function (d) {
        TP.closeModal();
        TP.toast(live ? 'Live-Zwischenstand gespeichert – alle sehen ihn sofort.' : 'Ergebnis gespeichert. ✓');
        applyDetail(d);
      }).catch(function (e) { s.error = e.message; renderScoreModal(); });
  };
  TP.scoreWalkover = async function (side) {
    var s = TP._score; if (!s) return;
    var winnerId = side === 1 ? s.match.player1 : s.match.player2;
    var winnerName = side === 1 ? s.match.player1Name : s.match.player2Name;
    var ok = await TP.confirmAsync('Per W.O. siegen lassen?', winnerName + ' wird als Sieger eingetragen (0:0 Sätze, ohne Spiel).', 'Ja, W.O.');
    if (!ok) return;
    api('/api/matches/' + s.match.id + '/walkover', { method: 'POST', body: { winnerId: winnerId } })
      .then(function (d) { TP.closeModal(); TP.toast('W.O. eingetragen.'); applyDetail(d); })
      .catch(function (e) { s.error = e.message; renderScoreModal(); });
  };
  TP.scoreResetInModal = async function () {
    var s = TP._score; if (!s) return;
    var ok = await TP.confirmAsync('Ergebnis zurücksetzen?', 'Alle Sätze dieses Spiels werden gelöscht.', 'Zurücksetzen');
    if (!ok) { renderScoreModal(); return; }
    api('/api/matches/' + s.match.id + '/clear-result', { method: 'POST', body: {} })
      .then(function (d) { TP.closeModal(); TP.toast('Ergebnis zurückgesetzt.'); applyDetail(d); })
      .catch(function (e) { s.error = e.message; renderScoreModal(); });
  };

  // ---------- edit modal ----------
  TP.openEditModal = function () {
    var t = state.detail;
    var played = (t.matches || []).some(function (m) { return m.status === 'done' || m.status === 'live'; });
    var g = TP.GAMES[t.game] || {};
    var prizeRows = (t.prizes && t.prizes.length ? t.prizes : [{ label: '1. Platz', amount: '' }, { label: '2. Platz', amount: '' }, { label: '3. Platz', amount: '' }]).map(function (p) {
      return '<div class="prize-row ed-prize-row"><span class="place">★</span><input type="text" class="pz-label" value="' + esc(p.label) + '"><input type="number" class="pz-amount" min="0" step="0.01" value="' + esc(p.amount) + '"><button type="button" class="icon-btn" onclick="this.parentNode.remove()">×</button></div>';
    }).join('');
    TP.openModal('<div class="modal-head"><h3>✏️ Turnier bearbeiten</h3><button class="icon-btn" onclick="TP.closeModal()">×</button></div><div id="ed-err"></div><form id="ed-form">' +
      '<div class="field"><label for="ed-name">Name</label><input id="ed-name" type="text" value="' + esc(t.name) + '" required></div>' +
      '<div class="form-grid"><div class="field"><label for="ed-date">Datum</label><input id="ed-date" type="date" value="' + esc(t.scheduledDate || '') + '"></div>' +
      '<div class="field"><label for="ed-venue">Ort</label><input id="ed-venue" type="text" value="' + esc(t.venue || '') + '"></div>' +
      '<div class="field"><label for="ed-entry">Startgeld pro Teilnehmer (€)</label><input id="ed-entry" type="number" min="0" step="0.01" value="' + esc(t.entryFee || '') + '" oninput="TP.edEntryChanged()"></div>' +
      '<div class="field"><label>Gesamt-Preisgeld (automatisch)</label><div class="help-box" id="ed-pool-auto" style="font-size:1.02rem"><b>' + TP.money(t.prizePool) + '</b> <span class="muted small">= Startgeld × ' + (t.participants || []).length + ' Teilnehmer</span></div></div></div>' +
      '<h4>Preise pro Platz</h4><div id="ed-prizes">' + prizeRows + '</div>' +
      '<button type="button" class="btn secondary small" onclick="TP.edAddPrize()">+ Platz hinzufügen</button>' +
      '<div class="field" style="margin-top:12px"><label for="ed-desc">Beschreibung</label><textarea id="ed-desc">' + esc(t.description || '') + '</textarea></div>' +
      '<h4>Wertungsregeln (' + esc(g.label) + ')</h4>' +
      (played ? '<p class="small muted">Nach dem ersten Ergebnis sind die Regeln gesperrt (fairnesshalber).</p>' : '') +
      '<div class="form-grid">' +
      '<div class="field"><label for="ed-target">Ziel pro ' + g.setNoun + '</label><input id="ed-target" type="number" min="1" value="' + t.scoringConfig.setTarget + '"' + (played || t.game === 'schnapsen' ? ' disabled' : '') + '></div>' +
      '<div class="field"><label for="ed-towin">' + (t.game === 'schnapsen' ? 'Bummerl-Ziel: gewonnene Bummerl (1–3)' : 'Matchziel (Satzgewinne)') + '</label><input id="ed-towin" type="number" min="1" max="' + (t.game === 'schnapsen' ? 3 : 7) + '" value="' + t.scoringConfig.setsToWin + '"' + (played ? ' disabled' : '') + '></div>' +
      '<div class="field"><label for="ed-pw">Punkte bei Sieg (Gruppe)</label><input id="ed-pw" type="number" min="0" step="1" value="' + t.scoringConfig.pointsWin + '"' + (played ? ' disabled' : '') + '></div>' +
      '<div class="field"><label for="ed-pl">Punkte bei Niederlage</label><input id="ed-pl" type="number" min="0" step="1" value="' + t.scoringConfig.pointsLoss + '"' + (played ? ' disabled' : '') + '></div></div>' +
      '<div class="field"><label for="ed-status">Status</label><select id="ed-status">' +
      [['active', 'Läuft'], ['knockout', 'K.-o.-Phase'], ['finished', 'Beendet'], ['archived', 'Archiviert']].map(function (o) {
        return '<option value="' + o[0] + '"' + (t.status === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label class="check-item"><input type="checkbox" id="ed-public"' + (t.isPublic ? ' checked' : '') + '> <span>Öffentlichen Live-Link aktivieren<small>Zuschauer können ohne Konto live mitlesen (nur Ansicht).</small></span></label></div>' +
      '<div class="modal-actions"><button type="button" class="btn secondary" onclick="TP.closeModal()">Abbrechen</button><button class="btn">💾 Speichern</button></div></form>');
    $('ed-form').onsubmit = function (e) {
      e.preventDefault();
      var prizes = Array.prototype.map.call(document.querySelectorAll('.ed-prize-row'), function (row) {
        return { label: row.querySelector('.pz-label').value.trim(), amount: Number(row.querySelector('.pz-amount').value) || 0 };
      });
      var body = {
        name: $('ed-name').value.trim(), scheduledDate: $('ed-date').value || null, venue: $('ed-venue').value.trim() || null,
        entryFee: Number($('ed-entry').value) || 0,
        prizes: prizes, description: $('ed-desc').value || null, status: $('ed-status').value, isPublic: $('ed-public').checked,
      };
      if (!played) {
        body.scoringConfig = {
          setTarget: Number($('ed-target').value) || t.scoringConfig.setTarget,
          setsToWin: Number($('ed-towin').value) || t.scoringConfig.setsToWin,
          pointsWin: Number($('ed-pw').value), pointsLoss: Number($('ed-pl').value),
          winByTwo: t.scoringConfig.winByTwo,
        };
      }
      api('/api/tournaments/' + t.id, { method: 'PATCH', body: body })
        .then(function (d) { TP.closeModal(); TP.toast('Turnier gespeichert.'); applyDetail(d); })
        .catch(function (err) { $('ed-err').innerHTML = '<div class="error-box">' + esc(err.message) + '</div>'; });
    };
  };
  TP.edEntryChanged = function () {
    var el = $('ed-pool-auto'); var inp = $('ed-entry');
    if (!el || !inp || !state.detail) return;
    var fee = Number(inp.value) || 0;
    var n = (state.detail.participants || []).length;
    el.innerHTML = '<b>' + TP.money(Math.round(fee * n * 100) / 100) + '</b> <span class="muted small">= ' + TP.money(fee) + ' × ' + n + ' Teilnehmer</span>';
  };
  TP.edAddPrize = function () {
    var wrap = $('ed-prizes'); if (!wrap) return;
    var div = document.createElement('div');
    div.className = 'prize-row ed-prize-row';
    div.innerHTML = '<span class="place">★</span><input type="text" class="pz-label" placeholder="Platz"><input type="number" class="pz-amount" min="0" step="0.01" placeholder="0,00 €"><button type="button" class="icon-btn" onclick="this.parentNode.remove()">×</button>';
    wrap.appendChild(div);
  };
})();
