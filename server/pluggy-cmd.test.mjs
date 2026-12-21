// Testa o comando mfin-pluggy (server/mfin-pluggy.sh) de ponta a ponta, com uma "Pluggy" falsa e dados fictícios.
import { spawn } from 'node:child_process'; import http from 'node:http'; import fs from 'node:fs/promises'; import os from 'node:os'; import path from 'node:path';
let n = 0, fails = 0; const ok = (name, c, x = '') => { n++; if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + name + (c ? '' : ' — ' + x)); };
const CID = '11111111-2222-4333-8444-555555555555', CS = 'segredo-ficticio-abcdefghijklmnop', ITAU = 'aaaaaaaa-1111-4222-8333-bbbbbbbbbbbb', XP = 'cccccccc-4444-4555-8666-dddddddddddd';
const fake = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { const j = JSON.parse(b || '{}'); const good = j.clientId === CID && j.clientSecret === CS; res.writeHead(good ? 200 : 401, { 'content-type': 'application/json' }); res.end(JSON.stringify(good ? { apiKey: 'chave-ficticia' } : { message: 'Unauthorized' })); }); });
await new Promise(r => fake.listen(0, '127.0.0.1', r)); const URL_ = `http://127.0.0.1:${fake.address().port}/auth`;
const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mfin-pluggy-')); const bin = path.join(dir, 'bin'); await fs.mkdir(bin);
await fs.writeFile(path.join(bin, 'sudo'), '#!/usr/bin/env bash\n"$@"\n', { mode: 0o755 });           // sem sudo de verdade
await fs.writeFile(path.join(bin, 'systemctl'), '#!/usr/bin/env bash\nexit 0\n', { mode: 0o755 });     // sem reiniciar nada
const script = new URL('./mfin-pluggy.sh', import.meta.url).pathname;
async function run(input) {
  const env = path.join(dir, 'env'); await fs.writeFile(env, 'ANTHROPIC_API_KEY=ficticia\nPLUGGY_ITEMS=antigo\n', { mode: 0o600 });
  return new Promise(resolve => {
    const p = spawn('bash', [script], { env: { ...process.env, PATH: bin + ':' + process.env.PATH, MFIN_ENV: env, PLUGGY_AUTH_URL: URL_ } });
    let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    p.on('close', async code => resolve({ code, out, env: await fs.readFile(env, 'utf8') }));
    p.stdin.end(input.join('\n') + '\n');
  });
}
// 1) caminho normal, com tropeços: Client ID colado com espaços e marcas de colagem; secret vazio na 1ª vez; itemId incompleto
let r = await run([' ' + CID + ' ', '', '\x1b[200~' + CS + '\x1b[201~', 'abc', ITAU, 'Itau', XP + '\r', 'XP', '']);
ok('termina com sucesso', r.code === 0, r.out);
ok('mostra o Client ID mascarado (sem o código inteiro)', r.out.includes('✓ Client ID recebido: 1111…5555') && !r.out.includes(CID));
ok('secret vazio: avisa e pede de novo', r.out.includes('Não chegou nada'));
ok('secret nunca aparece na tela; só o tamanho e o fim', !r.out.includes(CS) && r.out.includes(`(${CS.length} caracteres, termina em …op)`));
ok('itemId incompleto: avisa e pede de novo', r.out.includes('parece incompleto'));
ok('mostra cada banco recebido', r.out.includes('✓ Banco 1: Itau') && r.out.includes('✓ Banco 2: XP'));
ok('confere na Pluggy antes de gravar', r.out.includes('A Pluggy aceitou'));
ok('grava os três dados limpos', r.env.includes(`PLUGGY_CLIENT_ID=${CID}\n`) && r.env.includes(`PLUGGY_CLIENT_SECRET=${CS}\n`) && r.env.includes(`PLUGGY_ITEMS=${ITAU}=Itau,${XP}=XP\n`), r.env);
ok('mantém as outras chaves e troca a configuração antiga', r.env.includes('ANTHROPIC_API_KEY=ficticia') && !r.env.includes('PLUGGY_ITEMS=antigo'));
ok('mensagem final com a quantidade de bancos', r.out.includes('✓ Pluggy configurada com 2 banco(s)'));
// 2) secret errado: a Pluggy recusa e nada é gravado
r = await run([CID, 'outro-segredo-que-nao-confere-123', ITAU, 'Itau', '']);
ok('combinação recusada pela Pluggy: não grava nada', r.code !== 0 && r.out.includes('NÃO aceitou') && r.env.includes('PLUGGY_ITEMS=antigo') && !r.env.includes('PLUGGY_CLIENT_SECRET'), r.out);
// 3) nenhum banco: pede pelo menos um
r = await run([CID, CS, '', ITAU, '', '']);
ok('sem banco nenhum: pede pelo menos um', r.out.includes('pelo menos um banco') && r.code === 0);
fake.close();
console.log(fails ? `${fails} de ${n} testes do mfin-pluggy FALHARAM` : `${n}/${n} testes do mfin-pluggy passaram`); process.exit(fails ? 1 : 0);
