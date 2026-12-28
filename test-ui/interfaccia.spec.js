// Prove mirate sui punti delicati dell'aggiornamento del DOM, quelli che le partite casuali non vedono:
// quali nodi devono restare gli stessi (animazioni che non ripartono) e quali devono essere nuovi.
const { test, expect } = require('@playwright/test');
const { apriApp, attesaAnimazione, avanti } = require('./aiuti');

test.use({ viewport: { width: 390, height: 660 } });

const apri = (page) => apriApp(page);
async function tocca(page, sel) {
  await page.locator(sel).click();
  await page.clock.runFor(400); // oltre la pausa anti doppio tocco
}
// segna un nodo per ritrovarlo dopo: se è stato ricreato il segno sparisce
const segna = (page, sel, nome) => page.evaluate(([s, n]) => { document.querySelector(s).__segno = n; }, [sel, nome]);
const segnato = (page, sel, nome) => page.evaluate(([s, n]) => { const e = document.querySelector(s); return !!e && e.__segno === n; }, [sel, nome]);

async function inTurno(page) {
  await apri(page);
  await tocca(page, '[data-a=startGame]');
  await attesaAnimazione(page, 600); // la schermata «passa il telefono» entra
  await tocca(page, '[data-a=start]');
}

test('il timer resta lo stesso nodo a ogni scatto; la carta è nuova a ogni parola', async ({ page }) => {
  await inTurno(page);
  await segna(page, '[data-k=num]', 'timer');
  await segna(page, '.wcard:not(.prev)', 'carta');
  const parola = await page.locator('.wcard:not(.prev) .word').textContent();
  await avanti(page, 3000); // con i 400 ms dopo il tocco: restano 56,6 s
  expect(await page.locator('[data-k=num]').textContent()).toBe('0:57');
  expect(await segnato(page, '[data-k=num]', 'timer')).toBe(true);
  expect(await segnato(page, '.wcard:not(.prev)', 'carta')).toBe(true);

  await tocca(page, '[data-a=guess]');
  expect(await segnato(page, '[data-k=num]', 'timer')).toBe(true);
  expect(await segnato(page, '.wcard:not(.prev)', 'carta')).toBe(false);
  expect(await page.locator('.wcard:not(.prev) .word').textContent()).not.toBe(parola);
  // la carta di prima resta, con la sua animazione di uscita, finché non arriva un'altra parola
  await expect(page.locator('.wcard.prev.up .word')).toHaveText(parola);

  await tocca(page, '[data-a=skip]');
  await expect(page.locator('.wcard.prev')).toHaveCount(1);
  await expect(page.locator('.wcard.prev')).toHaveClass(/fall/);
});

test('negli ultimi 5 secondi il numero alterna due classi, così l\'animazione riparte a ogni secondo', async ({ page }) => {
  await inTurno(page);
  await avanti(page, 55500);
  const classi = [];
  for (let i = 0; i < 3; i++) {
    classi.push((await page.locator('[data-k=num]').getAttribute('class')).match(/tick-[ab]/)[0]);
    await avanti(page, 1000);
  }
  expect(classi[0]).not.toBe(classi[1]);
  expect(classi[1]).not.toBe(classi[2]);
});

test('pausa: la carta si gira, il tempo si ferma e alla ripresa arriva una parola nuova', async ({ page }) => {
  await inTurno(page);
  const parola = await page.locator('.wcard:not(.prev) .word').textContent();
  await tocca(page, '[data-a=pause]');
  await expect(page.locator('[data-k=pcard]')).toBeVisible();
  const fermo = await page.locator('[data-k=num]').textContent();
  await avanti(page, 10000);
  await expect(page.locator('[data-k=num]')).toHaveText(fermo);
  await tocca(page, '.pzbtn [data-a=pause]');
  await expect(page.locator('.wcard:not(.prev) .word')).not.toHaveText(parola);
  await expect(page.locator('[data-a=pause]')).toBeDisabled(); // una sola pausa per turno
  // la carta scartata compare nel riepilogo, come non indovinata
  await avanti(page, 61000);
  await attesaAnimazione(page, 1300);
  await tocca(page, '[data-a=toRecap]');
  const riga = page.locator('.wrow[data-k=w0]');
  await expect(riga.locator('.w')).toHaveText(parola);
  await expect(riga).toHaveClass(/ko/);
  await expect(riga.locator('[aria-label="Scartata in pausa"]')).toHaveCount(1);
});

test('rinominare una squadra: il campo non perde il focus né le lettere mentre la pagina si aggiorna', async ({ page }) => {
  await apri(page);
  const campo = page.locator('[data-rename="0"]');
  await campo.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('<b>Le Trote</b> & "co"', { delay: 20 });
  expect(await page.evaluate(() => document.activeElement.getAttribute('data-rename'))).toBe('0');
  await expect(campo).toHaveValue('<b>Le Trote</b> & "co"');
  await page.keyboard.press('Enter');
  await tocca(page, '[data-a=startGame]');
  // il nome compare come testo, non come HTML
  await expect(page.locator('.screen .who')).toHaveText('<b>Le Trote</b> & "co"');
  await expect(page.locator('.screen .who b')).toHaveCount(0);
});

test('ricaricando a metà turno si ritrova la stessa parola e lo stesso tempo', async ({ page }) => {
  await inTurno(page);
  await avanti(page, 12000);
  const parola = await page.locator('.wcard:not(.prev) .word').textContent();
  await page.reload();
  await page.waitForSelector('#app .screen');
  await page.clock.runFor(200);
  await expect(page.locator('.wcard:not(.prev) .word')).toHaveText(parola);
  await expect(page.locator('[data-k=num]')).toHaveText('0:48');
});

test('il riepilogo segue le correzioni: icona e classe cambiano sulla riga giusta', async ({ page }) => {
  await inTurno(page);
  await tocca(page, '[data-a=guess]');
  await tocca(page, '[data-a=skip]');
  await avanti(page, 61000);
  await attesaAnimazione(page, 1300); // il pulsante dopo «STOP!» entra in ritardo
  await tocca(page, '[data-a=toRecap]');
  const righe = page.locator('.wrow[data-k^=w]');
  await expect(righe).toHaveCount(3); // indovinata, saltata, scaduta
  await expect(righe.nth(0)).not.toHaveClass(/ko/);
  await segna(page, '.wrow[data-k=w0]', 'riga0');
  await tocca(page, '[data-a=toggleEdit]');
  await tocca(page, '[data-a=mark][data-v="0"]');
  await expect(righe.nth(0)).toHaveClass(/ko/);
  await expect(righe.nth(1)).toHaveClass(/ko/);
  expect(await segnato(page, '.wrow[data-k=w0]', 'riga0')).toBe(true); // la riga si aggiorna, non si ricrea
  await expect(page.locator('.rbox .rhead .f')).toHaveText('+0');
});

test('saltare dopo un indovinato non fa ripartire l\'animazione dell\'amo', async ({ page }) => {
  await inTurno(page);
  await tocca(page, '[data-a=guess]');
  await attesaAnimazione(page, 800); // l'amo finisce di tirare su la carta
  const prima = await page.evaluate(() => {
    window.__amo = [...document.querySelectorAll('.hook.front, .hook.back, .line')].map((el) => el.getAnimations()[0]);
    return window.__amo.every(Boolean);
  });
  expect(prima).toBe(true);
  await tocca(page, '[data-a=skip]');
  await tocca(page, '[data-a=skip]');
  const stesse = await page.evaluate(() =>
    [...document.querySelectorAll('.hook.front, .hook.back, .line')].every((el, i) => el.getAnimations()[0] === window.__amo[i]));
  expect(stesse).toBe(true);
  // un nuovo indovinato invece la fa ripartire
  await tocca(page, '[data-a=guess]');
  const nuova = await page.evaluate(() => document.querySelector('.hook.front').getAnimations()[0] !== window.__amo[2]);
  expect(nuova).toBe(true);
});

test('dopo una ricarica il primo tocco riattiva i suoni, senza passare dall\'interruttore', async ({ page }) => {
  await page.addInitScript(() => { // conta i suoni suonati
    window.__suoni = 0;
    const C = window.AudioContext;
    window.AudioContext = class extends C {
      createOscillator() { window.__suoni++; return super.createOscillator(); }
    };
  });
  await inTurno(page);
  await page.reload();
  await page.waitForSelector('#app .screen');
  expect(await page.evaluate(() => window.__suoni)).toBe(0);
  await tocca(page, '[data-a=guess]');
  expect(await page.evaluate(() => window.__suoni)).toBeGreaterThan(0);
});

test('il tempo va da 0:30 a 5:00 a passi di 30 secondi', async ({ page }) => {
  await apri(page);
  await tocca(page, '[data-a=openSheet]');
  const valore = page.locator('.sheet .row').first().locator('.stepval');
  await expect(valore).toHaveText('1:00min');
  await tocca(page, '[data-a=stepUp][data-v=time]');
  await expect(valore).toHaveText('1:30min');
  for (let i = 0; i < 10; i++) if (await page.locator('[data-a=stepUp][data-v=time]').isEnabled()) await tocca(page, '[data-a=stepUp][data-v=time]');
  await expect(valore).toHaveText('5:00min');
  await expect(page.locator('[data-a=stepUp][data-v=time]')).toBeDisabled();
  for (let i = 0; i < 10; i++) if (await page.locator('[data-a=stepDown][data-v=time]').isEnabled()) await tocca(page, '[data-a=stepDown][data-v=time]');
  await expect(valore).toHaveText('0:30min');
});

test('con i salti infiniti anche le pause sono infinite', async ({ page }) => {
  await apri(page);
  await tocca(page, '[data-a=openSheet]');
  for (let i = 0; i < 6; i++) if (await page.locator('[data-a=stepUp][data-v=skips]').isEnabled()) await tocca(page, '[data-a=stepUp][data-v=skips]');
  await tocca(page, '.sheet [data-a=closeSheet]');
  await tocca(page, '[data-a=startGame]');
  await attesaAnimazione(page, 600);
  await tocca(page, '[data-a=start]');
  for (let i = 0; i < 3; i++) {
    await tocca(page, '[data-a=pause]');
    await expect(page.locator('[data-k=pcard]')).toBeVisible();
    await tocca(page, '.pzbtn [data-a=pause]');
    await expect(page.locator('[data-k=pz]')).toBeEnabled();
  }
});

// riepilogo con n squadre e un certo numero di parole, caricato direttamente dallo stato salvato
async function riepilogo(page, n, parole, altezza, opz = {}) {
  await page.setViewportSize({ width: 390, height: altezza });
  const nomi = ['Le Lumache Turbo', 'Le Frittelle', 'I Carciofi', 'Le Olive Nere', 'I Peperoncini', 'Gli Gnocchi'].slice(0, n);
  const stato = {
    v: 1, screen: 'recap', back: '', teams: nomi, cfg: { diff: 'media', time: 60, skips: 2, rounds: 11 },
    team: 0, round: 2, scores: nomi.map((_, i) => 5 - i),
    words: Array.from({ length: parole }, (_, i) => ({ w: 'parola ' + i, ok: true, why: '', pts: 1 })),
    cur: null, end: 0, left: 0, paused: false, pzUsed: false, skips: 2, early: false,
  };
  await apriApp(page, { ...opz, prima: (pg) => pg.addInitScript((st) => localStorage.setItem('pescaparole.partita', JSON.stringify(st)), stato) });
  return page.evaluate(() => {
    const rank = document.querySelector('.rankfit .rank');
    return {
      colonne: getComputedStyle(rank).gridTemplateColumns.split(' ').length,
      // spazio vuoto tra la classifica e «Passa il telefono», oltre alla distanza normale tra i blocchi (12 px)
      vuoto: Math.round(document.querySelector('.next').getBoundingClientRect().top - [...rank.children].at(-1).getBoundingClientRect().bottom - 12),
      scorre: document.documentElement.scrollHeight > innerHeight,
    };
  });
}

test('riepilogo: con poche parole la classifica sta su una colonna e riempie lo spazio', async ({ page }) => {
  const r = await riepilogo(page, 6, 1, 660);
  expect(r.colonne).toBe(1);
  expect(r.vuoto).toBeLessThanOrEqual(4);
  expect(r.scorre).toBe(false);
});

test('riepilogo: con tante parole la classifica passa a due colonne, senza vuoti e senza scorrere', async ({ page }) => {
  for (const parole of [3, 9]) {
    const r = await riepilogo(page, 6, parole, 660);
    expect(r.colonne, parole + ' parole').toBe(2);
    expect(r.vuoto, parole + ' parole').toBeLessThanOrEqual(16);
    expect(r.scorre).toBe(false);
  }
});

test('squadre: ogni squadra ha una forma diversa, sempre la stessa in tutte le schermate', async ({ page }) => {
  await riepilogo(page, 6, 1, 660);
  const forme = await page.$$eval('.rankfit .rrow', (righe) => righe.map((r) => [r.querySelector('.nm').textContent, r.querySelector('svg.dot g').innerHTML]));
  expect(new Set(forme.map((f) => f[1])).size).toBe(6);
  // la squadra che ha giocato (la prima) ha la stessa forma in testa al riepilogo e in classifica
  const testa = await page.$eval('.rhead svg.dot g', (g) => g.innerHTML);
  expect(testa).toBe(forme.find((f) => f[0] === 'Le Lumache Turbo')[1]);
  // e la squadra che gioca dopo la ritrova accanto al nome in «Passa il telefono»
  const dopo = await page.$eval('.next .nx', (e) => [e.textContent, e.querySelector('svg g').innerHTML]);
  expect(dopo[1]).toBe(forme.find((f) => f[0] === dopo[0])[1]);
});

// app installata: Chromium non emula la modalità «standalone», quindi la si finge in matchMedia
async function comeInstallata(page, puntatore = 'fine') {
  await page.addInitScript((puntatore) => {
    const vero = window.matchMedia.bind(window);
    window.matchMedia = (q) => {
      if (q.includes('display-mode')) return { matches: q.includes('standalone'), media: q, addEventListener() {}, removeEventListener() {} };
      if (q.includes('pointer')) return { matches: q.includes(puntatore), media: q, addEventListener() {}, removeEventListener() {} };
      return vero(q);
    };
  }, puntatore);
}

test('app installata su desktop: la finestra si porta a 430×932 e il telefono non ha cornice', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.addInitScript(() => {
    window.__misure = [];
    window.resizeTo = (w, h) => window.__misure.push([w, h]);
    Object.defineProperty(screen, 'availHeight', { get: () => 2000 });
    Object.defineProperty(screen, 'availWidth', { get: () => 3000 });
  });
  await comeInstallata(page);
  await apriApp(page);
  const [[w, h]] = await page.evaluate(() => window.__misure);
  const bordi = await page.evaluate(() => [outerWidth - innerWidth, outerHeight - innerHeight].map((x) => Math.max(0, x)));
  expect([w, h]).toEqual([430 + bordi[0], 932 + bordi[1]]);
  const stile = await page.$eval('.phone', (e) => { const c = getComputedStyle(e); return [c.borderTopWidth, c.boxShadow]; });
  expect(stile).toEqual(['0px', 'none']);
});

test('app installata su uno schermo basso: la finestra non esce dallo schermo', async ({ page }) => {
  await page.addInitScript(() => {
    window.__misure = [];
    window.resizeTo = (w, h) => window.__misure.push([w, h]);
    Object.defineProperty(screen, 'availHeight', { get: () => 740 });
  });
  await comeInstallata(page);
  await apriApp(page);
  expect((await page.evaluate(() => window.__misure))[0][1]).toBe(740);
});

test('nel browser normale la finestra non si ridimensiona e il telefono ha la cornice', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.addInitScript(() => { window.__misure = []; window.resizeTo = (w, h) => window.__misure.push([w, h]); });
  await apriApp(page);
  expect(await page.evaluate(() => window.__misure)).toEqual([]);
  expect(await page.$eval('.phone', (e) => getComputedStyle(e).borderTopWidth)).toBe('3px');
});

test('app installata su un telefono: niente ridimensionamento, tutto come prima', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => { window.__misure = []; window.resizeTo = (w, h) => window.__misure.push([w, h]); });
  await comeInstallata(page, 'coarse');
  await apriApp(page);
  expect(await page.evaluate(() => window.__misure)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.classList.contains('finestra'))).toBe(false);
});

test('come si gioca: si apre da sola solo la prima volta, poi dal «?»', async ({ page }) => {
  await apriApp(page, { info: true });
  const foglio = page.locator('[data-k=sheet-info]');
  await expect(foglio).toBeVisible();
  await expect(foglio.locator('a[href="https://github.com/AlessioCoser/pescaparole"]')).toHaveCount(1);
  await page.locator('[data-k=sheet-info] [data-a=closeInfo]').click();
  await expect(foglio).toHaveCount(0);
  // alla prossima apertura non si riapre
  await page.reload();
  await page.waitForSelector('#app .screen');
  await expect(foglio).toHaveCount(0);
  // il «?» la riapre ed Esc la chiude
  await page.locator('[data-a=openInfo]').click();
  await expect(foglio).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(foglio).toHaveCount(0);
});
