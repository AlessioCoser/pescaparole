/* Aggiorna il DOM esistente perché corrisponda al nuovo HTML, toccando solo ciò che cambia.
   Così le animazioni CSS ripartono solo quando cambia una classe o compare un elemento nuovo.
   Gli elementi con data-k si abbinano per chiave, gli altri per posizione e tipo. */
(function (root) {
  'use strict';

  function stessoTipo(a, b) {
    return a.nodeType === b.nodeType && (a.nodeType !== 1 || a.tagName === b.tagName);
  }

  function chiave(n) { return n.nodeType === 1 ? n.getAttribute('data-k') : null; }

  function attributi(da, a) {
    var i, at;
    for (i = 0; i < a.attributes.length; i++) {
      at = a.attributes[i];
      if (da.getAttribute(at.name) !== at.value) da.setAttribute(at.name, at.value);
    }
    for (i = da.attributes.length - 1; i >= 0; i--) {
      at = da.attributes[i];
      if (!a.hasAttribute(at.name)) da.removeAttribute(at.name);
    }
    if (da.tagName === 'INPUT') {
      var v = a.getAttribute('value') || '';
      if (da !== document.activeElement && da.value !== v) da.value = v;
    }
  }

  function nodo(da, a) {
    if (da.nodeType === 3 || da.nodeType === 8) {
      if (da.nodeValue !== a.nodeValue) da.nodeValue = a.nodeValue;
      return;
    }
    attributi(da, a);
    figli(da, a);
  }

  function figli(da, a) {
    var vecchi = Array.prototype.slice.call(da.childNodes);
    var nuovi = Array.prototype.slice.call(a.childNodes);
    var perChiave = {}, usati = [], j = 0;
    vecchi.forEach(function (n) { var k = chiave(n); if (k) perChiave[k] = n; });
    // 1. per ogni nodo nuovo, quale vecchio riusare
    var abbinati = nuovi.map(function (nn) {
      var k = chiave(nn), trovato = null;
      if (k) {
        trovato = perChiave[k] || null;
        // un nodo già usato non si riusa: con due chiavi uguali tra fratelli il secondo sarebbe rubato al primo
        if (trovato && (!stessoTipo(trovato, nn) || usati.indexOf(trovato) >= 0)) trovato = null;
      } else {
        while (j < vecchi.length && (chiave(vecchi[j]) || usati.indexOf(vecchi[j]) >= 0)) j++;
        if (j < vecchi.length && stessoTipo(vecchi[j], nn)) trovato = vecchi[j++];
      }
      if (trovato) usati.push(trovato);
      return trovato;
    });
    // 2. prima si tolgono i vecchi che spariscono: così quelli che restano non vanno spostati.
    //    Un nodo spostato fa ripartire le sue animazioni CSS.
    vecchi.forEach(function (n) { if (usati.indexOf(n) < 0) da.removeChild(n); });
    // 3. poi si mette ogni nodo al suo posto, spostando solo se serve
    nuovi.forEach(function (nn, i) {
      var trovato = abbinati[i], qui = da.childNodes[i] || null;
      if (trovato) {
        if (trovato !== qui) da.insertBefore(trovato, qui);
        nodo(trovato, nn);
      } else {
        da.insertBefore(nn.cloneNode(true), qui);
      }
    });
  }

  function morph(contenitore, html) {
    var t = document.createElement('template');
    t.innerHTML = html;
    var finto = document.createElement(contenitore.tagName);
    finto.appendChild(t.content);
    figli(contenitore, finto);
  }

  root.morph = morph;
})(this);
