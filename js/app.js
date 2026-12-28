/* Pescaparole – interfaccia. La logica di gioco sta in logica.js. */
(function () {
  'use strict';

  var CHIAVI = { partita: 'pescaparole.partita', usate: 'pescaparole.usate', pref: 'pescaparole.preferenze' };
  var DIFF = [['facile', 'Facile'], ['media', 'Media'], ['difficile', 'Difficile'], ['mista', 'Mista']];
  var DIFF_NOME = { facile: 'Facile', media: 'Media', difficile: 'Difficile' };
  var TEMI = [['auto', 'Auto'], ['light', 'Chiaro'], ['dark', 'Scuro']];
  var app = document.getElementById('app');
  var p = null;
  var pref = leggi(CHIAVI.pref) || {};
  if (['auto', 'light', 'dark'].indexOf(pref.theme) < 0) pref.theme = 'auto';
  if (typeof pref.sound !== 'boolean') pref.sound = true;

  // stato solo grafico (animazioni, pannelli): non si salva
  var ui = { sheet: false, info: false, exit: false, editing: false, added: -1, k: 0, prev: null, hk: '', busy: false, popN: 0, lastPts: 1, pzAnim: '', lastSec: null, timer: 0, busyT: 0 };

  // ---------- salvataggio ----------
  function leggi(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function scrivi(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* spazio pieno o privato: si gioca lo stesso */ } }
  function salva() { scrivi(CHIAVI.partita, p.stato()); scrivi(CHIAVI.usate, p.usate); scrivi(CHIAVI.pref, pref); }

  // ---------- utilità ----------
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function plurale(v, uno, tanti) { return v + ' ' + (v === 1 ? uno : tanti); }
  function minuti(sec) { return Math.floor(sec / 60) + ':' + (sec % 60 < 10 ? '0' : '') + (sec % 60); } // 90 → «1:30»
  function tempoParlato(sec) { // 90 → «1 minuto e mezzo»
    var m = Math.floor(sec / 60), mezzo = sec % 60 === 30;
    if (!m) return sec + ' secondi';
    return plurale(m, 'minuto', 'minuti') + (mezzo ? ' e mezzo' : '');
  }
  function svg(d, size, sw, extra) {
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + sw +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + d + '</svg>';
  }
  var I = {
    hook: '<path d="M15 3.5v10a5 5 0 0 1-10 0V11l3 2.5"></path><circle cx="15" cy="3.5" r="1.2" fill="currentColor"></circle>',
    shuffle: '<path d="M3 7h3c4 0 6 10 10 10h5M18 14l3 3-3 3M3 17h3c1.6 0 2.8-1.6 4-3.6M14 9.6c1.2-1.4 2.4-2.6 4-2.6h3M18 4l3 3-3 3"></path>',
    x: '<path d="M6 6l12 12M18 6L6 18"></path>',
    plus: '<path d="M12 5v14M5 12h14"></path>',
    minus: '<path d="M5 12h14"></path>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"></path>',
    skip: '<path d="M5 6l8 6-8 6V6z"></path><path d="M18 6v12"></path>',
    time: '<path d="M7 3h10M7 21h10M8 3v3.5c0 2 4 3.5 4 5.5s-4 3.5-4 5.5V21M16 3v3.5c0 2-4 3.5-4 5.5s4 3.5 4 5.5V21"></path>',
    right: '<path d="M9 6l6 6-6 6"></path>',
    phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"></rect><path d="M11 17.5h2"></path>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"></path><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"></path><path d="M12 13v4M8.5 20h7M10 17h4"></path>',
    exit: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"></path><path d="M10 8l-4 4 4 4M6 12h9"></path>',
    pause: '<path d="M9 5v14M15 5v14"></path>',
    help: '<circle cx="12" cy="12" r="9.2"></circle><path d="M9.4 9.4a2.7 2.7 0 1 1 3.9 2.4c-.8.4-1.3 1-1.3 1.9v.4"></path><circle cx="12" cy="17.2" r=".5" fill="currentColor"></circle>'
  };
  var PLAY = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"></path></svg>';
  var MOTIVO = { skip: ['Saltata', I.skip], time: ['Tempo scaduto', I.time], pause: ['Scartata in pausa', I.pause], manual: ['Non valida', I.x] };
  function tc(i) { return 'var(--t' + i + ')'; }
  function tf(i) { return 'var(--t' + i + 'f)'; }
  function colori(i) { return '--c: ' + tc(i) + '; --cf: ' + tf(i); }
  // Ogni squadra ha una forma oltre al colore, per chi non distingue i colori. Sempre la stessa per lo stesso colore.
  var FORME = [
    '<circle cx="8" cy="8" r="6.6"></circle>', // cerchio
    '<path d="M8 1.6Q8.9 1.6 9.4 2.5L15 12.6Q15.4 14 14 14H2Q.6 14 1 12.6L6.6 2.5Q7.1 1.6 8 1.6Z"></path>', // triangolo
    '<rect x="1.8" y="1.8" width="12.4" height="12.4" rx="3.2"></rect>', // quadrato
    '<path d="M8 .1L10.29 5.54 16.18 6.04 11.71 9.91 13.05 15.66 8 12.6 2.95 15.66 4.29 9.91-.18 6.04 5.71 5.54Z"></path>', // stella
    '<path d="M8 .9Q8.6 .9 9.1 1.4L14.6 6.9Q15.4 8 14.6 9.1L9.1 14.6Q8 15.4 6.9 14.6L1.4 9.1Q.6 8 1.4 6.9L6.9 1.4Q7.4 .9 8 .9Z"></path>', // rombo
    '<path d="M8 14.3C3 11 1.2 8.2 1.2 5.6 1.2 3.4 2.9 1.8 4.9 1.8 6.3 1.8 7.4 2.6 8 3.7 8.6 2.6 9.7 1.8 11.1 1.8 13.1 1.8 14.8 3.4 14.8 5.6 14.8 8.2 13 11 8 14.3Z"></path>' // cuore
  ];
  // la forma della squadra i: sul fondo della pagina nel colore della squadra con il bordo;
  // sul fondo colorato della squadra (suColore) piena, nel colore del testo
  function forma(i, cls, suColore) {
    var g = suColore ? '<g fill="var(--cf)">' : '<g fill="' + tc(i) + '" stroke="var(--border)" stroke-width="2" stroke-linejoin="round">';
    return '<svg class="' + cls + '" viewBox="-1 -1 18 18" aria-hidden="true">' + g + FORME[i] + '</g></svg>';
  }
  function giro(r) { var R = p.s.cfg.rounds; return r <= R ? 'Giro ' + r + ' di ' + R : 'Giro extra ' + (r - R); }
  function pill(d, pts) { return DIFF_NOME[d] + (p.s.cfg.diff === 'mista' ? ' · ' + plurale(pts, 'punto', 'punti') : ''); }

  // ---------- suoni ----------
  var ac = null;
  function audio() {
    try {
      if (!ac) {
        var C = window.AudioContext || window.webkitAudioContext;
        if (C) {
          ac = new C();
          // Safari sblocca l'audio solo se dentro un tocco parte un suono: uno muto e brevissimo
          var b = ac.createBufferSource(); b.buffer = ac.createBuffer(1, 1, 22050); b.connect(ac.destination); b.start(0);
        }
      }
      // dopo una ricarica, una chiamata o il telefono in tasca l'audio è «suspended» o, su iPhone, «interrupted»
      if (ac && ac.state !== 'running') ac.resume();
    } catch (e) { ac = null; }
  }
  function tono(f, d, o) {
    o = o || {};
    if (!ac || !pref.sound) return;
    try {
      var t = ac.currentTime + (o.at || 0), osc = ac.createOscillator(), g = ac.createGain();
      osc.type = o.type || 'triangle'; osc.frequency.setValueAtTime(f, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol || 0.15, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc.connect(g); g.connect(ac.destination); osc.start(t); osc.stop(t + d + 0.02);
    } catch (e) { /* niente suono */ }
  }
  var suono = {
    pausa: function () { tono(784, 0.16, { type: 'sine', vol: 0.32 }); tono(523, 0.34, { type: 'sine', vol: 0.32, at: 0.17 }); tono(392, 0.5, { type: 'sine', vol: 0.26, at: 0.36 }); },
    ripresa: function () { tono(392, 0.12, { type: 'sine', vol: 0.3 }); tono(523, 0.12, { type: 'sine', vol: 0.3, at: 0.11 }); tono(784, 0.26, { type: 'sine', vol: 0.32, at: 0.22 }); },
    tic: function () { tono(880, 0.07); },
    preso: function () { tono(988, 0.1, { vol: 0.22, type: 'square' }); tono(1319, 0.18, { vol: 0.22, type: 'square', at: 0.09 }); },
    salto: function () { tono(520, 0.22, { vol: 0.25, to: 200 }); },
    fine: function () {
      [0, 0.32, 0.64].forEach(function (at, i) {
        tono(i < 2 ? 587 : 440, i < 2 ? 0.26 : 0.8, { vol: 0.32, type: 'sawtooth', at: at });
        tono(i < 2 ? 880 : 659, i < 2 ? 0.26 : 0.8, { vol: 0.2, type: 'square', at: at });
      });
    }
  };

  // ---------- schermo sempre acceso durante la partita ----------
  var lock = null, chiedendo = false;
  function schermoAcceso() {
    var serve = p && p.inPartita() && p.s.screen !== 'resume' && document.visibilityState === 'visible';
    if (serve && !lock && !chiedendo && navigator.wakeLock) {
      chiedendo = true;
      navigator.wakeLock.request('screen').then(function (l) {
        chiedendo = false; lock = l;
        l.addEventListener('release', function () { if (lock === l) lock = null; });
        if (!(p.inPartita() && p.s.screen !== 'resume')) { l.release(); }
      }).catch(function () { chiedendo = false; });
    } else if (!serve && lock) { var l = lock; lock = null; l.release().catch(function () {}); }
  }

  // ---------- timer ----------
  function avviaTimer() {
    clearInterval(ui.timer);
    ui.timer = 0;
    if (p.s.screen === 'turn' && !p.s.paused) ui.timer = setInterval(tick, 100);
  }
  function tick() {
    if (p.aggiorna() === 'fine') {
      suono.fine(); clearInterval(ui.timer); ui.timer = 0; ui.prev = null; ui.hk = '';
      salva(); render(); return;
    }
    var left = p.rimasto(), sec = Math.ceil(left / 1000);
    if (left > 0 && left <= 5000 && sec !== ui.lastSec) { ui.lastSec = sec; suono.tic(); }
    render();
  }

  // ---------- azioni ----------
  var azioni = {
    addTeam: function () { if (p.aggiungiSquadra()) ui.added = p.s.teams.length - 1; },
    reroll: function (i) { p.nomeACaso(i); },
    removeTeam: function (i) { p.rimuoviSquadra(i); ui.added = -1; },
    diff: function (v) { p.imposta('diff', v); },
    openSheet: function () { ui.sheet = true; },
    closeSheet: function () { ui.sheet = false; },
    openInfo: function () { ui.info = true; },
    closeInfo: function () { ui.info = false; pref.infoVista = true; },
    stepDown: function (k) { p.passo(k, -1); },
    stepUp: function (k) { p.passo(k, 1); },
    theme: function (v) { pref.theme = v; },
    sound: function () { pref.sound = !pref.sound; if (pref.sound) { audio(); suono.preso(); } },
    startGame: function () { p.iniziaPartita(); ui.sheet = false; ui.exit = false; ui.editing = false; },
    start: function () {
      audio(); p.iniziaTurno();
      ui.k += 1; ui.prev = null; ui.hk = ''; ui.popN = 0; ui.pzAnim = ''; ui.lastSec = null; ui.editing = false; ui.exit = false;
    },
    guess: function () {
      if (ui.busy) return;
      var era = p.s.cur;
      if (!p.indovinato()) return;
      suono.preso();
      ui.prev = { w: era.w, d: era.d, pts: era.pts, k: ui.k, cls: 'up' };
      ui.k += 1; ui.hk = ui.hk === 'a' ? 'b' : 'a'; ui.popN += 1; ui.lastPts = era.pts; ui.pzAnim = '';
      occupato(350);
    },
    skip: function () {
      if (ui.busy) return;
      var era = p.s.cur;
      if (!p.salta()) return;
      suono.salto();
      ui.prev = { w: era.w, d: era.d, pts: era.pts, k: ui.k, cls: 'fall' };
      ui.k += 1; ui.pzAnim = '';
      occupato(300);
    },
    pause: function () {
      audio();
      if (p.s.paused) { if (p.riprendi()) { suono.ripresa(); ui.pzAnim = 'r'; ui.exit = false; } }
      else if (p.pausa()) { suono.pausa(); ui.pzAnim = 'p'; ui.prev = null; ui.hk = ''; }
    },
    toRecap: function () { p.alRiepilogo(); ui.editing = false; },
    toggleEdit: function () { ui.editing = !ui.editing; },
    mark: function (i) { if (ui.editing) p.cambia(i); },
    toFinal: function () { p.allaClassifica(); },
    askExit: function () { ui.exit = true; },
    closeExit: function () { ui.exit = false; },
    toMenu: function () { p.alMenu(); ui.exit = false; ui.editing = false; },
    endNow: function () { p.terminaOra(); ui.exit = false; },
    resume: function () { p.riprendiPartita(); if (p.s.screen === 'turn') { ui.pzAnim = 'p'; ui.prev = null; ui.hk = ''; } },
    newGame: function () { p.nuovaPartita(); ui.added = -1; },
    rematch: function () { p.rivincita(); }
  };
  function occupato(ms) {
    ui.busy = true; clearTimeout(ui.busyT);
    ui.busyT = setTimeout(function () { ui.busy = false; }, rm() ? 0 : ms);
  }

  app.addEventListener('click', function (e) {
    if (pref.sound) audio(); // ogni tocco riattiva l'audio, che il browser sospende da solo
    var el = e.target.closest('[data-a]');
    if (!el || el.disabled || !p) return;
    var a = el.getAttribute('data-a'), v = el.getAttribute('data-v');
    if (!azioni[a]) return;
    if (a !== 'addTeam') ui.added = -1;
    azioni[a](v !== null && /^\d+$/.test(v) ? Number(v) : v);
    dopo();
  });
  app.addEventListener('input', function (e) {
    var el = e.target;
    if (el.matches && el.matches('[data-rename]')) { p.rinomina(Number(el.getAttribute('data-rename')), el.value); salva(); render(); }
  });
  app.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (ui.exit) { ui.exit = false; render(); } else if (ui.sheet) { ui.sheet = false; render(); } else if (ui.info) { azioni.closeInfo(); dopo(); } }
    if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-rename]')) e.target.blur();
  });
  function dopo() { salva(); avviaTimer(); render(); schermoAcceso(); }

  document.addEventListener('visibilitychange', function () {
    if (!p) return;
    if (document.visibilityState === 'visible') { if (p.s.screen === 'turn') tick(); schermoAcceso(); }
    else salva();
  });
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var cambiato = function () { if (p) render(); };
    if (mq.addEventListener) mq.addEventListener('change', cambiato); else if (mq.addListener) mq.addListener(cambiato);
  }
  window.addEventListener('resize', function () { if (p) render(); });

  // ---------- schermate ----------
  function big(testo, azione, opz) {
    opz = opz || {};
    return '<button class="big press' + (opz.sec ? ' sec' : '') + '" data-a="' + azione + '" style="--h: ' + (opz.h || 62) + 'px; --fs: ' + (opz.fs || 22) + 'px">' +
      testo + (opz.sub ? '<small>' + opz.sub + '</small>' : '') + '</button>';
  }
  function exitBtn() { return '<button class="exitbtn" data-a="askExit">' + svg(I.exit, 18, 2.4) + 'Esci</button>'; }
  function logo() { return '<div class="logo">' + svg(I.hook, 30, 2.4) + '<div class="f">Pescaparole</div></div>'; }
  function classifica(cls) {
    return '<div class="rank ' + cls + '">' + p.classifica().map(function (r) {
      return '<div class="rrow' + (r.pos === 1 ? ' first' : '') + '"><div class="p">' + r.pos + '</div>' + forma(r.i, 'dot') +
        '<div class="nm">' + esc(r.nome) + '</div><div class="f">' + r.punti + '</div></div>';
    }).join('') + '</div>';
  }

  function setup() {
    var s = p.s, n = s.teams.length, c = s.cfg;
    var righe = s.teams.map(function (nome, i) {
      return '<div class="team' + (i === ui.added ? ' teamin' : '') + '" data-k="team' + i + '"><label>' + forma(i, 'dot') +
        '<input data-rename="' + i + '" value="' + esc(nome) + '" maxlength="22" autocomplete="off" enterkeyhint="done" aria-label="Nome squadra ' + (i + 1) + '"></label>' +
        '<button class="ico" data-a="reroll" data-v="' + i + '" aria-label="Nome casuale per la squadra ' + (i + 1) + '">' + svg(I.shuffle, 22, 2.2) + '</button>' +
        '<button class="ico" data-a="removeTeam" data-v="' + i + '" aria-label="Rimuovi squadra ' + (i + 1) + '"' + (n <= 2 ? ' disabled' : '') + '>' + svg(I.x, 22, 2.2) + '</button></div>';
    }).join('');
    var salti = p.saltiInfiniti() ? 'salti infiniti' : (c.skips === 0 ? 'nessun salto' : plurale(c.skips, 'salto', 'salti'));
    var riassunto = minuti(c.time) + ' min · ' + salti + ' · ' + plurale(c.rounds, 'giro', 'giri') + ' · tema ' + { auto: 'auto', light: 'chiaro', dark: 'scuro' }[pref.theme];
    return '<div class="screen pg" data-k="scr-setup"><div class="toprow">' + logo() +
      '<button class="ico" data-a="openInfo" aria-label="Come si gioca">' + svg(I.help, 26, 2.2) + '</button></div>' +
      '<div style="flex: 0 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 8px">' +
      '<div class="teams-head"><div class="label">Squadre</div>' +
      (n < 6 ? '<button class="addbtn" data-a="addTeam">' + svg(I.plus, 18, 2.6) + 'Aggiungi</button>' : '<div class="small">massimo 6</div>') + '</div>' +
      '<div class="teams">' + righe + '</div></div>' +
      '<div style="display: flex; flex-direction: column; gap: 8px; flex-shrink: 0">' +
      '<div style="display: flex; justify-content: space-between; align-items: baseline; gap: 10px"><div class="label">Difficoltà</div>' +
      '<div class="small" style="text-align: right">' + (c.diff === 'mista' ? 'facili 1, medie 2, difficili 3 punti' : '') + '</div></div>' +
      '<div class="seg" role="radiogroup" aria-label="Difficoltà">' + DIFF.map(function (o) {
        return '<button role="radio" aria-checked="' + (o[0] === c.diff) + '" data-a="diff" data-v="' + o[0] + '">' + o[1] + '</button>';
      }).join('') + '</div></div>' +
      '<button class="card morebtn" data-a="openSheet"><span><span style="font-weight: 800; font-size: 16px">Altre impostazioni</span>' +
      '<span style="font-size: 14px; font-weight: 600; color: var(--muted)">' + riassunto + '</span></span>' + svg(I.right, 22, 2.6) + '</button>' +
      '<div style="margin-top: auto; flex-shrink: 0">' + big('Inizia partita', 'startGame') + '</div></div>';
  }

  function sheet() {
    var c = p.s.cfg, n = p.s.teams.length;
    var step = function (k, titolo, hint, val, dl, ul) {
      var L = Logica.LIMITI[k];
      return '<div class="row"><div class="txt"><div class="t">' + titolo + '</div><div class="h">' + hint + '</div></div>' +
        '<button class="step" data-a="stepDown" data-v="' + k + '" aria-label="' + dl + '"' + (c[k] <= L.min ? ' disabled' : '') + '>' + svg(I.minus, 20, 2.6) + '</button>' +
        '<div class="stepval f" aria-live="polite">' + val + '</div>' +
        '<button class="step" data-a="stepUp" data-v="' + k + '" aria-label="' + ul + '"' + (c[k] >= L.max ? ' disabled' : '') + '>' + svg(I.plus, 20, 2.6) + '</button></div>';
    };
    return '<button class="veil fadein" data-k="veil-set" data-a="closeSheet" aria-label="Chiudi le impostazioni"></button>' +
      '<div class="sheet sheetin" data-k="sheet-set" role="dialog" aria-modal="true" aria-label="Altre impostazioni"><div class="grab"></div>' +
      '<div class="f" style="font-size: 24px; margin-bottom: 2px">Altre impostazioni</div>' +
      step('time', 'Tempo', 'per turno', '<span aria-label="' + tempoParlato(c.time) + '">' + minuti(c.time) + '</span><small class="unit">min</small>', 'Meno tempo', 'Più tempo') +
      step('skips', 'Salti', 'per turno, non tolgono punti', p.saltiInfiniti() ? '<span aria-label="infiniti">∞</span>' : String(c.skips), 'Meno salti', p.saltiInfiniti() ? 'Più salti' : (c.skips === 5 ? 'Salti infiniti' : 'Più salti')) +
      step('rounds', 'Giri', 'circa ' + p.durataStimata() + ' min con ' + n + ' squadre', String(c.rounds), 'Meno giri', 'Più giri') +
      '<div class="row"><div class="txt"><div class="t">Tema</div></div><div class="seg small3" role="radiogroup" aria-label="Tema">' + TEMI.map(function (o) {
        return '<button role="radio" aria-checked="' + (o[0] === pref.theme) + '" data-a="theme" data-v="' + o[0] + '">' + o[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="row"><div class="txt"><div class="t">Suoni</div><div class="h">parole, pausa, ultimi secondi e fine</div></div>' +
      '<button class="switch" role="switch" aria-checked="' + pref.sound + '" aria-label="Suoni" data-a="sound"><span></span></button></div>' +
      '<div style="margin-top: 10px">' + big('Fatto', 'closeSheet', { h: 56, fs: 20 }) + '</div></div>';
  }

  // La pagina che spiega l'app: si apre dal «?» della prima schermata, e da sola alla prima apertura.
  function infoSheet() {
    var idea = function (t, d) { return '<li><b>' + t + '</b> ' + d + '</li>'; };
    return '<button class="veil fadein" data-k="veil-info" data-a="closeInfo" aria-label="Chiudi"></button>' +
      '<div class="sheet sheetin guida" data-k="sheet-info" role="dialog" aria-modal="true" aria-label="Come si gioca"><div class="grab"></div>' +
      '<div class="f" style="font-size: 26px; line-height: 1.1">Come si gioca</div>' +
      '<div class="infotxt">' +
      '<p>Pescaparole è il supporto per giocare con le parole tutti insieme. Pesca le parole, tiene il tempo, conta i punti e dice a chi tocca. Il resto succede intorno al tavolo.</p>' +
      '<h3>Qualche idea</h3><ul>' +
      idea('A parole:', 'descrivila senza dirla.') +
      idea('Con le mani:', 'mimala, senza parlare.') +
      idea('Con la matita:', 'disegnala su un foglio o su una lavagna.') +
      idea('Con una parola sola:', 'un indizio solo, e la squadra ha un tentativo.') +
      idea('Inventate il vostro:', 'canticchiarla, modellarla con la plastilina, quello che volete.') + '</ul>' +
      '<p>Prima di cominciare, mettetevi d\u2019accordo sulle regole: cosa è vietato, e se vale una parola detta per sbaglio. Si possono anche cambiare a ogni giro.</p>' +
      '<h3>Come funziona l\u2019app</h3><ol>' +
      '<li>Fate da 2 a 6 squadre e scegliete la difficoltà.</li>' +
      '<li>A turno, una persona prende il telefono e pesca una parola.</li>' +
      '<li>Indovinata? Tocca ' + svg(I.check, 16, 3) + ' e ne arriva un\u2019altra. Troppo difficile? Saltala.</li>' +
      '<li>Quando scade il tempo, il telefono passa alla squadra dopo.</li>' +
      '<li>Alla fine dei giri vince chi ha più punti. In caso di pareggio si gioca un giro extra.</li></ol>' +
      '<h3>Da sapere</h3><ul>' +
      '<li>In Mista le parole valgono 1, 2 o 3 punti secondo la difficoltà.</li>' +
      '<li>La pausa ferma il tempo e scarta la parola, perché ormai è già stata vista.</li>' +
      '<li>Se nasce una discussione, a fine turno potete correggere le parole con «Correggi».</li></ul>' +
      '<p>Funziona anche senza connessione e non raccoglie nessun dato: tutto resta sul telefono.</p>' +
      '<p class="firma">Fatto da Alessio Coser · <a href="https://github.com/AlessioCoser/pescaparole" target="_blank" rel="noopener">codice su GitHub</a></p>' +
      '</div>' + big('Ho capito', 'closeInfo', { h: 56, fs: 20 }) + '</div>';
  }

  function exitSheet() {
    var s = p.s;
    var sub = s.screen === 'turn' ? 'Il turno resta in pausa con ' + plurale(Math.ceil(p.rimasto() / 1000), 'secondo', 'secondi') + ' da giocare.'
      : 'Siete al ' + giro(s.round).replace('Giro', 'giro') + '.';
    return '<button class="veil fadein" data-k="veil-exit" data-a="closeExit" aria-label="Continua a giocare"></button>' +
      '<div class="sheet sheetin" data-k="sheet-exit" role="dialog" aria-modal="true" aria-label="Uscire dalla partita?" style="gap: 12px"><div class="grab"></div>' +
      '<div style="display: flex; flex-direction: column; gap: 4px"><div class="f" style="font-size: 26px; line-height: 1.1">Uscire dalla partita?</div>' +
      '<div style="font-size: 15px; font-weight: 600; color: var(--muted)">' + sub + '</div></div>' +
      big('Torna al menu', 'toMenu', { sec: true, h: 66, fs: 21, sub: 'la partita resta salvata, la riprendi quando vuoi' }) +
      big('Termina ora', 'endNow', { h: 66, fs: 21, sub: 'classifica finale con i punti di adesso' }) +
      '<button class="f" data-a="closeExit" style="min-height: 48px; background: transparent; border: none; color: var(--text); font-size: 18px">Continua a giocare</button></div>';
  }

  function ready() {
    var s = p.s, c = s.cfg;
    var salti = p.saltiInfiniti() ? 'Salti infiniti, non tolgono punti.' : c.skips === 0 ? 'Niente salti in questa partita.' : (c.skips === 1 ? '1 salto a disposizione, non toglie punti.' : c.skips + ' salti a disposizione, non tolgono punti.');
    var info = function (ico, t) { return '<div>' + svg(ico, 24, 2.4) + '<span>' + t + '</span></div>'; };
    return '<div class="screen ready wipe" data-k="scr-ready' + s.team + '-' + s.round + '" style="' + colori(s.team) + '">' +
      '<div class="top"><span style="flex: 1">Si parte · ' + giro(s.round) + '</span>' + exitBtn() + '</div>' +
      '<div aria-hidden="true" style="flex: 0 1 56px"></div>' +
      '<div style="display: flex; flex-direction: column; gap: 6px; flex-shrink: 0"><div class="ora">' + forma(s.team, 'fz', true) + 'Ora gioca</div>' +
      '<div class="who f namepop">' + esc(p.nome(s.team)) + '</div></div>' +
      '<div class="info">' + info(I.phone, 'Una persona della squadra prende il telefono. Gli altri non sbirciano.') +
      info(I.check, tempoParlato(c.time).replace(/^./, function (x) { return x.toUpperCase(); }) + ' per far indovinare più parole possibili.') + info(I.skip, salti) + '</div>' +
      '<div style="margin-top: auto; flex-shrink: 0"><button class="go f press" data-a="start">Sono pronto</button></div></div>';
  }

  function cardHtml(w, d, pts, cls, k, extra) {
    return '<div class="wcard card ' + cls + '" data-k="card' + k + '"><div class="eye" aria-hidden="true"></div>' +
      '<div class="pill">' + pill(d, pts) + '</div><div class="word f" style="--ws: ' + misura(w) + 'px">' + esc(w) + '</div>' + (extra || '') + '</div>';
  }
  function misura(w) {
    var lungo = String(w).split(/\s+/).reduce(function (a, x) { return Math.max(a, x.length); }, 1);
    var largo = Math.min(app.clientWidth || 390, 480) - 86;
    return Math.max(26, Math.min(50, Math.floor(largo / (lungo * 0.6))));
  }

  function play() {
    var s = p.s, c = s.cfg, T = c.time * 1000, playing = s.screen === 'turn', paused = playing && s.paused;
    var left = p.rimasto(), secs = Math.ceil(left / 1000), low = left <= 5000, mista = c.diff === 'mista';
    var ok = p.okConte(), pts = p.okPunti();
    var testo = Math.floor(secs / 60) + ':' + (secs % 60 < 10 ? '0' : '') + (secs % 60);
    var numCls = paused ? ' pzblink' : (low && playing ? (secs % 2 ? ' tick-a' : ' tick-b') : '');
    var pzOk = p.pausaPossibile();
    var pzLbl = paused ? 'Riprendi' : (pzOk ? 'Metti in pausa' : 'Pausa già usata in questo turno');
    var timer = playing
      ? '<div role="timer" aria-label="Tempo rimasto: ' + secs + ' secondi" class="num f' + (low ? ' low' : '') + numCls + '" data-k="num">' + testo + '</div>' +
        '<button class="pz press" data-k="pz" data-a="pause" aria-label="' + pzLbl + '"' + (!pzOk && !paused ? ' disabled' : '') + '>' +
        (paused ? PLAY : svg(I.pause, 20, 3.2)) + '</button>'
      : '<div role="timer" class="num stop f stampT" data-k="stop">STOP!</div>';

    // la carta: nascosta in pausa (si gira), animata quando entra
    var flip = ui.pzAnim === 'p' ? 'flo' : (ui.pzAnim === 'r' ? 'fli' : 'cardin');
    if (rm() && paused) flip = 'gone';
    var tardi = s.screen === 'timeup' ? '<div class="late latein">Questa non conta: tempo scaduto</div>' : '';
    var card = s.cur ? cardHtml(s.cur.w, s.cur.d, s.cur.pts, flip, ui.k, tardi) : '';
    var mostraPausa = playing && (paused || (ui.pzAnim === 'r' && !rm()));
    var pausa = mostraPausa ? '<div class="pcard ' + (ui.pzAnim === 'r' ? 'flo' : 'fli') + '" data-k="pcard" role="status"><div class="eye" aria-hidden="true"></div>' +
      svg(I.pause, 44, 3) + '<div class="f">Gioco in pausa</div><div class="s">Il tempo è fermo</div></div>' : '';
    var prev = ui.prev && playing ? cardHtml(ui.prev.w, ui.prev.d, ui.prev.pts, 'prev ' + ui.prev.cls, ui.prev.k) : '';
    var hk = ui.hk && playing ? ui.hk : '';
    var hookPath = 'M0 0 L0 40 A12 12 0 0 1 -24 40 L-24 20 L-16 29';
    var hookSvg = function (cls, dash) {
      return '<svg width="50" height="68" viewBox="-34 -8 50 68" fill="none" stroke="var(--text)" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" style="left: -34px; top: -8px">' +
        '<path class="' + cls + '" d="' + hookPath + '" pathLength="100" style="stroke-dasharray: ' + dash + '"></path></svg>';
    };

    var bottoni;
    if (paused) {
      bottoni = '<div class="pzbtn" data-k="b-pause"><button class="btn row2 press" data-a="askExit">' + svg(I.exit, 20, 2.6) + 'Esci</button>' +
        '<button class="btn main press" data-a="pause" style="font-size: 21px">' + PLAY + 'Riprendi</button></div>';
    } else if (playing) {
      var inf = p.saltiInfiniti(), nessuno = !inf && s.skips === 0;
      bottoni = '<div data-k="b-live"><button class="btn press" data-a="skip"' + (nessuno ? ' disabled' : '') + '>Salta<small>' +
        (inf ? 'infiniti' : nessuno ? 'finiti' : s.skips + (s.skips === 1 ? ' rimasto' : ' rimasti')) + '</small></button>' +
        '<button class="btn main press" data-a="guess">' + svg(I.check, 24, 2.8) + 'Indovinato</button></div>';
    } else {
      bottoni = '<div class="ghost btnout" data-k="b-ghost" aria-hidden="true"><div></div><div></div></div>' +
        '<button class="torecap f press contin" data-k="b-recap" data-a="toRecap">Vai al riepilogo</button>';
    }
    var cnt = ui.popN % 2 ? 'a' : 'b';
    return '<div class="screen turn pg" data-k="scr-play">' +
      '<div class="head"><div class="chip" style="' + colori(s.team) + '">' + forma(s.team, 'd', true) + '<span>' + esc(p.nome(s.team)) + '</span></div>' +
      '<div class="round">' + giro(s.round) + '</div></div>' +
      '<div class="timebox"><div class="timerow"><div class="timeleft">' + timer + '</div>' +
      '<div class="count"><span class="pop f' + (ui.popN ? ' pop-' + cnt : '') + '" aria-hidden="true">+' + ui.lastPts + '</span>' +
      '<span class="n f' + (ui.popN ? ' bump-' + cnt : '') + '">' + (mista ? pts : ok) + '</span>' + (mista ? 'punti' : 'indovinate') + '</div></div>' +
      '<div class="bar' + (low ? ' low' : '') + (low && playing && !paused ? ' pulse' : '') + '"><div style="width: ' + (left / T * 100).toFixed(1) + '%"></div></div></div>' +
      '<div class="stage"><div class="clip"><div>' +
      '<div class="hook back' + (hk ? ' hk-' + hk : '') + '" aria-hidden="true">' + hookSvg(hk ? 'bk-' + hk : '', '0 100 100') + '</div>' +
      card + pausa + prev +
      '<div class="line' + (hk ? ' ln-' + hk : '') + '" aria-hidden="true"><svg width="6" height="600" viewBox="-3 -600 6 600" style="left: -3px; top: -600px"><path d="M0 -600 L0 0" stroke="var(--text)" stroke-width="4.5"></path></svg></div>' +
      '<div class="hook front' + (hk ? ' hk-' + hk : '') + '" aria-hidden="true">' + hookSvg(hk ? 'fr-' + hk : '', '100 100') +
      '<svg width="12" height="12" viewBox="-6 -6 12 12" style="left: -6px; top: -6px"><circle cx="0" cy="0" r="3.5" fill="var(--bg)" stroke="var(--text)" stroke-width="2.5"></circle></svg></div>' +
      '</div></div></div>' +
      '<div class="btns">' + bottoni + '</div></div>';
  }

  function recap() {
    var s = p.s, n = s.teams.length, last = p.ultimo(), spareggio = p.spareggio(), nx = p.prossima();
    var righe = s.words.map(function (x, i) {
      var m = MOTIVO[x.why] || MOTIVO.manual, segno;
      if (!ui.editing) {
        segno = x.ok ? '<div class="mark" role="img" aria-label="indovinata">' + svg(I.check, 15, 3) + '</div>'
          : '<div class="mark ko" role="img" aria-label="' + m[0] + '">' + svg(m[1], 15, 2.6) + '</div>';
      } else {
        segno = x.ok ? '<button class="markbtn" data-a="mark" data-v="' + i + '" aria-label="' + esc(x.w) + ': segna come non indovinata">' + svg(I.check, 20, 2.8) + '</button>'
          : '<button class="markbtn ko" data-a="mark" data-v="' + i + '" aria-label="' + esc(x.w) + ', ' + m[0].toLowerCase() + ': segna come indovinata">' + svg(m[1], 20, 2.6) + '</button>';
      }
      return '<div class="wrow rowin' + (x.ok ? '' : ' ko') + '" data-k="w' + i + '" style="animation-delay: ' + (i * 60) + 'ms"><div class="w">' + esc(x.w) + '</div>' + segno + '</div>';
    }).join('');
    var nome = last ? 'Partita finita!' : p.nome(nx.team);
    var stile = last ? '--c: var(--sec); --cf: var(--ons)' : colori(nx.team);
    var kicker = last ? 'Ultimo turno giocato' : (spareggio ? 'Pareggio! Giro extra · passa il telefono a' : 'Passa il telefono a');
    return '<div class="screen recap pg" data-k="scr-recap">' +
      '<div class="top"><div class="f">Fine turno</div><div class="round">' + giro(s.round) + '</div>' + exitBtn() + '</div>' +
      '<div class="card rbox"><div class="rhead">' + forma(s.team, 'dot') + '<div class="nm">' + esc(p.nome(s.team)) + '</div>' +
      '<div class="f">+' + p.okPunti() + '</div></div>' +
      '<div class="list' + (s.words.length > 4 ? ' long' : '') + '">' + (righe || '<div class="wrow"><div class="w" style="color: var(--muted)">Nessuna parola in questo turno</div></div>') + '</div></div>' +
      (s.words.length ? '<div class="fix"><div class="small" style="font-size: 14px">' + (ui.editing ? 'Tocca un\u2019icona per cambiarla' : 'Una parola è sbagliata?') + '</div>' +
        '<button class="f press" data-a="toggleEdit" aria-pressed="' + ui.editing + '">' + (ui.editing ? 'Fatto' : 'Correggi') + '</button></div>' : '') +
      // la classifica prende lo spazio che avanza: una colonna se ci sta, se no due (lo decide il CSS)
      '<div class="rankbox"><div class="label" style="margin-bottom: 2px">Classifica</div><div class="rankfit r' + n + '">' + classifica('fit') + '</div></div>' +
      '<div class="next" style="' + stile + '"><div style="display: flex; flex-direction: column; gap: 2px"><div class="k">' + kicker + '</div>' +
      '<div class="nx">' + (last ? '' : forma(nx.team, 'fz', true)) + '<div class="f">' + esc(nome) + '</div></div></div>' +
      '<button class="f press" data-a="' + (last ? 'toFinal' : 'start') + '">' + (last ? 'Vedi la classifica' : 'Sono pronto') + '</button></div></div>';
  }

  function resume() {
    var s = p.s, nx = p.prossima(), sub;
    if (s.back === 'turn') sub = giro(s.round) + ' · turno di ' + p.nome(s.team) + ' in pausa';
    else if (s.back === 'recap') sub = p.ultimo() ? 'Ultimo turno giocato, manca la classifica' : giro(nx.round) + ' · tocca a ' + p.nome(nx.team);
    else sub = giro(s.round) + ' · tocca a ' + p.nome(s.team);
    return '<div class="screen resume pg" data-k="scr-resume">' + logo() +
      '<div style="font-size: 17px; font-weight: 700; color: var(--muted); margin-top: 10px; flex-shrink: 0">Bentornati a tavola.</div>' +
      '<div class="card rcard"><div style="display: flex; flex-direction: column; gap: 4px"><div class="f">Partita in corso</div>' +
      '<div style="font-size: 16px; font-weight: 600; color: var(--muted)">' + esc(sub) + '</div></div>' + classifica('col') + '</div>' +
      '<div class="bottom">' + big('Riprendi la partita', 'resume') + big('Nuova partita', 'newGame', { sec: true, h: 56, fs: 19 }) +
      '<div class="small" style="text-align: center">Con «Nuova partita» quella in corso si cancella.</div></div></div>';
  }

  function final() {
    var s = p.s, c = p.classifica(), R = s.cfg.rounds;
    var lead = c[0], second = c[1], pari = c.length > 1 && c[1].punti === lead.punti;
    var sub = s.early ? (pari ? 'Pari a ' + lead.punti + ', ' : lead.punti + ' a ' + second.punti + ', ') + 'finita al ' + giro(s.round).replace('Giro', 'giro')
      : lead.punti + ' a ' + second.punti + ', dopo ' + R + ' giri' + (s.round > R ? ' e ' + plurale(s.round - R, 'extra', 'extra') : '');
    return '<div class="screen final pg" data-k="scr-final"><div class="spacer" aria-hidden="true"></div>' +
      '<div class="win"><div class="trophybox trophy" style="' + (pari ? '--c: var(--sec); --cf: var(--ons)' : colori(lead.i)) + '">' + svg(I.trophy, 48, 2) + '</div>' +
      '<div class="k">' + (pari ? 'Partita finita' : 'Partita finita · vittoria per') + '</div>' +
      '<div class="f namepop">' + (pari ? 'Pareggio!' : esc(lead.nome)) + '</div><div class="s">' + sub + '</div></div>' +
      '<div class="card fcard">' + classifica('col') + '</div>' +
      '<div class="bottom">' + big('Rivincita', 'rematch', { h: 64, fs: 21, sub: 'stesse squadre e impostazioni' }) + big('Nuova partita', 'newGame', { sec: true, h: 56, fs: 19 }) + '</div></div>';
  }

  // ---------- disegno ----------
  function tema() {
    var scuro = pref.theme === 'dark' || (pref.theme === 'auto' && !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches));
    var root = document.documentElement;
    root.className = (scuro ? 'dark' : 'light') + (suComputer ? ' finestra' : '');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', scuro ? '#1E1C45' : '#FFF1D6');
  }

  function render() {
    tema();
    var s = p.s, html;
    switch (s.screen) {
      case 'ready': html = ready(); break;
      case 'turn': case 'timeup': html = play(); break;
      case 'recap': html = recap(); break;
      case 'resume': html = resume(); break;
      case 'final': html = final(); break;
      default: html = setup();
    }
    if (s.screen === 'setup' && ui.sheet) html += sheet();
    if (s.screen === 'setup' && ui.info) html += infoSheet();
    if (ui.exit && p.uscitaPossibile()) html += exitSheet();
    var phone = app.firstElementChild;
    if (!phone || !phone.classList.contains('phone')) { app.innerHTML = '<main class="phone" aria-live="off"></main>'; phone = app.firstElementChild; }
    morph(phone, html);
  }

  // ---------- avvio ----------
  function avvia(parole) {
    p = new Logica.Partita(parole, { stato: leggi(CHIAVI.partita), usate: leggi(CHIAVI.usate) });
    if (p.s.screen === 'turn' && p.s.paused) ui.pzAnim = 'p';
    if (p.s.screen === 'turn' && !p.s.paused && p.aggiorna() === 'fine') salva();
    if (!pref.infoVista && p.s.screen === 'setup') ui.info = true; // la prima volta la spiegazione si apre da sola
    avviaTimer(); render(); schermoAcceso();
  }

  // App installata su un computer (con mouse o trackpad: mai su telefoni e tablet). A ogni apertura la finestra
  // prende la misura di un telefono (430×932), senza uscire dallo schermo; poi si può ridimensionare.
  // Chrome ed Edge lo permettono, gli altri lo ignorano. La classe «finestra» toglie la cornice del telefono.
  var TELEFONO = { w: 430, h: 932 };
  var suComputer = !!window.matchMedia && matchMedia('(pointer: fine)').matches &&
    ['standalone', 'window-controls-overlay', 'minimal-ui'].some(function (m) { return matchMedia('(display-mode: ' + m + ')').matches; });
  function finestraTelefono() {
    if (!suComputer || typeof window.resizeTo !== 'function') return;
    var dx = Math.max(0, window.outerWidth - window.innerWidth), dy = Math.max(0, window.outerHeight - window.innerHeight);
    var h = Math.min(TELEFONO.h + dy, screen.availHeight || Infinity), w = Math.min(TELEFONO.w + dx, screen.availWidth || Infinity);
    try { window.resizeTo(w, h); } catch (e) { /* il browser non lo permette: resta com'è */ }
  }
  finestraTelefono();

  fetch('parole.json').then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(function (d) { avvia(d.parole); }).catch(function () {
    app.innerHTML = '<main class="phone"><div class="screen"><div class="logo">' + svg(I.hook, 30, 2.4) + '<div class="f">Pescaparole</div></div>' +
      '<p style="font-size: 18px; font-weight: 700">Non riesco a caricare le parole. Controlla la connessione e ricarica la pagina.</p></div></main>';
  });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
