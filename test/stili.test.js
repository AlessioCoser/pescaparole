const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

// una parentesi di troppo nel CSS fa scartare al browser la regola dopo, senza nessun errore
test('styles.css: parentesi graffe bilanciate', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  let livello = 0;
  css.split('\n').forEach((riga, i) => {
    for (const c of riga) {
      if (c === '{') livello++;
      if (c === '}') livello--;
      assert.ok(livello >= 0, 'parentesi chiusa di troppo alla riga ' + (i + 1) + ' (senza commenti)');
    }
  });
  assert.equal(livello, 0, 'parentesi aperte non chiuse');
});
