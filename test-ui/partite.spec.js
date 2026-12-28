// Partite casuali sull'app vera, con orologio finto e caso ripetibile (seme).
// A ogni aggiornamento del DOM si controlla che morph abbia prodotto esattamente l'HTML voluto;
// dopo ogni passo si controlla che quello che si vede corrisponda allo stato salvato della partita.
const { test, expect } = require('@playwright/test');
const { apriApp, attesaAnimazione, avanti } = require('./aiuti');

// passi per partita: 150 di solito, 800 con «npm run test:ui:lungo», o quanti se ne vuole con PASSI=...
const PASSI = Number(process.env.PASSI) || (process.env.npm_lifecycle_event === 'test:ui:lungo' ? 800 : 150);

function casuale(seme) { // mulberry32
  let s = seme >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Gira nella pagina prima degli script dell'app.
function preparaPagina({ seme }) {
  let s = seme >>> 0;
  Math.random = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  window.__errori = [];
  window.__disegni = 0;
  const errore = (e) => { if (window.__errori.length < 20) window.__errori.push(e); };

  function figliDiversi(x, y, via) {
    if (x.childNodes.length !== y.childNodes.length) return via + ' ' + x.nodeName + ': ' + x.childNodes.length + ' figli invece di ' + y.childNodes.length;
    for (let i = 0; i < x.childNodes.length; i++) {
      const d = differenza(x.childNodes[i], y.childNodes[i], via + '/' + i);
      if (d) return d;
    }
    return null;
  }
  function differenza(x, y, via) {
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) return via + ': ' + x.nodeName + ' invece di ' + y.nodeName;
    if (x.nodeType !== 1) return x.nodeValue === y.nodeValue ? null : via + ': testo «' + x.nodeValue + '» invece di «' + y.nodeValue + '»';
    const ax = [...x.attributes].map((a) => a.name + '=' + a.value).sort().join(' ');
    const ay = [...y.attributes].map((a) => a.name + '=' + a.value).sort().join(' ');
    if (ax !== ay) return via + ' ' + x.nodeName + ': attributi [' + ax + '] invece di [' + ay + ']';
    return figliDiversi(x, y, via);
  }

  let vero = null;
  function controllato(contenitore, html) {
    vero(contenitore, html);
    window.__disegni++;
    const schermata = (contenitore.querySelector('.screen') || {}).dataset;
    const dove = schermata ? schermata.k : '?';
    // 1. il risultato è identico a un disegno da zero
    const t = document.createElement('template');
    t.innerHTML = html;
    const atteso = document.createElement(contenitore.tagName);
    atteso.appendChild(t.content);
    const d = figliDiversi(contenitore, atteso, '');
    if (d) errore({ tipo: 'morph diverso da un disegno da zero', schermata: dove, dettaglio: d });
    // 2. nessuna chiave doppia tra fratelli (morph le abbina per chiave)
    for (const el of [contenitore, ...contenitore.querySelectorAll('*')]) {
      const viste = new Set();
      for (const f of el.children) {
        const k = f.getAttribute('data-k');
        if (k && viste.has(k)) errore({ tipo: 'chiave doppia', schermata: dove, chiave: k });
        if (k) viste.add(k);
      }
    }
    // 3. i campi non attivi mostrano il valore dell'HTML
    for (const el of contenitore.querySelectorAll('input')) {
      if (el !== document.activeElement && el.value !== (el.getAttribute('value') || '')) {
        errore({ tipo: 'campo con valore vecchio', schermata: dove, valore: el.value, atteso: el.getAttribute('value') });
      }
    }
  }
  Object.defineProperty(window, 'morph', {
    configurable: true,
    get() { return vero ? controllato : undefined; },
    set(f) { vero = f; },
  });
}

// I comandi che si possono toccare adesso: solo quelli dello strato in cima (pannello aperto o schermata).
function comandi() {
  const app = document.getElementById('app');
  const dialoghi = [...app.querySelectorAll('[role=dialog]')];
  let ambito;
  if (dialoghi.length) {
    const d = dialoghi[dialoghi.length - 1];
    ambito = [d.previousElementSibling, d].filter(Boolean); // il velo e il pannello
  } else {
    ambito = [app];
  }
  const tutti = ambito.flatMap((a) => [...(a.matches('[data-a],[data-rename]') ? [a] : []), ...a.querySelectorAll('[data-a],[data-rename]')]);
  const visibileNelContenitore = (el, x, y) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflow !== 'visible' || cs.overflowY !== 'visible') {
        const r = p.getBoundingClientRect();
        if (x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
      }
    }
    return x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight;
  };
  return tutti.map((el) => {
    const r = el.getBoundingClientRect();
    // il velo dietro un pannello è coperto al centro dal pannello: si tocca in alto
    const x = r.left + r.width / 2, y = el.classList.contains('veil') ? r.top + 12 : r.top + r.height / 2;
    const cs = getComputedStyle(el);
    const visibile = r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('[aria-hidden=true]') && visibileNelContenitore(el, x, y);
    const sopra = visibile ? document.elementFromPoint(x, y) : null;
    return {
      a: el.getAttribute('data-a') || 'rename', v: el.getAttribute('data-v') || el.getAttribute('data-rename'),
      x, y, visibile, disabilitato: !!el.disabled,
      colpibile: !!sopra && (sopra === el || el.contains(sopra)),
      sopra: sopra ? sopra.tagName + '.' + sopra.className : null,
    };
  }).filter((c) => c.visibile && !c.disabilitato);
}

// Quello che si vede corrisponde allo stato salvato?
function coerenza() {
  const problemi = [];
  const st = JSON.parse(localStorage.getItem('pescaparole.partita'));
  const schermate = [...document.querySelectorAll('#app .screen')];
  if (schermate.length !== 1) problemi.push('schermate presenti: ' + schermate.length);
  if (!st || !schermate.length) return problemi;
  const k = schermate[0].dataset.k;
  const attesa = { setup: 'scr-setup', ready: 'scr-ready', turn: 'scr-play', timeup: 'scr-play', recap: 'scr-recap', resume: 'scr-resume', final: 'scr-final' }[st.screen];
  if (!k.startsWith(attesa)) problemi.push('si vede ' + k + ' ma lo stato è ' + st.screen);
  const nome = (i) => String(st.teams[i] || '').trim() || 'Squadra ' + (i + 1);

  if (st.screen === 'setup') {
    const campi = [...document.querySelectorAll('[data-rename]')];
    if (campi.length !== st.teams.length) problemi.push('squadre: ' + campi.length + ' campi per ' + st.teams.length + ' squadre');
    campi.forEach((c, i) => { if (c !== document.activeElement && c.value !== st.teams[i]) problemi.push('squadra ' + i + ': «' + c.value + '» invece di «' + st.teams[i] + '»'); });
  }
  if (st.screen === 'turn') {
    const T = st.cfg.time * 1000;
    const resta = Math.min(T, st.paused ? st.left : Math.max(0, st.end - Date.now()));
    const secs = Math.ceil(resta / 1000);
    const num = document.querySelector('[data-k=num]');
    if (num) {
      const [m, s] = num.textContent.split(':').map(Number);
      const mostrati = m * 60 + s;
      if (mostrati !== secs && mostrati !== secs + 1) problemi.push('timer ' + num.textContent + ' ma restano ' + secs + ' s');
    } else problemi.push('timer mancante');
    const ok = st.words.filter((x) => x.ok);
    const valore = st.cfg.diff === 'mista' ? ok.reduce((a, x) => a + x.pts, 0) : ok.length;
    const n = document.querySelector('.screen .n');
    if (!n || Number(n.textContent) !== valore) problemi.push('contatore ' + (n && n.textContent) + ' invece di ' + valore);
    const carta = document.querySelector('.wcard:not(.prev) .word');
    if (st.cur && (!carta || carta.textContent !== st.cur.w)) problemi.push('carta «' + (carta && carta.textContent) + '» invece di «' + st.cur.w + '»');
    if (!st.paused) {
      const salta = document.querySelector('[data-a=skip] small');
      const atteso = st.cfg.skips === 6 ? 'infiniti' : st.skips === 0 ? 'finiti' : st.skips + (st.skips === 1 ? ' rimasto' : ' rimasti');
      if (!salta || salta.textContent !== atteso) problemi.push('salti «' + (salta && salta.textContent) + '» invece di «' + atteso + '»');
    }
  }
  if (st.screen === 'recap') {
    const righe = [...document.querySelectorAll('.wrow[data-k^=w]')];
    if (righe.length !== st.words.length) problemi.push('riepilogo: ' + righe.length + ' righe per ' + st.words.length + ' parole');
    righe.forEach((r, i) => {
      const x = st.words[i];
      if (!x) return;
      if (r.querySelector('.w').textContent !== x.w) problemi.push('riga ' + i + ': parola diversa');
      if (r.classList.contains('ko') === x.ok) problemi.push('riga ' + i + ': segno sbagliato');
    });
  }
  if (st.screen === 'final' || st.screen === 'recap' || st.screen === 'resume') {
    const nomi = [...document.querySelectorAll('.rank .rrow .nm')].map((n) => n.textContent);
    const sc = st.screen === 'resume' ? st.back : st.screen;
    const sospesi = ['recap', 'turn', 'timeup'].includes(sc) ? st.words.reduce((a, x) => a + (x.ok ? x.pts : 0), 0) : 0;
    const tot = st.teams.map((_, i) => ({ i, p: st.scores[i] + (i === st.team ? sospesi : 0) })).sort((a, b) => b.p - a.p || a.i - b.i);
    const attesi = tot.map((t) => nome(t.i));
    if (nomi.length && nomi.join('|') !== attesi.join('|')) problemi.push('classifica ' + nomi.join(', ') + ' invece di ' + attesi.join(', '));
  }
  return problemi;
}

const TESTI = ['Lumache', 'A', '<b>ciao</b>', 'l\'amo & "pesce"', '🎣🎣', '   ', 'Squadra con un nome molto molto lungo', 'é'];

// Partite corte, per arrivare spesso alla classifica: impostazioni scelte a caso, toccando l'interfaccia.
async function impostazioniBrevi(page, r) {
  const tocca = async (sel) => { // un pulsante già al limite è disabilitato: si salta
    const el = page.locator(sel);
    if (await el.isEnabled()) { await el.click(); await page.clock.runFor(10); }
  };
  await tocca('[data-a=diff][data-v=' + ['facile', 'media', 'difficile', 'mista'][Math.floor(r() * 4)] + ']');
  await tocca('[data-a=openSheet]');
  await attesaAnimazione(page, 400); // il pannello entra
  for (let i = 0; i < 8 + Math.floor(r() * 3); i++) await tocca('[data-a=stepDown][data-v=rounds]'); // 1-3 giri
  for (let i = 0; i < 4 + Math.floor(r() * 3); i++) await tocca('[data-a=stepDown][data-v=time]');
  const salti = Math.floor(r() * 7) - 2; // da 0 a infiniti
  for (let i = 0; i < Math.abs(salti); i++) await tocca('[data-a=' + (salti < 0 ? 'stepDown' : 'stepUp') + '][data-v=skips]');
  await tocca('.sheet [data-a=closeSheet]');
  await attesaAnimazione(page, 400);
}

async function partita(page, seme, { pigro, soloImpostazioni }) {
  const r = casuale(seme * 7919 + 1);
  const scegli = (a) => a[Math.floor(r() * a.length)];
  const errori = [];
  const diario = [];
  const schermateViste = new Set();
  const conta = (d) => d.reduce((o, riga) => { const k = riga.split(': ')[1].split(' ')[0]; o[k] = (o[k] || 0) + 1; return o; }, {});
  page.on('pageerror', (e) => errori.push('errore JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errori.push('console: ' + m.text()); });
  await apriApp(page, { prima: (pg) => pg.addInitScript(preparaPagina, { seme }) });
  if (!soloImpostazioni) await impostazioniBrevi(page, r);

  for (let passo = 0; passo < PASSI; passo++) {
    const x = r();
    let cosa;
    if (x < 0.62) {
      let lista = await page.evaluate(comandi);
      // un'animazione di entrata in corso (il pulsante dopo «STOP!» arriva dopo 0,7 s): una persona aspetterebbe un attimo
      for (let i = 0; i < 4 && !lista.some((c) => c.colpibile); i++) {
        await attesaAnimazione(page, 400);
        lista = await page.evaluate(comandi);
      }
      const colpibili = lista.filter((c) => c.colpibile && !(soloImpostazioni && c.a === 'startGame'));
      if (pigro) { // senza animazioni ogni comando visibile deve poter essere toccato
        const coperti = lista.filter((c) => !c.colpibile);
        if (coperti.length) errori.push('comandi coperti: ' + JSON.stringify(coperti.map((c) => [c.a, c.v, c.sopra])));
      }
      // si preferisce andare avanti nel gioco, ma ogni tanto si tocca di tutto
      const avanti = soloImpostazioni ? colpibili.filter((c) => c.a === 'rename')
        : colpibili.filter((c) => ['start', 'startGame', 'guess', 'skip', 'toRecap', 'resume', 'toFinal', 'rematch'].includes(c.a));
      const c = avanti.length && r() < 0.6 ? scegli(avanti) : scegli(colpibili);
      if (!c) { cosa = 'niente da toccare su ' + (await page.evaluate(() => document.querySelector('#app .screen').dataset.k)); } else if (c.a === 'rename') {
        const testo = scegli(TESTI);
        cosa = 'rinomina ' + c.v + ' «' + testo + '»';
        await page.mouse.click(c.x, c.y);
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.type(testo);
        if (r() < 0.5) await page.keyboard.press('Enter');
      } else {
        cosa = c.a + (c.v ? ' ' + c.v : '');
        await page.mouse.click(c.x, c.y);
        if (r() < 0.15) { await page.mouse.click(c.x, c.y); cosa += ' (doppio tap)'; }
      }
    } else if (x < 0.85) {
      const ms = scegli([50, 100, 350, 700, 1500, 4000, 9000, 30000, 61000]);
      cosa = 'aspetta ' + ms + ' ms';
      await avanti(page, ms);
    } else if (x < 0.89) {
      cosa = 'Esc';
      await page.keyboard.press('Escape');
    } else if (x < 0.92) {
      cosa = 'ricarica';
      await page.reload();
      await page.waitForSelector('#app .screen');
    } else if (x < 0.95) {
      cosa = 'telefono in tasca e ritorno';
      const ms = scegli([500, 5000, 90000]);
      await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
      await page.clock.fastForward(ms); // il telefono dorme: nessun timer gira, l'ora va avanti
      await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
      cosa += ' (' + ms + ' ms)';
    } else if (x < 0.975) {
      const schema = scegli(['dark', 'light']);
      cosa = 'tema di sistema ' + schema;
      await page.emulateMedia({ colorScheme: schema });
    } else {
      const v = scegli([{ width: 390, height: 660 }, { width: 360, height: 640 }, { width: 430, height: 932 }, { width: 1200, height: 800 }]);
      cosa = 'finestra ' + v.width + '×' + v.height;
      await page.setViewportSize(v);
    }
    await page.clock.runFor(10);
    diario.push(passo + ': ' + cosa);
    schermateViste.add(await page.evaluate(() => { const e = document.querySelector('#app .screen'); return e ? e.dataset.k.replace(/\d.*$/, '') + (document.querySelector('[role=dialog]') ? '+' + document.querySelector('[role=dialog]').dataset.k : '') : '?'; }));
    const dalMorph = await page.evaluate(() => window.__errori.splice(0));
    const visti = await page.evaluate(coerenza);
    const tutti = [...errori.splice(0), ...dalMorph.map((e) => JSON.stringify(e)), ...visti];
    if (tutti.length) {
      return { problemi: tutti, ultimiPassi: diario.slice(-12) };
    }
  }
  const disegni = await page.evaluate(() => window.__disegni);
  // COPERTURA=1 stampa quali schermate e azioni ha toccato la partita
  if (process.env.COPERTURA) console.log('COPERTURA ' + JSON.stringify({ seme, schermate: [...schermateViste], azioni: conta(diario) }));
  return { problemi: [], disegni };
}

test.describe('prima schermata', () => {
  test.use({ viewport: { width: 390, height: 660 } });
  for (const seme of [11, 12, 13]) {
    test(`squadre e impostazioni a caso, seme ${seme}`, async ({ page }) => {
      const esito = await partita(page, seme, { pigro: false, soloImpostazioni: true });
      expect(esito.problemi, 'ultimi passi:\n' + (esito.ultimiPassi || []).join('\n')).toEqual([]);
    });
  }
});

for (const pigro of [false, true]) {
  test.describe(pigro ? 'senza animazioni' : 'con animazioni', () => {
    test.use({ reducedMotion: pigro ? 'reduce' : 'no-preference', viewport: { width: 390, height: 660 } });
    for (const seme of [1, 2, 3, 4, 5, 6]) {
      test(`partita casuale, seme ${seme}`, async ({ page }) => {
        const esito = await partita(page, seme, { pigro });
        expect(esito.problemi, 'ultimi passi:\n' + (esito.ultimiPassi || []).join('\n')).toEqual([]);
      });
    }
  });
}
