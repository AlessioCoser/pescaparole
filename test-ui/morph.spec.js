// Prove di js/morph.js in un browser vero.
// La regola: dopo morph(contenitore, html) il contenitore deve essere identico a un disegno da zero di html,
// e gli elementi con la stessa data-k sotto lo stesso genitore devono restare gli stessi nodi.
const { test, expect } = require('@playwright/test');
const path = require('path');

const MORPH = path.join(__dirname, '..', 'js', 'morph.js');

test.beforeEach(async ({ page }) => {
  await page.setContent('<!doctype html><body><div id="c"></div></body>');
  await page.addScriptTag({ path: MORPH });
});

// Tutto ciò che segue gira dentro la pagina: alberi casuali, modifiche casuali, confronto.
function provaCasuale({ seme, giri }) {
  let s = seme >>> 0;
  const r = () => { // mulberry32: stessa sequenza a ogni esecuzione con lo stesso seme
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const scegli = (a) => a[Math.floor(r() * a.length)];
  let nChiave = 0;
  const TAG = ['div', 'span', 'button', 'p', 'b', 'input', 'svg'];
  const CLASSI = ['a', 'b', 'a b', 'up', 'fall', 'press', 'cardin'];
  const TESTI = ['ciao', 'Salta', '3 rimasti', '0:59', '<&>', '"virgolette"', "l'amo", '🎣', ' ', ''];

  function foglia() { return { t: 'testo', v: scegli(TESTI) }; }
  // figli ammessi, perché l'HTML resti valido e il browser non lo riorganizzi da sé
  const DENTRO = {
    div: TAG, p: ['span', 'b', 'button', 'input', 'svg'], span: ['span', 'b', 'button', 'input', 'svg'],
    b: ['span', 'b', 'button', 'input', 'svg'], button: ['span', 'b', 'svg'],
  };
  const senzaBottoni = (l) => l.filter((t) => t !== 'button' && t !== 'input');
  const interattivo = (n) => n.t === 'el' && (n.tag === 'button' || n.tag === 'input' || n.figli.some(interattivo));
  function elemento(prof, ammessi, inBottone) {
    ammessi = ammessi || TAG;
    if (inBottone) ammessi = senzaBottoni(ammessi); // niente bottoni o campi dentro un bottone, a nessuna profondità
    const tag = scegli(ammessi);
    const e = { t: 'el', tag, at: {}, figli: [] };
    if (r() < 0.6) e.at.class = scegli(CLASSI);
    if (r() < 0.2) e.at.style = '--c: var(--t' + Math.floor(r() * 6) + ')';
    if (r() < 0.2) e.at['aria-label'] = scegli(TESTI);
    if (tag === 'button' && r() < 0.3) e.at.disabled = '';
    if (tag === 'input') { e.at.value = scegli(TESTI); return e; }
    if (tag === 'svg') {
      e.at.viewBox = '0 0 24 24';
      const n = Math.floor(r() * 3);
      for (let i = 0; i < n; i++) e.figli.push({ t: 'el', tag: 'path', at: { d: 'M' + Math.floor(r() * 9) + ' 0' }, figli: [] });
      return e;
    }
    const n = prof > 3 ? 0 : Math.floor(r() * 4);
    for (let i = 0; i < n; i++) e.figli.push(r() < 0.3 ? foglia() : elemento(prof + 1, DENTRO[tag], inBottone || tag === 'button'));
    return e;
  }
  function conChiavi(lista) { // chiavi uniche tra fratelli, su circa metà degli elementi
    lista.forEach((n) => { if (n.t === 'el' && n.tag !== 'path' && r() < 0.5) n.at['data-k'] = 'k' + (nChiave++); });
    lista.forEach((n) => { if (n.t === 'el') conChiavi(n.figli); });
  }
  const escA = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escT = (v) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function html(lista) {
    return lista.map((n) => {
      if (n.t === 'testo') return escT(n.v);
      const at = Object.keys(n.at).map((k) => ' ' + k + '="' + escA(n.at[k]) + '"').join('');
      if (n.tag === 'input') return '<input' + at + '>';
      return '<' + n.tag + at + '>' + html(n.figli) + '</' + n.tag + '>';
    }).join('');
  }
  const copia = (x) => JSON.parse(JSON.stringify(x));
  function liste(lista, tag, inBottone, tutte) { // le liste di figli modificabili (non dentro svg), con il tag del genitore
    tutte.push({ l: lista, tag, inBottone });
    lista.forEach((n) => { if (n.t === 'el' && n.tag !== 'svg' && n.tag !== 'input') liste(n.figli, n.tag, inBottone || n.tag === 'button', tutte); });
    return tutte;
  }
  function modifica(radice) {
    const tutte = liste(radice, 'div', false, []);
    const n = 1 + Math.floor(r() * 6);
    for (let i = 0; i < n; i++) {
      const scelta = scegli(tutte), l = scelta.l, j = Math.floor(r() * (l.length + 1)), x = l[j];
      const ammessi = scelta.inBottone ? senzaBottoni(DENTRO[scelta.tag]) : DENTRO[scelta.tag];
      switch (Math.floor(r() * 9)) {
        case 0: if (x) l.splice(j, 1); break; // togli
        case 1: { const nuovo = r() < 0.3 ? foglia() : elemento(3, ammessi, scelta.inBottone); conChiavi([nuovo]); l.splice(j, 0, nuovo); break; } // aggiungi
        case 2: if (l.length > 1) { const [m] = l.splice(j % l.length, 1); l.splice(Math.floor(r() * (l.length + 1)), 0, m); } break; // sposta
        case 3: l.reverse(); break; // rovescia (riordina le chiavi)
        case 4: if (x && x.t === 'el') { const k = scegli(['class', 'style', 'aria-label', 'disabled']); if (k in x.at && r() < 0.5) delete x.at[k]; else x.at[k] = k === 'disabled' ? '' : scegli(CLASSI); } break; // attributi
        case 5: if (x && x.t === 'testo') x.v = scegli(TESTI); else if (x && x.tag === 'input') x.at.value = scegli(TESTI); break; // testo
        case 6: if (x && x.t === 'el' && x.tag !== 'svg' && x.tag !== 'input') { const t = scegli(ammessi.filter((a) => a !== 'svg' && a !== 'input')); if (x.figli.every((f) => f.t === 'testo' || DENTRO[t].includes(f.tag)) && !(t === 'button' && x.figli.some(interattivo))) x.tag = t; } break; // stessa chiave, altro tag
        case 7: if (x && x.t === 'el') { delete x.at['data-k']; } break; // perde la chiave
        case 8: if (x && x.t === 'el' && !x.at['data-k']) { x.at['data-k'] = 'k' + (nChiave++); } break; // prende una chiave nuova
      }
    }
  }

  // confronto nodo per nodo: tipo, tag, attributi (in qualsiasi ordine), testo. Restituisce il primo punto diverso.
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
    if (x.namespaceURI !== y.namespaceURI) return via + ': namespace';
    const ax = [...x.attributes].map((a) => a.name + '=' + a.value).sort().join(' ');
    const ay = [...y.attributes].map((a) => a.name + '=' + a.value).sort().join(' ');
    if (ax !== ay) return via + ' ' + x.nodeName + ': attributi [' + ax + '] invece di [' + ay + ']';
    return figliDiversi(x, y, via);
  }
  // l'HTML generato deve restare tale e quale una volta letto dal browser, se no la prova non vale
  function valido(h) { const d = document.createElement('div'); d.innerHTML = h; return d.innerHTML === h; }

  const errori = [];
  const c = document.getElementById('c');
  for (let g = 0; g < giri; g++) {
    const A = [];
    const n = 1 + Math.floor(r() * 5);
    for (let i = 0; i < n; i++) A.push(r() < 0.2 ? foglia() : elemento(0));
    conChiavi(A);
    const B = copia(A);
    modifica(B);
    const hA = html(A), hB = html(B);
    if (!valido(hA) || !valido(hB)) { errori.push({ giro: g, tipo: 'generatore: HTML non valido', prima: hA, dopo: hB }); continue; }

    c.innerHTML = hA;
    // l'utente ha scritto in qualche campo non attivo: morph deve rimettere il valore dell'HTML
    c.querySelectorAll('input').forEach((el) => { if (r() < 0.5) el.value = 'scritto a mano'; });
    // si segna chi è chi prima di morph
    const prima = new Map();
    c.querySelectorAll('[data-k]').forEach((el) => {
      if (!prima.has(el.parentNode)) prima.set(el.parentNode, {});
      prima.get(el.parentNode)[el.getAttribute('data-k')] = el;
    });
    const vecchi = new Set(c.querySelectorAll('*'));
    vecchi.add(c);

    morph(c, hB);

    const atteso = document.createElement('div');
    atteso.innerHTML = hB;
    const diff = figliDiversi(c, atteso, '');
    if (diff) {
      errori.push({ giro: g, tipo: 'diverso', dove: diff, prima: hA, dopo: hB, ottenuto: c.innerHTML });
      continue;
    }
    for (const el of c.querySelectorAll('[data-k]')) {
      const genitore = el.parentNode, k = el.getAttribute('data-k');
      const vecchio = vecchi.has(genitore) && prima.get(genitore) && prima.get(genitore)[k];
      if (vecchio && vecchio.tagName === el.tagName && vecchio !== el) {
        errori.push({ giro: g, tipo: 'chiave ricreata', chiave: k, prima: hA, dopo: hB });
        break;
      }
    }
    for (const el of c.querySelectorAll('input')) {
      if (el.value !== (el.getAttribute('value') || '')) { errori.push({ giro: g, tipo: 'valore del campo vecchio', prima: hA, dopo: hB }); break; }
    }
    if (hA === hB) { // nessuna modifica: nessun nodo deve cambiare
      for (const el of c.querySelectorAll('*')) if (!vecchi.has(el)) { errori.push({ giro: g, tipo: 'nodo ricreato senza motivo', prima: hA }); break; }
    }
  }
  return errori;
}

for (const seme of [1, 2, 3, 4, 5, 6, 7, 8]) {
  test(`alberi casuali, seme ${seme}`, async ({ page }) => {
    const errori = await page.evaluate(provaCasuale, { seme, giri: 1000 });
    expect(errori.slice(0, 3)).toEqual([]);
  });
}

test('un campo attivo tiene quello che si sta scrivendo, gli altri si aggiornano', async ({ page }) => {
  const r = await page.evaluate(() => {
    const c = document.getElementById('c');
    c.innerHTML = '<input data-k="a" value="Lumache"><input data-k="b" value="Frittelle">';
    const [a, b] = c.querySelectorAll('input');
    a.focus(); a.value = 'Lumache Tur';
    b.value = 'scritto e lasciato';
    morph(c, '<input data-k="a" value="Lumache"><input data-k="b" value="Frittelle">');
    return { a: a.value, attivo: document.activeElement === a, b: b.value, stessi: c.firstChild === a };
  });
  expect(r).toEqual({ a: 'Lumache Tur', attivo: true, b: 'Frittelle', stessi: true });
});

test('se una chiave cambia posto, il nodo si sposta e resta lo stesso (anche col focus)', async ({ page }) => {
  const r = await page.evaluate(() => {
    const c = document.getElementById('c');
    c.innerHTML = '<div data-k="x">x</div><input data-k="i" value="v"><div data-k="y">y</div>';
    const i = c.querySelector('input'), x = c.querySelector('[data-k=x]');
    i.focus();
    morph(c, '<input data-k="i" value="v"><div data-k="y">y</div><div data-k="x">x2</div>');
    return { html: c.innerHTML, stessoInput: c.firstChild === i, stessoX: c.lastChild === x };
  });
  expect(r.html).toBe('<input data-k="i" value="v"><div data-k="y">y</div><div data-k="x">x2</div>');
  expect(r.stessoInput).toBe(true);
  expect(r.stessoX).toBe(true);
});

test('stessa chiave ma tag diverso: il nodo si ricrea', async ({ page }) => {
  const r = await page.evaluate(() => {
    const c = document.getElementById('c');
    c.innerHTML = '<div data-k="a" class="x">uno</div>';
    const vecchio = c.firstChild;
    morph(c, '<button data-k="a" class="x">uno</button>');
    return { html: c.innerHTML, nuovo: c.firstChild !== vecchio };
  });
  expect(r).toEqual({ html: '<button data-k="a" class="x">uno</button>', nuovo: true });
});

test('una classe cambiata fa ripartire l\'animazione, una uguale no', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const st = document.createElement('style');
    st.textContent = '@keyframes uno { from { opacity: 0 } to { opacity: 1 } } @keyframes due { from { opacity: 0 } to { opacity: 1 } }' +
      '.a { animation: uno 10s linear } .b { animation: due 10s linear }';
    document.head.appendChild(st);
    const c = document.getElementById('c');
    c.innerHTML = '<div data-k="n" class="a">1</div>';
    const el = c.firstChild;
    const anim = () => el.getAnimations()[0];
    const primo = anim();
    morph(c, '<div data-k="n" class="a">2</div>'); // testo diverso, classe uguale
    const dopoTesto = anim() === primo;
    morph(c, '<div data-k="n" class="b">3</div>'); // classe diversa
    const dopoClasse = anim() !== primo && anim().animationName === 'due';
    return { dopoTesto, dopoClasse };
  });
  expect(r).toEqual({ dopoTesto: true, dopoClasse: true });
});

test('se un elemento sparisce, quelli che restano non si spostano e le loro animazioni non ripartono', async ({ page }) => {
  // la stessa forma della schermata di gioco quando si salta dopo un indovinato:
  // amo dietro, carta nuova, carta di prima (che esce), lenza, amo davanti
  const r = await page.evaluate(async () => {
    const st = document.createElement('style');
    st.textContent = '@keyframes oscilla { from { transform: rotate(0) } to { transform: rotate(20deg) } } .hk-a { animation: oscilla 10s linear }';
    document.head.appendChild(st);
    const c = document.getElementById('c');
    const scena = (nuova, vecchia) => '<div class="hook back hk-a">d</div>' +
      '<div data-k="card' + nuova + '">carta ' + nuova + '</div>' + (vecchia !== null ? '<div data-k="card' + vecchia + '" class="prev">carta ' + vecchia + '</div>' : '') +
      '<div class="line hk-a">l</div><div class="hook front hk-a">a</div>';
    morph(c, scena(2, 1));
    const restano = [...c.querySelectorAll('.hook, .line')];
    const animazioni = restano.map((el) => el.getAnimations()[0]);
    const spostati = [];
    const osserva = new MutationObserver((ms) => ms.forEach((m) => m.removedNodes.forEach((n) => spostati.push(n))));
    osserva.observe(c, { childList: true });
    morph(c, scena(3, 2)); // si salta: arriva la carta 3, la 2 esce, la 1 sparisce
    await Promise.resolve();
    osserva.disconnect();
    return {
      html: c.innerHTML,
      tolti: spostati.map((n) => n.textContent),
      stessiNodi: restano.every((el) => el.isConnected),
      stesseAnimazioni: restano.every((el, i) => el.getAnimations()[0] === animazioni[i]),
    };
  });
  expect(r.tolti).toEqual(['carta 1']); // nessun altro nodo è stato staccato e rimesso
  expect(r.stessiNodi).toBe(true);
  expect(r.stesseAnimazioni).toBe(true);
});

test('svg: si aggiorna senza perdere il namespace', async ({ page }) => {
  const r = await page.evaluate(() => {
    const c = document.getElementById('c');
    c.innerHTML = '<svg viewBox="0 0 24 24"><path d="M1 1"></path></svg>';
    morph(c, '<svg viewBox="0 0 24 24"><path d="M2 2"></path><circle r="1"></circle></svg>');
    return [...c.querySelectorAll('svg, path, circle')].map((n) => n.namespaceURI);
  });
  expect(r).toEqual(Array(3).fill('http://www.w3.org/2000/svg'));
});

// L'app non deve produrre chiavi doppie (partite.spec.js lo controlla), ma se succede morph non perde elementi.
test('chiavi doppie tra fratelli: il risultato resta giusto', async ({ page }) => {
  const r = await page.evaluate(() => {
    const c = document.getElementById('c');
    c.innerHTML = '<p data-k="a">1</p><p data-k="b">2</p>';
    morph(c, '<p data-k="a">x</p><p data-k="a">y</p><p data-k="b">z</p>');
    return c.innerHTML;
  });
  expect(r).toBe('<p data-k="a">x</p><p data-k="a">y</p><p data-k="b">z</p>');
});
