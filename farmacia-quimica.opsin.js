/* Conferência da base química contra o OPSIN (uso de DESENVOLVIMENTO, não faz parte do aplicativo).
 *
 * O OPSIN é uma biblioteca Java: não roda no navegador. Aqui ele só serve para conferir a base antes de publicar:
 * cada entrada que tem nome sistemático (campo `iupac` abaixo) é convertida em SMILES pelo OPSIN e comparada, pelo
 * InChIKey calculado no RDKit, com o SMILES gravado na base.
 *
 * Uso:  node farmacia-quimica.opsin.js caminho/para/opsin-cli-2.10.0-jar-with-dependencies.jar
 * Requer Java instalado. Termina com código 1 se alguma entrada divergir.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const jar = process.argv[2];
if (!jar || !fs.existsSync(jar)) { console.error('Informe o caminho do JAR do OPSIN CLI.'); process.exit(2); }
const BASE = require('./farmacia-quimica-base.js');
const init = require('./RDKit_minimal.js');
const IUPAC = require('./farmacia-quimica.iupac.js');   // { id: 'nome sistemático' }

(async () => {
  const R = await init({ locateFile: f => __dirname + path.sep + f });
  const ids = BASE.entradas.filter(e => IUPAC[e.id]).map(e => e.id);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'opsin-'));
  const entrada = path.join(tmp, 'nomes.txt'), saida = path.join(tmp, 'smiles.txt');
  fs.writeFileSync(entrada, ids.map(id => IUPAC[id]).join('\n') + '\n');
  cp.execFileSync('java', ['-jar', jar, '-osmi', entrada, saida], { stdio: ['ignore', 'ignore', 'ignore'] });
  const out = fs.readFileSync(saida, 'utf8').split('\n');
  const chave = s => { const m = R.get_mol(s); if (!m || !m.is_valid()) { if (m) m.delete(); return null; } const k = R.get_inchikey_for_inchi(m.get_inchi()); m.delete(); return k; };
  let ruins = 0;
  ids.forEach((id, i) => {
    const e = BASE.entradas.find(x => x.id === id), ko = out[i] ? chave(out[i]) : null, kb = chave(e.smiles);
    const bate = ko && ko === kb, constit = ko && kb && ko.split('-')[0] === kb.split('-')[0];
    if (!bate) { ruins++; console.log((constit ? 'ESTEREO ' : 'DIVERGE ') + id + '  OPSIN: ' + (out[i] || '(sem saída)') + '  base: ' + e.smiles); }
  });
  console.log(ids.length + ' entradas conferidas, ' + (ids.length - ruins) + ' idênticas, ' + ruins + ' com diferença.');
  process.exit(ruins ? 1 : 0);
})();
