/* Pescaparole – logica di gioco, senza DOM. Funziona nel browser (window.Logica) e in Node (require). */
(function (root) {
  'use strict';

  // Nomi casuali delle squadre: un nome (plurale, con l'articolo) + un aggettivo che concorda.
  // Gli aggettivi con due forme sono scritti «maschile/femminile»; il genere si ricava dall'articolo.
  var NOMI = (
    'I Tortellini|Gli Zucchini|I Mandarini|I Cannoli|I Funghetti|I Carciofi|I Ravanelli|I Gamberetti|I Pomodori|' +
    'I Fagioli|I Piselli|I Limoni|I Meloni|I Mirtilli|I Biscotti|I Grissini|I Panini|I Bignè|I Babà|I Cornetti|' +
    'Gli Gnocchi|I Ravioli|I Bomboloni|Le Acciughe|Le Melanzane|Le Sardine|Le Olive|Le Frittelle|Le Castagne|' +
    'Le Ciambelle|Le Patatine|Le Polpette|Le Lasagne|Le Cipolle|Le Carote|Le Patate|Le Pesche|Le Ciliegie|' +
    'Le Fragole|Le Banane|Le Noci|Le Focacce|Le Piadine|Le Meringhe|Le Crostate|Le Salsicce|Le Cozze|I Ricci|' +
    'I Gufi|I Pinguini|I Criceti|I Furetti|I Pulcini|I Canguri|I Bradipi|I Castori|I Delfini|I Polpi|I Granchi|' +
    'Gli Orsetti|I Leprotti|Le Lumache|Le Galline|Le Oche|Le Papere|Le Volpi|Le Talpe|Le Api|Le Formiche|' +
    'Le Farfalle|Le Giraffe|Le Zebre|Le Foche|Le Lontre|Le Marmotte|Le Lucciole|Le Mucche|I Mestoli|I Cucchiai|' +
    'I Pentoloni|I Taglieri|I Frullini|I Tostapane|I Cavatappi|I Fornelli|I Piattini|Le Padelle|Le Pentole|' +
    'Le Forchette|Le Teiere|Le Moke|Le Tazzine|Le Grattugie|Le Presine|Le Caraffe|Le Scodelle|Le Ciotole|' +
    'Le Spatole|Le Fruste|Le Posate'
  ).split('|');
  var AGGETTIVI = (
    'Pazzi/Pazze|Matti/Matte|Affamati/Affamate|Scatenati/Scatenate|Dorati/Dorate|Arrabbiati/Arrabbiate|' +
    'Fritti/Fritte|Volanti|Ribelli|Turbo|Veloci|Felici|Giganti|Furbi/Furbe|Golosi/Golose|Croccanti|Piccanti|' +
    'Fumanti|Bollenti|Ruggenti|Danzanti|Selvaggi/Selvagge|Spaziali|Atomici/Atomiche|Magici/Magiche|Mitici/Mitiche|' +
    'Lampo|Ninja|Testardi/Testarde|Infuocati/Infuocate|Ballerini/Ballerine|Allegri/Allegre|Sorridenti|Indomabili|' +
    'Stellari|Tonanti|Sfrenati/Sfrenate|Scattanti|Rombanti|Feroci|Audaci|Astuti/Astute|Saggi/Sagge|Agili|' +
    'Sbadati/Sbadate|Distratti/Distratte|Svegli/Sveglie|Assonnati/Assonnate|Birichini/Birichine|Monelli/Monelle|' +
    'Furiosi/Furiose|Reali|Imperiali|Rapidi/Rapide|Ruspanti|Glassati/Glassate|Ripieni/Ripiene|Gratinati/Gratinate|' +
    'Speziati/Speziate|Zuccherati/Zuccherate|Rock|Disco|Elettrici/Elettriche|Gentili|Tenaci|Invisibili|Brillanti|' +
    'Rumorosi/Rumorose|Pigri/Pigre|Coraggiosi/Coraggiose|Instancabili|Supersonici/Supersoniche|' +
    'Fortunati/Fortunate|Leggendari/Leggendarie|Vincenti|Volenterosi/Volenterose|Spumeggianti|Saltellanti|' +
    'Galattici/Galattiche|Rotanti'
  ).split('|');
  var MAX_NOME_CASUALE = 20; // per non tagliare il nome sul chip e su «Passa il telefono»
  var LIVELLI = ['facile', 'media', 'difficile'];
  var PUNTI_MISTA = { facile: 1, media: 2, difficile: 3 };
  var LIMITI = {
    time: { min: 30, max: 300, step: 30 },
    skips: { min: 0, max: 6, step: 1 }, // 6 = infiniti
    rounds: { min: 1, max: 21, step: 1 }
  };
  var MAX_SQUADRE = 6, MIN_SQUADRE = 2, MAX_NOME = 22;
  var SALTI_INFINITI = 6; // l'ultimo passo del selettore dei salti
  var IN_PARTITA = ['ready', 'turn', 'timeup', 'recap', 'resume'];

  function clona(o) { return JSON.parse(JSON.stringify(o)); }

  /**
   * parole: { facile: [...], media: [...], difficile: [...] }
   * opz.now(), opz.random(): iniettabili nei test.
   * opz.stato: stato salvato da riprendere. opz.usate: parole già uscite, per livello.
   */
  function Partita(parole, opz) {
    opz = opz || {};
    this.parole = parole;
    this.now = opz.now || function () { return Date.now(); };
    this.random = opz.random || Math.random;
    this.usate = { facile: [], media: [], difficile: [] };
    if (opz.usate) LIVELLI.forEach(function (l) { if (Array.isArray(opz.usate[l])) this.usate[l] = opz.usate[l].slice(); }, this);
    this.s = opz.stato && valido(opz.stato) ? clona(opz.stato) : this.iniziale();
    // una partita salvata con una versione precedente può avere valori fuori dai limiti di oggi (es. 70 s)
    Object.keys(LIMITI).forEach(function (k) { this.imposta(k, this.s.cfg[k]); }, this);
  }

  function valido(s) {
    return s && s.v === 1 && Array.isArray(s.teams) && s.teams.length >= MIN_SQUADRE && s.cfg && typeof s.screen === 'string';
  }

  function paroleDi(t) { return String(t).toLowerCase().split(/\s+/).filter(Boolean); }
  function compatta(t) { return String(t).toLowerCase().replace(/\s+/g, ''); }
  function forma(aggettivo, femminile) { var f = aggettivo.split('/'); return femminile && f[1] ? f[1] : f[0]; }

  var P = Partita.prototype;

  P.iniziale = function () {
    var a = this.nomeCasuale([]), b = this.nomeCasuale([a]);
    return { v: 1, screen: 'setup', back: '', teams: [a, b], cfg: { diff: 'media', time: 60, skips: 2, rounds: 11 },
      team: 0, round: 1, scores: [0, 0], words: [], cur: null, end: 0, left: 0, paused: false, pzUsed: false,
      skips: 2, early: false };
  };

  P.stato = function () { return clona(this.s); };

  // ---------- squadre e impostazioni ----------
  // Un nome nuovo, diverso da quelli presi: né il nome né l'aggettivo devono comparire già in un'altra
  // squadra, anche scritta a mano. Il confronto ignora maiuscole e spazi.
  P.nomeCasuale = function (presi) {
    var usate = {}, interi = {};
    presi.forEach(function (t) {
      paroleDi(t).forEach(function (w) { usate[w] = true; });
      interi[compatta(t)] = true;
    });
    var libera = function (t) { return paroleDi(t).every(function (w) { return !usate[w]; }); };
    var nomi = NOMI.filter(function (n) { return libera(n.slice(n.indexOf(' ') + 1)); });
    while (nomi.length) {
      var n = nomi.splice(Math.floor(this.random() * nomi.length), 1)[0];
      var f = /^le /i.test(n);
      var adatti = AGGETTIVI.filter(function (a) {
        var t = n + ' ' + forma(a, f);
        return a.split('/').every(libera) && t.length <= MAX_NOME_CASUALE && !interi[compatta(t)];
      });
      if (adatti.length) return n + ' ' + forma(adatti[Math.floor(this.random() * adatti.length)], f);
    }
    return 'Squadra ' + (presi.length + 1);
  };
  P.nome = function (i) { var t = String(this.s.teams[i] || '').trim(); return t || 'Squadra ' + (i + 1); };
  P.rinomina = function (i, nome) { this.s.teams[i] = String(nome).slice(0, MAX_NOME); };
  P.nomeACaso = function (i) { var altri = this.s.teams.filter(function (_, j) { return j !== i; }); this.s.teams[i] = this.nomeCasuale(altri.concat([this.s.teams[i]])); };
  P.aggiungiSquadra = function () {
    if (this.s.teams.length >= MAX_SQUADRE) return false;
    this.s.teams.push(this.nomeCasuale(this.s.teams));
    return true;
  };
  P.rimuoviSquadra = function (i) {
    if (this.s.teams.length <= MIN_SQUADRE) return false;
    this.s.teams.splice(i, 1);
    return true;
  };
  P.imposta = function (chiave, valore) {
    if (chiave === 'diff') {
      if (LIVELLI.concat(['mista']).indexOf(valore) >= 0) this.s.cfg.diff = valore;
      return;
    }
    var L = LIMITI[chiave];
    if (!L) return;
    var v = Math.round(Number(valore));
    if (isNaN(v)) return;
    v = L.min + Math.round((v - L.min) / L.step) * L.step; // sempre sulla griglia dei passi
    this.s.cfg[chiave] = Math.min(L.max, Math.max(L.min, v));
  };
  P.saltiInfiniti = function () { return this.s.cfg.skips === SALTI_INFINITI; };
  // una pausa per turno, perché non diventi un salto di nascosto; con i salti infiniti non serve limitarla
  P.pausaPossibile = function () { return !this.s.pzUsed || this.saltiInfiniti(); };
  P.passo = function (chiave, verso) { this.imposta(chiave, this.s.cfg[chiave] + verso * LIMITI[chiave].step); };
  P.durataStimata = function () {
    var c = this.s.cfg;
    return Math.max(1, Math.round(c.rounds * this.s.teams.length * (c.time + 30) / 60));
  };

  // ---------- parole ----------
  P.pesca = function () {
    var dif = this.s.cfg.diff, livelli = dif === 'mista' ? LIVELLI : [dif], self = this;
    var liberi = function () {
      var out = [];
      livelli.forEach(function (l) {
        var usate = {};
        self.usate[l].forEach(function (w) { usate[w] = 1; });
        (self.parole[l] || []).forEach(function (w) { if (!usate[w]) out.push([w, l]); });
      });
      return out;
    }();
    if (!liberi.length) { // finite tutte: si ricomincia da capo
      livelli.forEach(function (l) { self.usate[l] = []; });
      livelli.forEach(function (l) { (self.parole[l] || []).forEach(function (w) { liberi.push([w, l]); }); });
    }
    if (!liberi.length) return { w: '…', d: livelli[0], pts: 1 };
    var p = liberi[Math.floor(this.random() * liberi.length)];
    this.usate[p[1]].push(p[0]);
    return { w: p[0], d: p[1], pts: dif === 'mista' ? PUNTI_MISTA[p[1]] : 1 };
  };

  // ---------- punteggi ----------
  P.okConte = function () { return this.s.words.filter(function (x) { return x.ok; }).length; };
  P.okPunti = function () { return this.s.words.reduce(function (a, x) { return a + (x.ok ? x.pts : 0); }, 0); };
  P.inSospeso = function () { var sc = this.s.screen === 'resume' ? this.s.back : this.s.screen; return sc === 'recap' || sc === 'turn' || sc === 'timeup'; };
  P.totali = function () {
    var s = this.s, add = this.inSospeso() ? this.okPunti() : 0;
    return s.scores.map(function (v, i) { return v + (i === s.team ? add : 0); });
  };
  P.leaderUnico = function (t) { var mx = Math.max.apply(null, t); return t.filter(function (v) { return v === mx; }).length === 1; };
  P.ultimoGiroFinito = function () { var s = this.s; return s.team === s.teams.length - 1 && s.round >= s.cfg.rounds; };
  P.ultimo = function () { return this.ultimoGiroFinito() && this.leaderUnico(this.totali()); };
  P.spareggio = function () { return this.ultimoGiroFinito() && !this.ultimo(); };
  P.classifica = function () {
    var t = this.totali(), self = this;
    var ordine = t.map(function (_, i) { return i; }).sort(function (a, b) { return t[b] - t[a] || a - b; });
    var out = [];
    ordine.forEach(function (i, k) {
      var pos = k > 0 && t[i] === t[ordine[k - 1]] ? out[k - 1].pos : k + 1;
      out.push({ i: i, pos: pos, nome: self.nome(i), punti: t[i] });
    });
    return out;
  };
  P.prossima = function () { var s = this.s, n = s.teams.length, t = (s.team + 1) % n; return { team: t, round: t === 0 ? s.round + 1 : s.round }; };

  // ---------- flusso ----------
  P.inPartita = function () { return IN_PARTITA.indexOf(this.s.screen) >= 0; };

  P.iniziaPartita = function () {
    var s = this.s;
    s.screen = 'ready'; s.back = ''; s.scores = s.teams.map(function () { return 0; });
    s.team = 0; s.round = 1; s.words = []; s.cur = null; s.early = false; s.paused = false; s.pzUsed = false;
  };
  P.rivincita = P.iniziaPartita;
  P.nuovaPartita = function () { var s = this.s; s.screen = 'setup'; s.back = ''; s.words = []; s.cur = null; s.early = false; s.paused = false; };

  // dal "Si parte" o dal riepilogo: parte il turno (dal riepilogo, prima si registrano i punti)
  P.iniziaTurno = function () {
    var s = this.s;
    if (s.screen === 'recap') {
      s.scores[s.team] += this.okPunti();
      var nx = this.prossima(); s.team = nx.team; s.round = nx.round;
    } else if (s.screen !== 'ready') return;
    s.screen = 'turn'; s.words = []; s.cur = this.pesca();
    s.end = this.now() + s.cfg.time * 1000; s.left = s.cfg.time * 1000;
    s.skips = s.cfg.skips; s.paused = false; s.pzUsed = false;
  };

  P.rimasto = function () {
    var s = this.s;
    if (s.screen === 'timeup') return 0;
    if (s.screen !== 'turn' && !(s.screen === 'resume' && s.back === 'turn')) return s.cfg.time * 1000;
    return Math.min(s.cfg.time * 1000, s.paused ? s.left : Math.max(0, s.end - this.now()));
  };

  // da chiamare spesso durante il turno: 'fine' quando il tempo scade
  P.aggiorna = function () {
    var s = this.s;
    if (s.screen !== 'turn' || s.paused) return null;
    var T = s.cfg.time * 1000, left = Math.max(0, s.end - this.now());
    if (left > T) { s.end = this.now() + T; left = T; } // orologio del telefono tornato indietro
    s.left = left;
    if (left > 0) return null;
    s.words.push({ w: s.cur.w, ok: false, why: 'time', pts: s.cur.pts });
    s.screen = 'timeup';
    return 'fine';
  };

  P.indovinato = function () {
    var s = this.s;
    if (s.screen !== 'turn' || s.paused || this.aggiorna()) return false;
    s.words.push({ w: s.cur.w, ok: true, why: '', pts: s.cur.pts });
    s.cur = this.pesca();
    return true;
  };

  P.salta = function () {
    var s = this.s;
    var infiniti = this.saltiInfiniti();
    if (s.screen !== 'turn' || s.paused || (!infiniti && s.skips <= 0) || this.aggiorna()) return false;
    s.words.push({ w: s.cur.w, ok: false, why: 'skip', pts: s.cur.pts });
    if (!infiniti) s.skips -= 1;
    s.cur = this.pesca();
    return true;
  };

  P.pausa = function () {
    var s = this.s;
    if (s.screen !== 'turn' || s.paused || !this.pausaPossibile() || this.aggiorna()) return false;
    s.left = this.rimasto(); s.paused = true; s.pzUsed = true;
    // la carta in corso si scarta: durante la pausa tutti la vedono, quindi non vale più.
    // Resta in s.cur finché la carta non si è girata; alla ripresa ne arriva una nuova.
    s.words.push({ w: s.cur.w, ok: false, why: 'pause', pts: s.cur.pts });
    return true;
  };
  P.riprendi = function () {
    var s = this.s;
    if (s.screen !== 'turn' || !s.paused) return false;
    s.end = this.now() + s.left; s.paused = false;
    s.cur = this.pesca();
    return true;
  };

  P.alRiepilogo = function () { if (this.s.screen === 'timeup') this.s.screen = 'recap'; };
  P.cambia = function (i) {
    var x = this.s.words[i];
    if (!x || this.s.screen !== 'recap') return;
    x.ok = !x.ok; if (!x.why) x.why = 'manual';
  };

  P.registra = function () { var s = this.s; if (this.inSospeso()) s.scores[s.team] += this.okPunti(); s.words = []; };
  P.allaClassifica = function () { this.registra(); this.s.screen = 'final'; this.s.early = false; this.s.back = ''; };
  P.terminaOra = function () {
    var s = this.s;
    if (!this.uscitaPossibile() && s.screen !== 'resume') return;
    this.registra(); s.screen = 'final'; s.early = true; s.back = ''; s.paused = false;
  };
  P.uscitaPossibile = function () { var s = this.s; return s.screen === 'ready' || s.screen === 'recap' || (s.screen === 'turn' && s.paused); };
  P.alMenu = function () {
    var s = this.s;
    if (!this.uscitaPossibile()) return;
    s.back = s.screen; s.screen = 'resume';
  };
  P.riprendiPartita = function () { var s = this.s; if (s.screen !== 'resume') return; s.screen = s.back || 'ready'; s.back = ''; };

  var Logica = { Partita: Partita, NOMI: NOMI, AGGETTIVI: AGGETTIVI, MAX_NOME_CASUALE: MAX_NOME_CASUALE, LIVELLI: LIVELLI, LIMITI: LIMITI, MAX_SQUADRE: MAX_SQUADRE, MIN_SQUADRE: MIN_SQUADRE, MAX_NOME: MAX_NOME, SALTI_INFINITI: SALTI_INFINITI };
  if (typeof module === 'object' && module.exports) module.exports = Logica;
  else root.Logica = Logica;
})(this);
