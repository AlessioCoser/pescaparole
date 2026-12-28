// Aiuti comuni alle prove dell'interfaccia.
const INIZIO = new Date('2026-12-28T20:00:00');
const VELOCITA_ANIMAZIONI = 20;

// Apre l'app con il tempo sotto controllo:
// - timer e orologio JavaScript sono finti e fermi: avanzano solo con page.clock.runFor() o fastForward();
// - le animazioni CSS vanno 20 volte più veloci (comando dei DevTools di Chrome): restano vere, durano meno.
// La spiegazione che si apre da sola alla prima apertura è segnata come già vista, se no copre tutto: info: true la lascia aprire.
async function apriApp(page, { prima, info = false } = {}) {
  if (!info) await page.addInitScript(() => {
    const p = JSON.parse(localStorage.getItem('pescaparole.preferenze') || '{}');
    if (!('infoVista' in p)) localStorage.setItem('pescaparole.preferenze', JSON.stringify({ ...p, infoVista: true }));
  });
  await page.clock.install({ time: INIZIO });
  await page.clock.pauseAt(new Date(INIZIO.getTime() + 1000)); // senza questo il tempo finto scorre anche alla velocità reale
  if (prima) await prima(page);
  await page.goto('/index.html');
  await animazioniVeloci(page);
  await page.waitForSelector('#app .screen');
}

async function animazioniVeloci(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: VELOCITA_ANIMAZIONI });
}

// Aspetta che finiscano le animazioni in corso (in tempo reale, già accelerato).
// ms è la durata dell'animazione vera, sul telefono.
const attesaAnimazione = (page, ms) => page.waitForTimeout(Math.ceil(ms / VELOCITA_ANIMAZIONI) + 20);

// Fa passare ms di tempo finto. A pezzi da un secondo è circa due volte più veloce che in un colpo solo.
async function avanti(page, ms) {
  for (let fatto = 0; fatto < ms; fatto += 1000) await page.clock.runFor(Math.min(1000, ms - fatto));
}

module.exports = { apriApp, animazioniVeloci, attesaAnimazione, avanti, INIZIO };
