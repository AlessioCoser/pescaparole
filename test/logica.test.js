'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Partita, NOMI, AGGETTIVI, MAX_NOME, MAX_NOME_CASUALE } = require('../js/logica.js');

const PAROLE = {
  facile: ['cane', 'gatto', 'mela', 'sedia'],
  media: ['vacanza', 'vulcano', 'trasloco'],
  difficile: ['nostalgia', 'ironia']
};

function nuova(opz) {
  const orologio = { t: 1000000 };
  const p = new Partita(PAROLE, Object.assign({ now: () => orologio.t }, opz));
  return { p, orologio };
}

test('impostazioni iniziali', () => {
  const { p } = nuova();
  assert.equal(p.s.screen, 'setup');
  assert.equal(p.s.teams.length, 2);
  assert.notEqual(p.s.teams[0], p.s.teams[1]);
  assert.ok(NOMI.some((n) => p.s.teams[0].startsWith(n + ' ')), 'nome + aggettivo');
  assert.deepEqual(p.s.cfg, { diff: 'media', time: 60, skips: 2, rounds: 11 });
});

test('squadre: da 2 a 6, nomi casuali diversi, nome tagliato a 22', () => {
  const { p } = nuova();
  for (let i = 0; i < 10; i++) p.aggiungiSquadra();
  assert.equal(p.s.teams.length, 6);
  assert.equal(new Set(p.s.teams).size, 6);
  assert.equal(p.aggiungiSquadra(), false);
  for (let i = 0; i < 10; i++) p.rimuoviSquadra(0);
  assert.equal(p.s.teams.length, 2);
  p.rinomina(0, 'x'.repeat(40));
  assert.equal(p.s.teams[0].length, MAX_NOME);
  p.rinomina(1, '   ');
  assert.equal(p.nome(1), 'Squadra 2');
  const prima = p.s.teams[0];
  p.nomeACaso(0);
  assert.notEqual(p.s.teams[0], prima);
  assert.notEqual(p.s.teams[0], p.s.teams[1]);
});

test('impostazioni: limiti di tempo, salti e giri', () => {
  const { p } = nuova();
  for (let i = 0; i < 20; i++) p.passo('time', -1);
  assert.equal(p.s.cfg.time, 30);
  for (let i = 0; i < 20; i++) p.passo('time', 1);
  assert.equal(p.s.cfg.time, 300);
  p.imposta('time', 100); assert.equal(p.s.cfg.time, 90, 'il tempo va a passi di 30 secondi');
  p.imposta('time', 80); assert.equal(p.s.cfg.time, 90);
  p.imposta('skips', 9); assert.equal(p.s.cfg.skips, 6, 'il massimo è infiniti');
  p.imposta('skips', -1); assert.equal(p.s.cfg.skips, 0);
  p.imposta('rounds', 50); assert.equal(p.s.cfg.rounds, 21);
  p.imposta('rounds', 0); assert.equal(p.s.cfg.rounds, 1);
  p.imposta('diff', 'impossibile'); assert.equal(p.s.cfg.diff, 'media');
  p.imposta('diff', 'mista'); assert.equal(p.s.cfg.diff, 'mista');
});

test('durata stimata: giri × squadre × (tempo + 30) / 60', () => {
  const { p } = nuova();
  assert.equal(p.durataStimata(), 11 * 2 * 90 / 60);
  p.aggiungiSquadra(); p.imposta('time', 30); p.imposta('rounds', 1);
  assert.equal(p.durataStimata(), 3);
});

test('parole: solo del livello scelto, mai ripetute finché non finiscono', () => {
  const { p } = nuova();
  p.imposta('diff', 'facile');
  const uscite = [0, 1, 2, 3].map(() => p.pesca());
  assert.deepEqual(uscite.map((x) => x.w).sort(), [...PAROLE.facile].sort());
  assert.ok(uscite.every((x) => x.d === 'facile' && x.pts === 1));
  const quinta = p.pesca();
  assert.ok(PAROLE.facile.includes(quinta.w));
  assert.deepEqual(p.usate.facile, [quinta.w]);
});

test('parole già uscite: si ricordano tra una partita e l\'altra', () => {
  const { p } = nuova({ usate: { facile: ['cane', 'gatto', 'mela'] } });
  p.imposta('diff', 'facile');
  assert.equal(p.pesca().w, 'sedia');
});

test('mista: punti 1, 2 e 3 secondo il livello', () => {
  const { p } = nuova();
  p.imposta('diff', 'mista');
  const tutte = [];
  for (let i = 0; i < 9; i++) tutte.push(p.pesca());
  const attesi = { facile: 1, media: 2, difficile: 3 };
  assert.ok(tutte.every((x) => x.pts === attesi[x.d]));
  assert.equal(new Set(tutte.map((x) => x.w)).size, 9);
});

test('turno: indovinate, salti finiti, tempo scaduto, riepilogo', () => {
  const { p, orologio } = nuova();
  p.iniziaPartita();
  assert.equal(p.s.screen, 'ready');
  p.iniziaTurno();
  assert.equal(p.s.screen, 'turn');
  assert.equal(p.rimasto(), 60000);
  assert.ok(p.indovinato());
  assert.ok(p.indovinato());
  assert.ok(p.salta());
  assert.ok(p.salta());
  assert.equal(p.salta(), false, 'niente salti dopo il secondo');
  orologio.t += 30000;
  assert.equal(p.aggiorna(), null);
  assert.equal(p.rimasto(), 30000);
  orologio.t += 30000;
  const ultima = p.s.cur.w;
  assert.equal(p.aggiorna(), 'fine');
  assert.equal(p.s.screen, 'timeup');
  assert.equal(p.indovinato(), false, 'a tempo scaduto non si segna');
  assert.deepEqual(p.s.words.map((x) => x.why), ['', '', 'skip', 'skip', 'time']);
  assert.equal(p.s.words[4].w, ultima);
  assert.equal(p.okPunti(), 2);
  assert.deepEqual(p.totali(), [2, 0], 'i punti del turno contano già in classifica');
  p.alRiepilogo();
  assert.equal(p.s.screen, 'recap');
});

test('il tempo si calcola dall\'orario: un tocco dopo la scadenza non conta', () => {
  const { p, orologio } = nuova();
  p.iniziaPartita(); p.iniziaTurno();
  orologio.t += 61000;
  assert.equal(p.indovinato(), false);
  assert.equal(p.s.screen, 'timeup');
  assert.equal(p.okConte(), 0);
});

test('riepilogo: correzione a mano e passaggio alla squadra dopo', () => {
  const { p, orologio } = nuova();
  p.iniziaPartita(); p.iniziaTurno();
  p.indovinato(); p.salta();
  orologio.t += 60000; p.aggiorna(); p.alRiepilogo();
  p.cambia(0);
  assert.equal(p.s.words[0].ok, false);
  assert.equal(p.s.words[0].why, 'manual');
  p.cambia(1);
  assert.equal(p.s.words[1].ok, true);
  assert.equal(p.s.words[1].why, 'skip', 'la saltata recuperata tiene la sua icona');
  p.cambia(2);
  assert.equal(p.okPunti(), 2);
  p.iniziaTurno();
  assert.deepEqual(p.s.scores, [2, 0]);
  assert.equal(p.s.team, 1);
  assert.equal(p.s.round, 1);
  assert.deepEqual(p.s.words, []);
});

test('pausa: una sola per turno, tempo fermo, niente tocchi in pausa', () => {
  const { p, orologio } = nuova();
  p.iniziaPartita(); p.iniziaTurno();
  orologio.t += 10000;
  assert.ok(p.pausa());
  const parola = p.s.cur.w;
  orologio.t += 120000;
  assert.equal(p.aggiorna(), null);
  assert.equal(p.rimasto(), 50000);
  assert.equal(p.indovinato(), false);
  assert.equal(p.salta(), false);
  assert.ok(p.riprendi());
  assert.notEqual(p.s.cur.w, parola, 'alla ripresa arriva una parola nuova');
  assert.equal(p.rimasto(), 50000);
  assert.equal(p.pausa(), false, 'seconda pausa rifiutata');
  orologio.t += 50000; p.aggiorna(); p.alRiepilogo(); p.iniziaTurno();
  assert.ok(p.pausa(), 'nel turno dopo la pausa torna');
});

test('esci: solo tra i turni o in pausa; torna al menu e riprendi', () => {
  const { p, orologio } = nuova();
  p.iniziaPartita();
  p.alMenu();
  assert.equal(p.s.screen, 'resume');
  p.riprendiPartita();
  assert.equal(p.s.screen, 'ready');
  p.iniziaTurno();
  p.alMenu();
  assert.equal(p.s.screen, 'turn', 'durante il turno non si esce');
  p.indovinato();
  p.pausa();
  orologio.t += 5000;
  p.alMenu();
  assert.equal(p.s.screen, 'resume');
  assert.equal(p.s.back, 'turn');
  assert.deepEqual(p.totali(), [1, 0], 'i punti del turno in pausa si vedono');
  orologio.t += 300000;
  p.riprendiPartita();
  assert.equal(p.s.screen, 'turn');
  assert.equal(p.s.paused, true, 'il turno torna in pausa');
  assert.equal(p.rimasto(), 60000, 'il tempo in pausa non è passato');
});

test('termina ora: classifica con i punti del turno in corso', () => {
  const { p } = nuova();
  p.iniziaPartita(); p.iniziaTurno();
  p.indovinato(); p.indovinato(); p.pausa();
  p.terminaOra();
  assert.equal(p.s.screen, 'final');
  assert.equal(p.s.early, true);
  assert.deepEqual(p.s.scores, [2, 0]);
});

function giocaTurno(p, orologio, quante) {
  if (p.s.screen === 'ready' || p.s.screen === 'recap') p.iniziaTurno();
  for (let i = 0; i < quante; i++) p.indovinato();
  orologio.t += p.s.cfg.time * 1000;
  p.aggiorna(); p.alRiepilogo();
}

test('fine partita dopo l\'ultimo giro, con un vincitore', () => {
  const { p, orologio } = nuova();
  p.imposta('rounds', 2);
  p.iniziaPartita();
  giocaTurno(p, orologio, 3); // A giro 1
  assert.equal(p.ultimo(), false);
  giocaTurno(p, orologio, 1); // B giro 1
  giocaTurno(p, orologio, 2); // A giro 2
  giocaTurno(p, orologio, 1); // B giro 2
  assert.equal(p.s.round, 2);
  assert.equal(p.ultimo(), true);
  p.allaClassifica();
  assert.equal(p.s.screen, 'final');
  assert.deepEqual(p.s.scores, [5, 2]);
  const c = p.classifica();
  assert.equal(c[0].i, 0);
  assert.equal(c[0].pos, 1);
});

test('pareggio: giro extra per tutti finché una squadra resta sola in testa', () => {
  const { p, orologio } = nuova();
  p.imposta('rounds', 1);
  p.iniziaPartita();
  giocaTurno(p, orologio, 2);
  giocaTurno(p, orologio, 2);
  assert.equal(p.ultimo(), false);
  assert.equal(p.spareggio(), true);
  giocaTurno(p, orologio, 1); // A giro extra
  assert.equal(p.s.round, 2);
  assert.equal(p.ultimo(), false, 'deve giocare anche B');
  giocaTurno(p, orologio, 0); // B giro extra
  assert.equal(p.ultimo(), true);
  p.allaClassifica();
  assert.deepEqual(p.s.scores, [3, 2]);
});

test('classifica a pari merito: stessa posizione', () => {
  const { p } = nuova();
  p.aggiungiSquadra();
  p.iniziaPartita();
  p.s.scores = [4, 7, 4];
  const c = p.classifica();
  assert.deepEqual(c.map((r) => [r.i, r.pos]), [[1, 1], [0, 2], [2, 2]]);
});

test('rivincita e nuova partita tengono squadre e impostazioni', () => {
  const { p, orologio } = nuova();
  p.imposta('time', 90);
  const squadre = p.s.teams.slice();
  p.iniziaPartita(); giocaTurno(p, orologio, 2); p.terminaOra();
  p.rivincita();
  assert.equal(p.s.screen, 'ready');
  assert.deepEqual(p.s.scores, [0, 0]);
  assert.deepEqual(p.s.teams, squadre);
  p.alMenu(); p.nuovaPartita();
  assert.equal(p.s.screen, 'setup');
  assert.equal(p.s.cfg.time, 90);
  assert.deepEqual(p.s.teams, squadre);
});

test('salvataggio: lo stato si riprende uguale, uno stato rotto si scarta', () => {
  const { p, orologio } = nuova();
  p.iniziaPartita(); p.iniziaTurno(); p.indovinato();
  const salvato = JSON.parse(JSON.stringify(p.stato()));
  const q = new Partita(PAROLE, { now: () => orologio.t, stato: salvato, usate: p.usate });
  assert.equal(q.s.screen, 'turn');
  assert.equal(q.okConte(), 1);
  assert.deepEqual(q.usate, p.usate);
  orologio.t += 60000;
  assert.equal(q.aggiorna(), 'fine', 'il tempo è passato anche ad app chiusa');
  const rotto = new Partita(PAROLE, { stato: { screen: 'turn' } });
  assert.equal(rotto.s.screen, 'setup');
});

test('orologio del telefono che torna indietro: il tempo non supera quello del turno', () => {
  const { p, orologio } = nuova();
  p.iniziaPartita(); p.iniziaTurno();
  orologio.t -= 3600000;
  p.aggiorna();
  assert.equal(p.rimasto(), 60000);
  orologio.t += 60000;
  assert.equal(p.aggiorna(), 'fine');
});

test('salti infiniti: si salta quanto si vuole, senza perdere punti', () => {
  const { p, orologio } = nuova();
  for (let i = 0; i < 10; i++) p.passo('skips', 1);
  assert.equal(p.saltiInfiniti(), true);
  p.iniziaPartita(); p.iniziaTurno();
  for (let i = 0; i < 12; i++) assert.ok(p.salta(), 'salto ' + (i + 1));
  p.indovinato();
  orologio.t += 60000; p.aggiorna();
  assert.equal(p.okPunti(), 1);
  assert.equal(p.s.words.filter((x) => x.why === 'skip').length, 12);
  p.passo('skips', -1);
  assert.equal(p.saltiInfiniti(), false);
  assert.equal(p.s.cfg.skips, 5);
});

test('una partita salvata con un tempo di prima (passi da 10 s) torna sulla griglia da 30 s', () => {
  const { p } = nuova();
  const stato = p.stato();
  stato.cfg.time = 70;
  const q = new Partita(PAROLE, { stato });
  assert.equal(q.s.cfg.time, 60);
});

test('pause: una per turno, infinite se i salti sono infiniti', () => {
  const { p } = nuova();
  p.iniziaPartita(); p.iniziaTurno();
  assert.ok(p.pausa()); assert.ok(p.riprendi());
  assert.equal(p.pausa(), false, 'la seconda pausa non si può');
  for (let i = 0; i < 10; i++) p.passo('skips', 1);
  p.iniziaTurno();
  for (let i = 0; i < 5; i++) { assert.ok(p.pausa(), 'pausa ' + (i + 1)); assert.ok(p.riprendi()); }
});

test('la pausa scarta la carta in corso: alla ripresa ne arriva una nuova', () => {
  const { p } = nuova();
  p.iniziaPartita(); p.iniziaTurno();
  const prima = p.s.cur.w;
  p.pausa();
  assert.deepEqual(p.s.words.at(-1), { w: prima, ok: false, why: 'pause', pts: 1 });
  assert.equal(p.okConte(), 0, 'la carta scartata non conta');
  p.riprendi();
  assert.notEqual(p.s.cur.w, prima);
  assert.equal(p.s.skips, p.s.cfg.skips, 'la pausa non consuma salti');
});

// ---------- nomi casuali delle squadre ----------
const forma = (a, f) => { const x = a.split('/'); return f && x[1] ? x[1] : x[0]; };
const nucleo = (t) => t.split(' ')[1].toLowerCase(); // il nome senza articolo
const aggettivoDi = (t) => t.split(' ').slice(2).join(' ').toLowerCase();

test('nomi delle squadre: liste pulite, articoli giusti, combinazioni entro 20 caratteri', () => {
  assert.equal(NOMI.length, 100);
  assert.ok(AGGETTIVI.length >= 50 && AGGETTIVI.length <= 100);
  const minuscoli = (l) => l.map((x) => x.toLowerCase());
  assert.equal(new Set(minuscoli(NOMI)).size, NOMI.length, 'nomi doppi');
  const forme = AGGETTIVI.flatMap((a) => [...new Set(a.split('/'))]);
  assert.equal(new Set(minuscoli(forme)).size, forme.length, 'aggettivi doppi');
  for (const n of NOMI) {
    const [art, parola] = n.split(' ');
    assert.ok(['I', 'Gli', 'Le'].includes(art), n);
    if (art !== 'Le') assert.equal(art === 'Gli', /^([aeiou]|s[^aeiou]|z|gn|ps|x|y)/i.test(parola), 'articolo di ' + n);
    const adatti = AGGETTIVI.filter((a) => (n + ' ' + forma(a, art === 'Le')).length <= MAX_NOME_CASUALE);
    assert.ok(adatti.length >= 30, n + ' ha solo ' + adatti.length + ' aggettivi che ci stanno');
  }
});

test('nomi delle squadre: l\'aggettivo concorda con il nome', () => {
  const { p } = nuova();
  for (let i = 0; i < 300; i++) {
    p.nomeACaso(0);
    const t = p.s.teams[0], f = t.startsWith('Le ');
    const a = AGGETTIVI.find((x) => x.split('/').some((y) => t.endsWith(' ' + y)));
    assert.ok(a, t);
    assert.ok(t.endsWith(' ' + forma(a, f)), 'concordanza: ' + t);
    assert.ok(t.length <= MAX_NOME_CASUALE, t);
  }
});

test('nomi delle squadre: nome e aggettivo mai ripetuti tra le squadre', () => {
  for (let k = 0; k < 200; k++) {
    const { p } = nuova();
    for (let i = 0; i < 4; i++) p.aggiungiSquadra();
    p.nomeACaso(Math.floor(Math.random() * 6));
    const nomi = p.s.teams.map(nucleo), agg = p.s.teams.map(aggettivoDi);
    assert.equal(new Set(nomi).size, 6, p.s.teams.join(', '));
    assert.equal(new Set(agg).size, 6, p.s.teams.join(', '));
  }
});

test('nomi delle squadre: il confronto ignora maiuscole e spazi, anche nei nomi scritti a mano', () => {
  const { p } = nuova();
  p.rinomina(0, ' le  LUMACHE   pazze '); // entro i 22 caratteri, se no rinomina taglia
  for (let i = 0; i < 300; i++) {
    p.nomeACaso(1);
    const t = p.s.teams[1].toLowerCase();
    assert.ok(!t.includes('lumache'), t);
    assert.ok(!/ pazz[ie]$/.test(t), t);
  }
});

test('nomi delle squadre: «a caso» cambia sempre sia il nome sia l\'aggettivo', () => {
  const { p } = nuova();
  for (let i = 0; i < 100; i++) {
    const prima = p.s.teams[0];
    p.nomeACaso(0);
    assert.notEqual(nucleo(p.s.teams[0]), nucleo(prima));
    assert.notEqual(aggettivoDi(p.s.teams[0]), aggettivoDi(prima));
  }
});
