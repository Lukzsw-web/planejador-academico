'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_PART = 40 * 1024 * 1024;
const MAX_TOTAL = 100 * 1024 * 1024;

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function getOidcToken() {
  const endpoint = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const requestToken = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!endpoint || !requestToken) throw new Error('GitHub OIDC não foi habilitado no workflow.');
  const url = new URL(endpoint);
  url.searchParams.set('audience', 'powerbi-jae-collector');
  const response = await fetch(url, { headers: { authorization: 'Bearer ' + requestToken } });
  if (!response.ok) throw new Error('Não foi possível obter token OIDC: HTTP ' + response.status);
  const body = await response.json();
  if (!body.value) throw new Error('Resposta OIDC sem token.');
  return body.value;
}

async function main() {
  const endpoint = process.env.POWERBI_BACKUP_URL;
  const zipPath = process.env.POWERBI_ZIP_PATH;
  if (!endpoint || !zipPath) throw new Error('POWERBI_BACKUP_URL e POWERBI_ZIP_PATH são obrigatórios.');

  const manifestPath = path.join('powerbi-dados', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.status !== 'concluido') throw new Error('Backup recusado: manifest não está concluído.');

  const archive = fs.readFileSync(zipPath);
  if (!archive.length || archive.length > MAX_TOTAL) throw new Error('ZIP vazio ou acima do limite de 100 MiB.');
  const archiveHash = sha256(archive);
  const dir = path.dirname(zipPath);
  const partNames = fs.readdirSync(dir)
    .filter(name => /^powerbi-dados\.zip\.part\d{3}$/.test(name))
    .sort();
  if (!partNames.length || partNames.length > 3) throw new Error('Quantidade de partes ZIP inválida.');

  const parts = partNames.map(name => {
    const bytes = fs.readFileSync(path.join(dir, name));
    if (!bytes.length || bytes.length > MAX_PART) throw new Error(name + ' vazia ou acima de 40 MiB.');
    return { name, bytes, sha256: sha256(bytes) };
  });
  const rebuilt = Buffer.concat(parts.map(p => p.bytes));
  if (rebuilt.length !== archive.length || sha256(rebuilt) !== archiveHash) {
    throw new Error('As partes não recompõem o ZIP original; upload cancelado.');
  }

  const token = await getOidcToken();
  const files = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const partNumber = String(i).padStart(3, '0');
    const url = new URL(endpoint);
    url.searchParams.set('part', partNumber);
    const response = await fetch(url, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/octet-stream' },
      body: part.bytes,
    });
    const resultText = await response.text();
    if (!response.ok) throw new Error('Upload da parte ' + partNumber + ' falhou: HTTP ' + response.status + ' ' + resultText.slice(0, 300));
    const result = JSON.parse(resultText);
    if (!result.ok || result.sha256 !== part.sha256 || result.bytes !== part.bytes.length) {
      throw new Error('Verificação da parte ' + partNumber + ' falhou.');
    }
    files.push({ name: 'powerbi-dados.zip.part' + partNumber, bytes: part.bytes.length, sha256: part.sha256 });
    console.log('Parte ' + partNumber + ' salva (' + part.bytes.length + ' bytes).');
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({
      action: 'finalize',
      period_start: manifest.periodo.de,
      period_end: manifest.periodo.ate,
      sha256_zip: archiveHash,
      files,
      manifest,
    }),
  });
  const resultText = await response.text();
  if (!response.ok) throw new Error('Finalização do backup falhou: HTTP ' + response.status + ' ' + resultText.slice(0, 500));
  const result = JSON.parse(resultText);
  if (!result.ok) throw new Error('Supabase não confirmou o backup.');
  console.log('Backup registrado no Supabase: ' + JSON.stringify(result));
  if (result.retencao_ok !== true) throw new Error('Backup salvo, mas a retenção dos cinco últimos backups precisa de revisão.');
}

if (require.main === module) main().catch(error => {
  console.error(error);
  process.exit(1);
});
module.exports = { sha256 };
