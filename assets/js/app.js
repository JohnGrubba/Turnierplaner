/* Turnierplaner SPA core */
(function () {
  'use strict';
  var TP = window.TP = window.TP || {};

  TP.GAMES = {
    schnapsen: { label: '2er Schnapsen', icon: '♠', color: '#7c3aed', setNoun: 'Bummerl', setNounPlural: 'Bummerl', unit: 'Spielpunkte', scoreLabel: 'Spielpunkte',
      defaults: { setTarget: 66, setsToWin: 2, pointsWin: 2, pointsLoss: 0 },
      help: 'Ein Match wird auf eine konfigurierbare Zahl gewonnener <b>Bummerl</b> gespielt (<b>1–3</b>, im Turnier meist 2). Ein Bummerl besteht aus mehreren Partien bis 66 Augen (1–3 Spielpunkte je Partie) – <b>eingegeben wird pro Bummerl nur sein Endstand</b>, z. B. <b>7:2</b> oder <b>5:7</b>, nie die einzelnen Partien. Wer die Zielzahl an Bummerln erreicht, gewinnt das Match. Tabelle: Siege → Punktedifferenz (Spielpunkte) → Direktvergleich.',
      example: 'Bummerl 1: 7:2 · Bummerl 2: 5:7 · Bummerl 3: 7:4 → 2:1 Bummerl' },
    tischtennis: { label: 'Tischtennis', icon: '🏓', color: '#0284c7', setNoun: 'Satz', setNounPlural: 'Sätze', unit: 'Punkte', scoreLabel: 'Punkte',
      defaults: { setTarget: 11, setsToWin: 3, pointsWin: 2, pointsLoss: 0 },
      help: 'Ein Satz geht bis <b>11 Punkte</b>, bei Gleichstand wird um 2 verlängert (z. B. 12:10). Das Match endet nach der Zielanzahl gewonnener Sätze (Standard 3 = „Best of 5“).',
      example: '11:7 · 9:11 · 11:5 · 11:8 → Matchstand 3:1' },
    drehfussball: { label: 'Drehfußball', icon: '⚽', color: '#059669', setNoun: 'Spiel', setNounPlural: 'Spiele', unit: 'Tore', scoreLabel: 'Tore',
      defaults: { setTarget: 5, setsToWin: 2, pointsWin: 2, pointsLoss: 0 },
      help: 'Ein Spiel geht bis zum <b>Toreziel</b> (Standard 5, oft auch 10). Trage die Tore pro Spiel ein. Das Match endet nach der Zielanzahl gewonnener Spiele (Standard 2 = „Best of 3“). Teilnehmer können Einzelspieler oder Teams sein (z. B. „Lisa & Jonas“).',
      example: '5:3 · 4:5 · 5:1 → Matchstand 2:1' },
  };
  TP.FORMATS = {
    'group-knockout': { label: 'Gruppenphase + K.o.', desc: 'Zuerst Gruppen (Jeder gegen Jeden), dann K.o.-Baum der Besten. Der beliebteste Modus für Feste & Vereine.' },
    'single-elimination': { label: 'Einfach-K.o.', desc: 'Wer verliert, scheidet aus. Schnell, klar, klassischer Turnierbaum.' },
    'double-elimination': { label: 'Doppel-K.o.', desc: 'Jeder hat eine zweite Chance: Wer verliert, spielt im Verliererbaum weiter – bis zum Grand Final.' },
    'round-robin': { label: 'Liga (Jeder gegen Jeden)', desc: 'Alle gegen alle in einer Tabelle. Optional danach Playoffs der besten 4 (oder 8).' },
  };

  var state = TP.state = {
    user: null,
    players: [],          // cache (player management)
    tournaments: [],
    dashSearch: '', dashFilter: 'all',
    playerSearch: '',
    detail: null, detailTab: 'overview', matchFilter: { q: '', stage: 'all', status: 'all' },
    wizard: null,
    deferredInstall: null,
    socketReady: false,
    publicSlug: null,
  };
  TP.state = state;

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  TP.esc = esc;
  function money(v) {
    var n = Number(v) || 0;
    return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(n);
  }
  TP.money = money;
  function fmtDate(s) {
    if (!s) return '—';
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
    if (m) return m[3] + '.' + m[2] + '.' + m[1];
    var d = new Date(s);
    return isNaN(d.getTime()) ? String(s) : d.toLocaleDateString('de-DE');
  }
  TP.fmtDate = fmtDate;
  function initials(name) {
    return String(name || '?').split(/\s+/).map(function (w) { return w[0]; }).slice(0, 2).join('').toUpperCase();
  }
  TP.initials = initials;
  function $(id) { return document.getElementById(id); }
  TP.$ = $;

  function toast(msg, type) {
    var root = $('toast-root'); if (!root) return;
    var el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' error' : '');
    el.innerHTML = '<span>' + esc(msg) + '</span><button aria-label="Schließen">×</button>';
    el.querySelector('button').onclick = function () { el.remove(); };
    root.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.remove(); }, type === 'error' ? 7000 : 4200);
  }
  TP.toast = toast;

  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin' };
    if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
    return fetch(path, init).then(function (res) {
      return res.text().then(function (text) {
        var data = {};
        try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { error: text }; }
        if (!res.ok) {
          var err = new Error(data.error || ('Fehler ' + res.status));
          err.status = res.status; err.data = data;
          throw err;
        }
        return data;
      });
    });
  }
  TP.api = api;

  // ---- theme (dark mode): stored choice wins, otherwise OS preference ----
  function storedTheme() { try { return localStorage.getItem('tp-theme'); } catch (e) { return null; } }
  function resolveTheme() {
    var s = storedTheme();
    if (s === 'dark' || s === 'light') return s;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  TP.getTheme = function () { return document.documentElement.dataset.theme || resolveTheme(); };
  function paintTheme() {
    var dark = TP.getTheme() === 'dark';
    var btn = $('theme-toggle');
    if (btn) btn.textContent = dark ? '☀️' : '🌙';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0d1513' : '#0d6e64');
  }
  TP.applyTheme = function (th) {
    document.documentElement.dataset.theme = th || resolveTheme();
    paintTheme();
  };
  TP.toggleTheme = function () {
    var next = TP.getTheme() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('tp-theme', next); } catch (e) {}
    TP.applyTheme(next);
    if (TP.drawBracketLinks) TP.drawBracketLinks();
  };

  function navigate(hash) { if (location.hash === hash) { route(); } else { location.hash = hash; } }
  TP.navigate = navigate;

  function closeModal() {
    var r = $('modal-root'); if (r) r.innerHTML = '';
    if (TP._pendingReloadVersion) {
      var v = TP._pendingReloadVersion;
      TP._pendingReloadVersion = null;
      reloadBusted(v);
    }
  }
  function reloadBusted(version) {
    var url = location.pathname + '?v=' + encodeURIComponent(version) + location.hash;
    location.href = url;
  }
  // Stale-client self-heal: compare server bundle version with the one stored
  // for this tab session. On mismatch (new deploy while this tab was open, or
  // a stale cache bundle), reload once with a cache-buster — after closing any
  // open dialog so no input is lost.
  TP.checkBuild = function () {
    return fetch('/api/version', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.version) return;
        var stored = null;
        try { stored = sessionStorage.getItem('tp-build'); } catch (e) {}
        if (!stored) {
          try { sessionStorage.setItem('tp-build', d.version); } catch (e) {}
          return;
        }
        if (stored !== d.version) {
          try { sessionStorage.setItem('tp-build', d.version); } catch (e) {}
          var root = document.getElementById('modal-root');
          if (root && root.innerHTML) {
            TP._pendingReloadVersion = d.version;
          } else {
            reloadBusted(d.version);
          }
        }
      })
      .catch(function () {});
  };
  TP.closeModal = closeModal;
  function openModal(html) {
    var r = $('modal-root'); if (!r) return;
    r.innerHTML = '<div class="modal-back" id="modal-back"><div class="modal" role="dialog" aria-modal="true">' + html + '</div></div>';
    var back = $('modal-back');
    back.addEventListener('click', function (e) { if (e.target === back) closeModal(); });
    var first = back.querySelector('input,select,textarea,button:not(.icon-btn)');
    if (first && first.focus) { try { first.focus(); } catch (e) {} }
  }
  TP.openModal = openModal;

  function confirmAsync(title, text, dangerLabel) {
    return new Promise(function (resolve) {
      openModal(
        '<div class="modal-head"><h3>' + esc(title) + '</h3><button class="icon-btn" id="cf-x" aria-label="Abbrechen">×</button></div>' +
        '<p class="muted">' + esc(text) + '</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:16px">' +
        '<button class="btn secondary" id="cf-no">Abbrechen</button>' +
        '<button class="btn ' + (dangerLabel ? 'danger-solid' : '') + '" id="cf-yes">' + esc(dangerLabel || 'Ja, weiter') + '</button></div>'
      );
      $('cf-x').onclick = function () { closeModal(); resolve(false); };
      $('cf-no').onclick = function () { closeModal(); resolve(false); };
      $('cf-yes').onclick = function () { closeModal(); resolve(true); };
    });
  }
  TP.confirmAsync = confirmAsync;

  // ---------------- socket (realtime, no polling) ----------------
  var refreshTimer = null;
  function scheduleRefresh(kind) {
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(function () { refreshForEvent(kind); }, 180);
  }
  function refreshForEvent(kind) {
    if (state.publicSlug && state.detail) {
      TP.loadDetail(null, state.publicSlug).then(function () {
        TP._scrollTopNext = false;
        if (TP.renderDetail) TP.renderDetail();
      }).catch(function () {});
      return;
    }
    var h = location.hash || '#/';
    if (h.indexOf('#/tournament/') === 0 && state.detail) {
      var id = state.detail.id;
      var slug = state.publicSlug;
      TP.loadDetail(id, slug).then(function () {
        TP._scrollTopNext = false;
        if (TP.renderDetail) TP.renderDetail();
      }).catch(function () {});
      return;
    }
    if (h.indexOf('#/players') === 0 && kind !== 'match') { TP._suppressScrollTopOnce = true; route(); return; }
    if (h === '#/' || h === '') { loadDashboardList().then(function () { if ($('tlist')) $('tlist').innerHTML = tournamentCardsHtml(); }).catch(function () {}); }
  }
  TP.scheduleRefresh = scheduleRefresh;

  function subscribeRooms() {
    if (!window.io || !io.socket) return;
    var q = '/api/subscribe';
    var params = [];
    if (state.publicSlug) params.push('slug=' + encodeURIComponent(state.publicSlug));
    else if (state.detail && state.detail.id) params.push('tournamentId=' + encodeURIComponent(state.detail.id));
    if (params.length) q += '?' + params.join('&');
    try {
      io.socket.get(q, function (data) {
        var el = $('socket-status');
        if (el) { el.classList.remove('off'); el.title = 'Echtzeit verbunden'; }
      });
    } catch (e) { /* server may be starting */ }
  }
  TP.subscribeRooms = subscribeRooms;

  TP.setupSocket = setupSocket;
  function setupSocket() {
    if (!window.io || !io.socket || state.socketReady) return;
    state.socketReady = true;
    try {
      io.socket.on('connect', function () {
        var el = $('socket-status');
        if (el) el.classList.remove('off');
        subscribeRooms();
        TP.checkBuild();
      });
      io.socket.on('disconnect', function () {
        var el = $('socket-status'); if (el) el.classList.add('off');
      });
      try { io.socket.on('reconnect', function () { subscribeRooms(); scheduleRefresh('tournament'); }); } catch (e) {}
      // Mobile/background tabs often lose the socket silently: on return, re-join rooms and refresh once.
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') { subscribeRooms(); scheduleRefresh('tournament'); }
      });
      window.addEventListener('focus', function () { subscribeRooms(); scheduleRefresh('tournament'); });
      window.addEventListener('pageshow', function () { subscribeRooms(); scheduleRefresh('tournament'); });
      io.socket.on('tournamentChanged', function () { scheduleRefresh('tournament'); });
      io.socket.on('tournamentsChanged', function () { scheduleRefresh('tournaments'); });
      io.socket.on('playersChanged', function () { scheduleRefresh('players'); });
      io.socket.on('usersChanged', function () { scheduleRefresh('users'); });
    } catch (e) { /* ignore */ }
  }

  // ---------------- shell ----------------
  function shellHtml(active) {
    var u = state.user;
    var adminLink = u && u.role === 'admin' ? '<a href="#/admin" class="' + (active === 'admin' ? 'active' : '') + '">Benutzer</a>' : '';
    return '' +
      '<header class="topbar"><div class="topbar-in">' +
      '<a class="brand" href="#/"><img src="/images/icon-192.png" alt=""><span>Turnierplaner<small>Live-Turniere</small></span></a>' +
      '<nav class="mainnav">' +
      '<a href="#/" class="' + (active === 'home' ? 'active' : '') + '">Turniere</a>' +
      '<a href="#/players" class="' + (active === 'players' ? 'active' : '') + '">Spieler</a>' +
      adminLink +
      '</nav>' +
      '<div class="topbar-right">' +
      '<span id="install-slot"></span>' +
      '<button class="icon-btn" id="theme-toggle" onclick="TP.toggleTheme()" title="Dark Mode ein-/ausschalten" aria-label="Dark Mode umschalten">' + (TP.getTheme() === 'dark' ? '☀️' : '🌙') + '</button>' +
      '<span class="live-dot off" id="socket-status" title="Echtzeit">Live</span>' +
      (u ? '<button class="btn small" onclick="TP.goNew()">+ Turnier</button>' : '') +
      (u ? '<button class="user-chip" onclick="TP.openProfile()" title="Mein Profil"><span class="avatar">' + esc(initials(u.name)) + '</span><span class="uname">' + esc(u.name) + '</span><span class="role-badge ' + esc(u.role) + '">' + (u.role === 'admin' ? 'Admin' : 'Manager') + '</span></button>' : '') +
      (u ? '<button class="icon-btn" onclick="TP.logout()" title="Abmelden" aria-label="Abmelden">⏻</button>' : '') +
      '</div></div></header>' +
      (u ? '<nav class="bottomnav">' +
        '<a href="#/" class="' + (active === 'home' ? 'active' : '') + '"><span class="ic">🏆</span>Turniere</a>' +
        '<a href="#/players" class="' + (active === 'players' ? 'active' : '') + '"><span class="ic">👥</span>Spieler</a>' +
        '<a href="javascript:void(0)" onclick="TP.goNew()"><span class="ic">➕</span>Neu</a>' +
        (u.role === 'admin' ? '<a href="#/admin" class="' + (active === 'admin' ? 'active' : '') + '"><span class="ic">🔑</span>Benutzer</a>' : '') +
        '</nav>' : '') +
      '<main class="wrap" id="page"></main>';
  }
  TP.shellHtml = shellHtml;

  // Scroll semantics: only real navigation (hashchange -> route()) scrolls to top.
  // Every re-render after a change (socket refresh, save actions, tab switches)
  // preserves the current scroll position.
  var lastUserScrollAt = 0;
  window.addEventListener('scroll', function () { lastUserScrollAt = Date.now(); }, { passive: true });
  function restoreScrollAndFocus(y, focusInfo) {
    // restore may run before late layout settles; re-apply briefly, but never
    // fight a manual scroll the user performed in the meantime
    var attempts = 0;
    (function apply() {
      attempts++;
      if (Date.now() - lastUserScrollAt > 300) window.scrollTo(0, y);
      if (attempts < 3) requestAnimationFrame(apply);
    })();
    setTimeout(function () {
      if (Date.now() - lastUserScrollAt > 300 && Math.abs((window.scrollY || 0) - y) > 2) window.scrollTo(0, y);
    }, 120);
    if (focusInfo && focusInfo.id) {
      requestAnimationFrame(function () {
        var el = document.getElementById(focusInfo.id);
        if (el && document.activeElement !== el) {
          try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
          try {
            if (typeof el.setSelectionRange === 'function' && focusInfo.start !== null && focusInfo.start !== undefined) {
              el.setSelectionRange(focusInfo.start, focusInfo.end);
            }
          } catch (e) {}
        }
      });
    }
  }
  function setPage(html) {
    var p = $('page'); if (!p) return;
    var toTop = !!TP._scrollTopNext;
    TP._scrollTopNext = false;
    var y = window.scrollY || 0;
    var focusInfo = null;
    var ae = document.activeElement;
    if (!toTop && ae && p.contains(ae) && ae.id) {
      focusInfo = { id: ae.id, start: null, end: null };
      try { focusInfo.start = ae.selectionStart; focusInfo.end = ae.selectionEnd; } catch (e) {}
    }
    p.innerHTML = html;
    if (toTop) {
      window.scrollTo(0, 0);
    } else {
      restoreScrollAndFocus(y, focusInfo);
    }
  }
  TP.setPage = setPage;

  TP.goNew = function () { navigate('#/tournaments/new'); };

  TP.logout = function () {
    api('/api/auth/logout', { method: 'POST', body: {} }).then(function () {
      state.user = null; state.detail = null;
      toast('Abgemeldet. Bis bald!');
      navigate('#/login');
    }).catch(function () { location.hash = '#/login'; });
  };

  TP.openProfile = function () {
    var u = state.user; if (!u) return;
    openModal(
      '<div class="modal-head"><h3>Mein Profil</h3><button class="icon-btn" onclick="TP.closeModal()">×</button></div>' +
      '<p class="muted small">' + esc(u.email) + ' · ' + (u.role === 'admin' ? 'Administrator' : 'Turnier-Manager') + '</p>' +
      '<div id="profile-err"></div>' +
      '<form id="profile-form">' +
      '<div class="field"><label for="pf-name">Anzeigename</label><input id="pf-name" type="text" value="' + esc(u.name) + '" required></div>' +
      '<hr class="sep"><p class="small muted">Nur ausfüllen, wenn du dein Passwort ändern möchtest.</p>' +
      '<div class="field"><label for="pf-cur">Aktuelles Passwort</label><input id="pf-cur" type="password" autocomplete="current-password"></div>' +
      '<div class="field"><label for="pf-new">Neues Passwort (min. 8 Zeichen)</label><input id="pf-new" type="password" autocomplete="new-password"></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button type="button" class="btn secondary" onclick="TP.closeModal()">Abbrechen</button><button class="btn" type="submit">Speichern</button></div>' +
      '</form>'
    );
    $('profile-form').onsubmit = function (e) {
      e.preventDefault();
      var body = { name: $('pf-name').value.trim() };
      var np = $('pf-new').value;
      if (np) { body.currentPassword = $('pf-cur').value; body.newPassword = np; }
      api('/api/me/profile', { method: 'PATCH', body: body }).then(function (d) {
        state.user = d.user; closeModal(); toast('Profil gespeichert.'); route();
      }).catch(function (err) { $('profile-err').innerHTML = '<div class="error-box">' + esc(err.message) + '</div>'; });
    };
  };

  // ---------------- login ----------------
  function renderLogin() {
    state.publicSlug = null;
    var app = document.getElementById('app');
    app.innerHTML =
      '<div class="login-shell"><div class="login-card">' +
      '<div class="logo"><img src="/images/icon-512.png" alt="Turnierplaner"><h1 style="font-size:1.5rem;margin:0">Willkommen!</h1>' +
      '<p class="muted" style="margin-top:4px">Melde dich an, um Turniere zu erstellen und live Ergebnisse einzutragen.</p></div>' +
      '<div id="login-err"></div>' +
      '<form id="login-form">' +
      '<div class="field"><label for="li-email">E-Mail</label><input id="li-email" type="email" autocomplete="username" required placeholder="name@beispiel.de"></div>' +
      '<div class="field"><label for="li-pw">Passwort</label><input id="li-pw" type="password" autocomplete="current-password" required placeholder="••••••••"></div>' +
      '<button class="btn large full" type="submit" id="login-btn">Anmelden</button>' +
      '</form>' +
      '<div class="demo-hint">🔒 Nur der <b>Administrator</b> kann neue Benutzerkonten anlegen. Turniere können mit anderen Konten geteilt werden – dann können alle Beteiligten Ergebnisse eintragen.</div>' +
      '<p class="small muted center" style="margin-top:12px">Tipp: Diese App lässt sich „installieren“ (Browser-Menü → <i>Zum Startbildschirm / App installieren</i>).</p>' +
      '</div></div>';
    $('login-form').onsubmit = function (e) {
      e.preventDefault();
      var btn = $('login-btn'); btn.disabled = true; btn.textContent = 'Wird angemeldet …';
      api('/api/auth/login', { method: 'POST', body: { email: $('li-email').value.trim(), password: $('li-pw').value } })
        .then(function (d) {
          state.user = d.user; setupSocket(); subscribeRooms();
          toast('Hallo, ' + d.user.name + '!');
          navigate('#/');
        }).catch(function (err) {
          btn.disabled = false; btn.textContent = 'Anmelden';
          $('login-err').innerHTML = '<div class="error-box">' + esc(err.message) + '</div>';
        });
    };
  }
  TP.renderLogin = renderLogin;

  // ---------------- dashboard ----------------
  function tournamentCardsHtml() {
    var list = state.tournaments.slice();
    if (state.dashFilter === 'mine') list = list.filter(function (t) { return t.myRole === 'owner' || t.myRole === 'admin'; });
    if (state.dashFilter === 'shared') list = list.filter(function (t) { return t.myRole === 'collaborator'; });
    if (state.dashFilter === 'active') list = list.filter(function (t) { return t.status === 'active' || t.status === 'knockout'; });
    if (state.dashFilter === 'finished') list = list.filter(function (t) { return t.status === 'finished'; });
    if (state.dashSearch) {
      var q = state.dashSearch.toLowerCase();
      list = list.filter(function (t) { return (t.name + ' ' + t.gameLabel + ' ' + (t.venue || '')).toLowerCase().indexOf(q) >= 0; });
    }
    if (!list.length) {
      return '<div class="card empty"><span class="big">🏆</span><h3>Keine Turniere gefunden</h3><p>Erstelle dein erstes Turnier – in wenigen Minuten ist alles spielbereit.</p><button class="btn" onclick="TP.goNew()">+ Neues Turnier erstellen</button></div>';
    }
    var statusLabel = { active: 'Läuft', knockout: 'K.-o.-Phase', finished: 'Beendet', archived: 'Archiviert', draft: 'Entwurf' };
    return '<div class="grid cols-3">' + list.map(function (t) {
      var g = TP.GAMES[t.game] || {};
      var roleBadge = t.myRole === 'collaborator' ? '<span class="badge shared">Mit mir geteilt</span>'
        : (t.myRole === 'owner' ? '<span class="badge">Mein Turnier</span>' : '');
      return '<a class="tcard" href="#/tournament/' + t.id + '">' +
        '<div class="strip" style="background:' + (g.color || '#0d6e64') + '"></div><div class="body">' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">' +
        '<span class="badge game-' + esc(t.game) + '">' + esc(g.icon || '') + ' ' + esc(t.gameLabel) + '</span>' +
        '<span class="badge status-' + esc(t.status) + '">' + esc(statusLabel[t.status] || t.status) + '</span>' + roleBadge + '</div>' +
        '<h3>' + esc(t.name) + '</h3>' +
        '<div class="meta-row"><span>👥 ' + t.participantCount + ' Teilnehmer</span>' +
        (t.scheduledDate ? '<span>📅 ' + esc(fmtDate(t.scheduledDate)) + '</span>' : '') +
        (t.venue ? '<span>📍 ' + esc(t.venue) + '</span>' : '') +
        (Number(t.prizePool) > 0 ? '<span class="money">💰 ' + esc(money(t.prizePool)) + '</span>' : '') + '</div>' +
        '<div style="margin-top:10px"><div class="progress"><div style="width:' + (t.progressPercent || 0) + '%"></div></div>' +
        '<div class="small muted" style="margin-top:4px">' + (t.matchDone || 0) + ' / ' + (t.matchTotal || 0) + ' Spiele · ' + (t.progressPercent || 0) + '%' +
        (t.championName ? ' · 🏅 ' + esc(t.championName) : '') + '</div></div>' +
        '</div></a>';
    }).join('') + '</div>';
  }
  TP.tournamentCardsHtml = tournamentCardsHtml;

  function loadDashboardList() {
    return api('/api/tournaments').then(function (d) { state.tournaments = d.tournaments || []; return d; });
  }
  TP.loadDashboardList = loadDashboardList;

  function renderDashboard() {
    document.getElementById('app').innerHTML = shellHtml('home');
    setupSocket(); subscribeRooms(); paintInstall();
    loadDashboardList().then(function () {
      var u = state.user;
      var active = state.tournaments.filter(function (t) { return t.status === 'active' || t.status === 'knockout'; }).length;
      var prizeSum = state.tournaments.reduce(function (s, t) { return s + (Number(t.prizePool) || 0); }, 0);
      setPage(
        '<div class="page-head"><div><h1>Hallo, ' + esc((u.name || '').split(' ')[0]) + ' 👋</h1><div class="sub">Deine Turniere im Überblick – alles live, ohne Aktualisieren.</div></div>' +
        '<div class="spacer"></div><button class="btn large" onclick="TP.goNew()">+ Neues Turnier</button></div>' +
        '<div class="stats">' +
        '<div class="stat"><div class="num">' + state.tournaments.length + '</div><div class="lbl">Turniere gesamt</div></div>' +
        '<div class="stat"><div class="num">' + active + '</div><div class="lbl">Laufend</div></div>' +
        '<div class="stat"><div class="num" id="dash-players-num">—</div><div class="lbl">Gespeicherte Spieler</div></div>' +
        '<div class="stat"><div class="num">' + esc(money(prizeSum)) + '</div><div class="lbl">Preisgeld gesamt</div></div>' +
        '</div>' +
        '<div class="toolbar">' +
        '<div class="searchbox"><input type="search" id="dash-search" placeholder="Turnier, Spiel oder Ort suchen …" value="' + esc(state.dashSearch) + '"></div>' +
        '<select id="dash-filter" style="width:auto;min-width:170px" aria-label="Filter">' +
        '<option value="all">Alle Turniere</option><option value="mine">Meine Turniere</option><option value="shared">Mit mir geteilt</option><option value="active">Laufend</option><option value="finished">Beendet</option></select>' +
        '</div>' +
        '<div id="tlist">' + tournamentCardsHtml() + '</div>'
      );
      var f = $('dash-filter'); f.value = state.dashFilter;
      f.onchange = function () { state.dashFilter = f.value; $('tlist').innerHTML = tournamentCardsHtml(); };
      $('dash-search').oninput = function (e) { state.dashSearch = e.target.value; $('tlist').innerHTML = tournamentCardsHtml(); };
      api('/api/players').then(function (d) {
        var el = $('dash-players-num'); if (el) el.textContent = d.players.length;
      }).catch(function () {});
    }).catch(function (err) { setPage('<div class="error-box">' + esc(err.message) + '</div>'); });
  }

  // ---------------- players ----------------
  function renderPlayers() {
    document.getElementById('app').innerHTML = shellHtml('players');
    setupSocket(); subscribeRooms(); paintInstall();
    api('/api/players?archived=1').then(function (d) {
      state.players = d.players || [];
      var q = state.playerSearch.toLowerCase();
      var list = state.players.filter(function (p) {
        return !q || (p.name + ' ' + (p.nickname || '') + ' ' + (p.club || '')).toLowerCase().indexOf(q) >= 0;
      });
      var activeList = list.filter(function (p) { return !p.archived; });
      var archived = list.filter(function (p) { return p.archived; });
      var rows = function (arr) {
        if (!arr.length) return '';
        return '<div class="table-wrap" style="margin-bottom:14px"><table class="fit-table players-table"><thead><tr><th>Spieler</th><th class="hide-sm">Verein / Team</th><th class="num">Spiele</th><th></th></tr></thead><tbody>' +
          arr.map(function (p) {
            return '<tr' + (p.archived ? ' style="opacity:.6"' : '') + '><td><b>' + esc(p.name) + '</b>' +
              (p.nickname ? ' <span class="muted small">„' + esc(p.nickname) + '“</span>' : '') +
              (p.archived ? ' <span class="badge">archiviert</span>' : '') +
              (p.notes ? '<div class="small muted">' + esc(p.notes) + '</div>' : '') + '</td>' +
              '<td class="hide-sm">' + esc(p.club || '—') + '</td><td class="num">' + (p.matchCount || 0) + '</td>' +
              '<td class="num" style="white-space:nowrap">' +
              '<button class="btn secondary small" onclick="TP.openPlayerModal(' + p.id + ')">Bearbeiten</button> ' +
              '<button class="btn danger small" onclick="TP.deletePlayer(' + p.id + ')"><span class="lbl-full">' + (p.matchCount > 0 ? 'Archivieren' : 'Löschen') + '</span><span class="lbl-short">✕</span></button></td></tr>';
          }).join('') + '</tbody></table></div>';
      };
      setPage(
        '<div class="page-head"><div><h1>Spieler &amp; Teams</h1><div class="sub">Einmal gespeichert – bei jedem neuen Turnier einfach auswählen. Für Drehfußball-Doppel kannst du Teams wie „Lisa & Jonas“ anlegen.</div></div>' +
        '<div class="spacer"></div><button class="btn large" onclick="TP.openPlayerModal()">+ Neuer Spieler</button></div>' +
        '<div class="toolbar"><div class="searchbox"><input type="search" id="pl-search" placeholder="Name, Spitzname oder Verein suchen …" value="' + esc(state.playerSearch) + '"></div>' +
        '<span class="muted small">' + activeList.length + ' aktiv' + (archived.length ? ' · ' + archived.length + ' archiviert' : '') + '</span></div>' +
        '<div id="pl-list">' +
        (state.players.length === 0 ?
          '<div class="card empty"><span class="big">👥</span><h3>Noch keine Spieler gespeichert</h3><p>Lege deine Spieler einmalig an – danach sind sie bei jedem Turnier mit einem Klick auswählbar.</p><div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn" onclick="TP.openPlayerModal()">+ Ersten Spieler anlegen</button><button class="btn secondary" onclick="TP.loadExamplePlayers()">✨ 8 Beispielspieler laden</button></div></div>'
          : rows(activeList) + (archived.length ? '<h3 class="section-title">Archiviert</h3>' + rows(archived) : '')) +
        '</div>'
      );
      $('pl-search').oninput = function (e) { state.playerSearch = e.target.value; renderPlayersListOnly(); };
    }).catch(function (err) { setPage('<div class="error-box">' + esc(err.message) + '</div>'); });
  }
  function renderPlayersListOnly() {
    // re-render whole view but keep search focus roughly
    var val = state.playerSearch; var pos = 0;
    try { pos = $('pl-search') ? $('pl-search').selectionStart : 0; } catch (e) {}
    renderPlayers();
    setTimeout(function () { var s = $('pl-search'); if (s) { s.focus(); try { s.setSelectionRange(pos, pos); } catch (e) {} } }, 60);
  }

  TP.openPlayerModal = function (id) {
    var p = id ? state.players.find(function (x) { return String(x.id) === String(id); }) : null;
    openModal(
      '<div class="modal-head"><h3>' + (p ? 'Spieler bearbeiten' : 'Neuer Spieler / neues Team') + '</h3><button class="icon-btn" onclick="TP.closeModal()">×</button></div>' +
      '<div id="plm-err"></div><form id="plm-form">' +
      '<div class="field"><label for="plm-name">Name *</label><input id="plm-name" type="text" value="' + esc(p ? p.name : '') + '" required placeholder="z. B. Anna Müller oder Lisa & Jonas"></div>' +
      '<div class="form-grid"><div class="field"><label for="plm-nick">Spitzname</label><input id="plm-nick" type="text" value="' + esc(p && p.nickname ? p.nickname : '') + '"></div>' +
      '<div class="field"><label for="plm-club">Verein / Team</label><input id="plm-club" type="text" value="' + esc(p && p.club ? p.club : '') + '"></div></div>' +
      '<div class="field"><label for="plm-notes">Notizen (optional)</label><textarea id="plm-notes">' + esc(p && p.notes ? p.notes : '') + '</textarea></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn secondary" onclick="TP.closeModal()">Abbrechen</button><button class="btn">' + (p ? 'Speichern' : 'Spieler speichern') + '</button></div>' +
      '</form>'
    );
    $('plm-form').onsubmit = function (e) {
      e.preventDefault();
      var body = { name: $('plm-name').value.trim(), nickname: $('plm-nick').value.trim(), club: $('plm-club').value.trim(), notes: $('plm-notes').value };
      var req = p ? api('/api/players/' + p.id, { method: 'PATCH', body: body }) : api('/api/players', { method: 'POST', body: body });
      req.then(function () { closeModal(); toast(p ? 'Spieler gespeichert.' : 'Spieler angelegt.'); renderPlayers(); })
        .catch(function (err) { $('plm-err').innerHTML = '<div class="error-box">' + esc(err.message) + '</div>'; });
    };
  };

  TP.deletePlayer = async function (id) {
    var p = state.players.find(function (x) { return String(x.id) === String(id); });
    var ok = await confirmAsync(p && p.matchCount > 0 ? 'Spieler archivieren?' : 'Spieler löschen?',
      (p ? p.name : 'Diesen Spieler') + (p && p.matchCount > 0
        ? ' wird noch in ' + p.matchCount + ' Spielen verwendet und deshalb nur archiviert (auswählbar bleibt er nicht, alte Ergebnisse bleiben erhalten).'
        : ' wird endgültig gelöscht.'), 'Ja');
    if (!ok) return;
    api('/api/players/' + id, { method: 'DELETE' }).then(function (d) {
      toast(d.message || 'Spieler entfernt.'); renderPlayers();
    }).catch(function (err) { toast(err.message, 'error'); });
  };

  TP.loadExamplePlayers = function () {
    var names = ['Anna Müller', 'Jonas Grubbauer', 'Lisa Steiner', 'Max Huber', 'Sophie Wagner', 'Paul Berger', 'Mia Fischer', 'Lukas Weber'];
    var chain = Promise.resolve();
    names.forEach(function (n) {
      chain = chain.then(function () { return api('/api/players', { method: 'POST', body: { name: n } }).catch(function () { return null; }); });
    });
    chain.then(function () { toast('Beispielspieler geladen – du kannst sie jederzeit bearbeiten oder löschen.'); renderPlayers(); });
  };

  // ---------------- admin users ----------------
  function renderAdmin() {
    if (!state.user || state.user.role !== 'admin') {
      toast('Nur der Administrator kann Benutzer verwalten.', 'error');
      navigate('#/'); return;
    }
    document.getElementById('app').innerHTML = shellHtml('admin');
    setupSocket(); subscribeRooms(); paintInstall();
    api('/api/users').then(function (d) {
      var users = d.users || [];
      setPage(
        '<div class="page-head"><div><h1>Benutzer verwalten</h1><div class="sub">Nur du als <b>Administrator</b> kannst Konten anlegen. Manager können Turniere erstellen und – wenn ein Turnier mit ihnen geteilt wird – auch deren Ergebnisse eintragen.</div></div></div>' +
        '<div class="grid cols-2" style="align-items:start">' +
        '<div class="card"><h3>Neues Konto anlegen</h3><div id="adm-err"></div><form id="adm-form">' +
        '<div class="field"><label for="adm-name">Name</label><input id="adm-name" type="text" required placeholder="z. B. Lena Hoffmann"></div>' +
        '<div class="field"><label for="adm-email">E-Mail (Login)</label><input id="adm-email" type="email" required placeholder="lena@beispiel.de"></div>' +
        '<div class="field"><label for="adm-pw">Startpasswort (min. 8 Zeichen)</label><input id="adm-pw" type="password" required autocomplete="new-password" placeholder="••••••••"></div>' +
        '<div class="field"><label for="adm-role">Rolle</label><select id="adm-role"><option value="manager">Manager – Turniere verwalten</option><option value="admin">Administrator – darf auch Benutzer anlegen</option></select>' +
        '<div class="hint">Gib dem neuen Benutzer das Startpasswort weiter – er kann es später im Profil ändern.</div></div>' +
        '<button class="btn full">Benutzer anlegen</button></form></div>' +
        '<div class="card" style="padding:0;overflow:hidden"><div style="padding:16px 18px 0"><h3>Konten (' + users.length + ')</h3></div>' +
        '<div class="table-wrap" style="border:none;border-radius:0"><table class="fit-table admin-table" style="min-width:0"><thead><tr><th>Benutzer</th><th>Rolle</th><th class="hide-sm">Status</th><th></th></tr></thead><tbody>' +
        users.map(function (u) {
          var isMe = String(u.id) === String(state.user.id);
          return '<tr><td><b>' + esc(u.name) + '</b>' + (isMe ? ' <span class="badge shared">Du</span>' : '') + '<div class="small muted">' + esc(u.email) + '</div></td>' +
            '<td><span class="role-badge ' + esc(u.role) + '">' + (u.role === 'admin' ? 'Admin' : 'Manager') + '</span><div class="small muted">' + (u.tournamentCount || 0) + ' Turniere</div></td>' +
            '<td class="hide-sm">' + (u.disabled ? '<span class="badge" style="background:#fee2e2;color:#b91c1c">Deaktiviert</span>' : '<span class="badge status-active">Aktiv</span>') + '</td>' +
            '<td class="num" style="white-space:nowrap"><button class="btn secondary small" onclick="TP.openUserModal(' + u.id + ')">Bearbeiten</button> ' +
            (isMe ? '' : '<button class="btn danger small" onclick="TP.deleteUser(' + u.id + ')">Löschen</button>') + '</td></tr>';
        }).join('') + '</tbody></table></div></div></div>'
      );
      $('adm-form').onsubmit = function (e) {
        e.preventDefault();
        api('/api/users', { method: 'POST', body: { name: $('adm-name').value.trim(), email: $('adm-email').value.trim(), password: $('adm-pw').value, role: $('adm-role').value } })
          .then(function () { toast('Benutzer angelegt.'); renderAdmin(); })
          .catch(function (err) { $('adm-err').innerHTML = '<div class="error-box">' + esc(err.message) + '</div>'; });
      };
      TP._adminUsers = users;
    }).catch(function (err) { setPage('<div class="error-box">' + esc(err.message) + '</div>'); });
  }

  TP.openUserModal = function (id) {
    var u = (TP._adminUsers || []).find(function (x) { return String(x.id) === String(id); });
    if (!u) return;
    openModal(
      '<div class="modal-head"><h3>Benutzer bearbeiten</h3><button class="icon-btn" onclick="TP.closeModal()">×</button></div><div id="um-err"></div><form id="um-form">' +
      '<div class="field"><label for="um-name">Name</label><input id="um-name" type="text" value="' + esc(u.name) + '" required></div>' +
      '<div class="field"><label for="um-email">E-Mail</label><input id="um-email" type="email" value="' + esc(u.email) + '" required></div>' +
      '<div class="field"><label for="um-role">Rolle</label><select id="um-role"><option value="manager"' + (u.role === 'manager' ? ' selected' : '') + '>Manager</option><option value="admin"' + (u.role === 'admin' ? ' selected' : '') + '>Administrator</option></select></div>' +
      '<div class="field"><label class="check-item" style="border:none;padding-left:0"><input type="checkbox" id="um-disabled"' + (u.disabled ? ' checked' : '') + '> Konto deaktiviert (Anmeldung nicht möglich)</label></div>' +
      '<div class="field"><label for="um-pw">Neues Passwort (optional, sonst leer lassen)</label><input id="um-pw" type="password" autocomplete="new-password"></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn secondary" onclick="TP.closeModal()">Abbrechen</button><button class="btn">Speichern</button></div></form>'
    );
    $('um-form').onsubmit = function (e) {
      e.preventDefault();
      var body = { name: $('um-name').value.trim(), email: $('um-email').value.trim(), role: $('um-role').value, disabled: $('um-disabled').checked };
      var pw = $('um-pw').value; if (pw) body.password = pw;
      api('/api/users/' + u.id, { method: 'PATCH', body: body }).then(function () { closeModal(); toast('Benutzer gespeichert.'); renderAdmin(); })
        .catch(function (err) { $('um-err').innerHTML = '<div class="error-box">' + esc(err.message) + '</div>'; });
    };
  };

  TP.deleteUser = async function (id) {
    var u = (TP._adminUsers || []).find(function (x) { return String(x.id) === String(id); });
    var ok = await confirmAsync('Benutzer löschen?', (u ? u.name : 'Dieser Benutzer') + ' wird gelöscht. Deaktivieren statt Löschen ist oft besser, wenn das Konto noch Turniere besitzt.', 'Löschen');
    if (!ok) return;
    api('/api/users/' + id, { method: 'DELETE' }).then(function () { toast('Benutzer gelöscht.'); renderAdmin(); })
      .catch(function (err) { toast(err.message, 'error'); });
  };

  // ---------------- install prompt ----------------
  function paintInstall() {
    var slot = $('install-slot');
    if (slot && state.deferredInstall) {
      slot.innerHTML = '<button class="btn secondary small" id="install-btn">⬇ App installieren</button>';
      $('install-btn').onclick = function () {
        var ev = state.deferredInstall; if (!ev) return;
        ev.prompt();
        ev.userChoice.then(function () { state.deferredInstall = null; paintInstall(); });
      };
    }
  }
  TP.paintInstall = paintInstall;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); state.deferredInstall = e; paintInstall();
  });

  // ---------------- router ----------------
  function parseHash() {
    var h = location.hash || '#/';
    var path = h.replace(/^#/, '') || '/';
    var q = '';
    var qi = path.indexOf('?');
    if (qi >= 0) { q = path.slice(qi + 1); path = path.slice(0, qi); }
    var query = {};
    q.split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='); query[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); });
    return { path: path, query: query };
  }

  function route() {
    TP._scrollTopNext = !TP._suppressScrollTopOnce;
    TP._suppressScrollTopOnce = false;
    var r = parseHash();
    var path = r.path;
    // /public/:slug served as path (shared link without hash)
    if (location.pathname.indexOf('/public/') === 0 && path === '/') {
      var slug = location.pathname.split('/')[2];
      if (slug) path = '/public/' + slug;
    }
    var m;
    if (path === '/login') {
      if (state.user) { navigate('#/'); return; }
      renderLogin(); return;
    }
    if (path.indexOf('/public/') === 0) {
      state.publicSlug = path.split('/')[2];
      setupSocket();
      if (TP.renderPublic) TP.renderPublic(state.publicSlug);
      return;
    }
    state.publicSlug = null;
    if (!state.user) { renderLogin(); return; }
    if (path === '/' || path === '') { renderDashboard(); return; }
    if (path === '/players') { renderPlayers(); return; }
    if (path === '/admin') { renderAdmin(); return; }
    if (path === '/tournaments/new') { if (TP.renderWizard) TP.renderWizard(); return; }
    m = /^\/tournament\/(\d+)$/.exec(path);
    if (m) {
      state.detailTab = r.query.tab || state.detailTab || 'overview';
      if (TP.renderTournamentRoute) TP.renderTournamentRoute(parseInt(m[1], 10));
      return;
    }
    renderDashboard();
  }
  TP.route = route;

  function init() {
    // Support clean paths (/tournament/3) by translating to hash routes
    if (location.pathname && location.pathname !== '/' && location.pathname.indexOf('/public/') !== 0) {
      var clean = location.pathname.replace(/\/$/, '') || '/';
      if (['/players', '/admin', '/tournaments/new'].indexOf(clean) >= 0 || /^\/tournament\/\d+$/.test(clean)) {
        try { history.replaceState(null, '', '/#' + clean); } catch (e) { location.hash = clean; }
      }
    }
    // PWA service worker
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('/sw.js').then(function (reg) { if (reg) reg.update(); }).catch(function () {});
    }
    window.addEventListener('hashchange', route);
    TP.applyTheme();
    try {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onOsChange = function (e) { if (!storedTheme()) TP.applyTheme(e.matches ? 'dark' : 'light'); };
      if (mq.addEventListener) mq.addEventListener('change', onOsChange);
      else if (mq.addListener) mq.addListener(onOsChange);
    } catch (e) {}
    TP.checkBuild();
    api('/api/auth/me').then(function (d) {
      state.user = d.user;
      setupSocket(); subscribeRooms();
      route();
    }).catch(function () {
      state.user = null;
      var r = parseHash();
      if (r.path.indexOf('/public/') === 0 || location.pathname.indexOf('/public/') === 0) { route(); }
      else renderLogin();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
