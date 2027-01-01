// Testes do Open Finance (piloto) com a Pluggy SIMULADA — dados 100% fictícios, montados em tempo de execução.
import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs/promises';
import { createApp } from './server.mjs'; import { scrub, last4, parseItems , counterpart } from './bank.mjs';
let n = 0, fails = 0; const ok = (name, c, x = '') => { n++; if (!c) fails++; console.log((c ? '✔ ' : '✘ ') + name + (c ? '' : ' — ' + x)); };
const FAKE_CPF = ['123', '456', '789'].join('.') + '-09', FAKE_CARD = Array(4).fill('4111').join(' ');
const I1 = '11111111-1111-4111-8111-111111111111', I2 = '22222222-2222-4222-8222-222222222222';
const calls = []; let authCalls = 0;
const J = (status, body) => ({ ok: status < 400, status, json: async () => body });
const pluggy = async (url, opt = {}) => {
  const u = new URL(url); calls.push({ path: u.pathname + u.search, key: (opt.headers || {})['x-api-key'] || null, method: opt.method || 'GET' });
  if (u.pathname === '/auth') { authCalls++; const b = JSON.parse(opt.body); return b.clientSecret === 'segredo-teste' ? J(200, { apiKey: 'chave-temporaria' }) : J(401, {}); }
  if ((opt.headers || {})['x-api-key'] !== 'chave-temporaria') return J(401, {});
  if (u.pathname === '/items/' + I1) return J(200, { id: I1, connector: { id: 200, name: 'MeuPluggy' }, status: 'UPDATED', executionStatus: 'SUCCESS', lastUpdatedAt: '2026-12-20T06:00:00.000Z' });
  if (u.pathname === '/items/' + I2) return J(404, {});
  if (u.pathname === '/accounts') return J(200, { page: 1, totalPages: 1, total: 2, results: [
    { id: 'acc-bank', type: 'BANK', subtype: 'CHECKING_ACCOUNT', number: '0001/12345-6', name: 'Conta Corrente', marketingName: 'Conta Exemplo', balance: 1500.5, currencyCode: 'BRL', taxNumber: FAKE_CPF, owner: 'PESSOA EXEMPLO', bankData: { transferNumber: '0001/123456', automaticallyInvestedBalance: 200 } },
    { id: 'acc-card', type: 'CREDIT', subtype: 'CREDIT_CARD', number: '9876', name: 'Cartão Exemplo', balance: 800, currencyCode: 'BRL', creditData: { brand: 'VISA', creditLimit: 10000, availableCreditLimit: 9200, balanceCloseDate: '2026-12-28', balanceDueDate: '2027-01-05', minimumPayment: 120 } }] });
  if (u.pathname === '/v2/transactions') {
    const acc = u.searchParams.get('accountId');
    if (acc === 'acc-bank' && !u.searchParams.get('after')) return J(200, { results: [{ id: 't1', date: '2026-12-01T00:00:00.000Z', description: 'PIX RECEBIDO ' + FAKE_CPF, amount: 300, type: 'CREDIT', status: 'POSTED', paymentData: { payer: { name: 'Fulana Exemplo', documentNumber: { value: FAKE_CPF } }, receiver: { name: 'Outra', documentNumber: { value: '99999999999' } } } }], next: '?accountId=acc-bank&after=c2' });
    if (acc === 'acc-bank') return J(200, { results: [{ id: 't2', date: '2026-12-02T00:00:00.000Z', description: 'MERCADO EXEMPLO', amount: -80.25, type: 'DEBIT', status: 'POSTED' }], next: null });
    return J(200, { results: [{ id: 't3', date: '2026-12-10T00:00:00.000Z', description: 'LOJA EXEMPLO 2/3', amount: 100, type: 'DEBIT', status: 'POSTED', creditCardMetadata: { installmentNumber: 2, totalInstallments: 3, purchaseDate: '2026-11-10T00:00:00.000Z', cardNumber: FAKE_CARD, billId: 'b1' } }], next: null });
  }
  if (u.pathname === '/bills') return J(200, { page: 1, totalPages: 1, results: [{ id: 'b1', dueDate: '2027-01-05T00:00:00.000Z', billClosingDate: '2026-12-28T00:00:00.000Z', totalAmount: 800, minimumPaymentAmount: 120 }] });
  if (u.pathname === '/investments') return J(200, { page: 1, totalPages: 1, results: [{ id: 'inv1', type: 'FIXED_INCOME', subtype: 'CDB', name: 'CDB EXEMPLO', code: 'CDB123', balance: 5000.1, amount: 4800, quantity: 1, value: 4800, currencyCode: 'BRL', status: 'ACTIVE', owner: 'PESSOA EXEMPLO' }] });
  if (u.pathname === '/loans') return J(200, { page: 1, totalPages: 1, results: [{ id: 'l1', productName: 'CRÉDITO PESSOAL CONSIGNADO', contractNumber: '9988776655', ipocCode: 'X1', contractAmount: 50000, CET: 0.2, installments: { totalNumberOfInstallments: 60, paidInstallments: 20, dueInstallments: 40, pastDueInstallments: 0 }, payments: { contractOutstandingBalance: 35000 }, interestRates: [{ taxType: 'NOMINAL', taxPeriodicity: 'AM', preFixedRate: 0.015 }], cnpjConsignee: '0000000000' + '0191' }] });
  return J(404, {});
};
const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mfin-bank-'));
await fs.writeFile(path.join(dir, 'devices.json'), JSON.stringify({ devices: [{ id: 'd1', name: 'teste', tokenHash: (await import('node:crypto')).createHash('sha256').update('T'.repeat(43)).digest('hex') }] }));
const mk = extra => createApp({ dataDir: dir, apiKey: '', log: () => {}, bankFetch: pluggy, pluggyClientId: 'cid', pluggyClientSecret: 'segredo-teste', pluggyItems: `${I1}=Banco Exemplo,${I2}`, ...extra });
const serve = async app => { const s = http.createServer(app); await new Promise(r => s.listen(0, '127.0.0.1', r)); return s; };
const app1 = mk(); const srv = await serve(app1); const base = `http://127.0.0.1:${srv.address().port}`;
const get = async (p, token = 'T'.repeat(43)) => { const r = await fetch(base + p, { headers: { origin: 'https://drmateussoares.github.io', ...(token ? { authorization: 'Bearer ' + token } : {}) } }); return { status: r.status, j: await r.json().catch(() => null) }; };

ok('parseItems: IDs com rótulo opcional; ignora lixo', JSON.stringify(parseItems(`${I1}=Itaú, ${I2},abc`)) === JSON.stringify([{ id: I1, label: 'Itaú' }, { id: I2, label: null }]));
ok('last4 guarda só os 4 últimos dígitos', last4('0001/12345-6') === '3456' && last4('12') === null);
ok('scrub remove CPF em texto e campos pessoais', !JSON.stringify(scrub({ owner: 'X', d: 'CPF ' + FAKE_CPF, n: FAKE_CARD })).match(/PESSOA|123\.456|4111/) );
ok('health informa Open Finance configurado', (await get('/health', '')).j.bank === true);
ok('sem pareamento: /v1/bank recusa', (await get('/v1/bank', '')).status === 401);
const r = await get('/v1/bank?from=2026-09-01');
ok('busca responde 200', r.status === 200, JSON.stringify(r.j));
const it = r.j.items[0], raw = JSON.stringify(r.j);
ok('banco 1: rótulo, status e última atualização', it.ok && it.institution === 'Banco Exemplo' && it.status === 'UPDATED' && it.lastUpdatedAt);
const bank = it.accounts.find(a => a.type === 'BANK'), card = it.accounts.find(a => a.type === 'CREDIT');
ok('conta: saldo e só os 4 últimos dígitos', bank.balance === 1500.5 && bank.last4 === '3456' && bank.name === 'Conta Exemplo');
ok('lançamentos: segue o cursor (2 páginas)', bank.transactions.length === 2 && bank.transactions[1].amount === -80.25);
ok('Pix: nome de quem enviou, sem o documento', bank.transactions[0].party === 'Fulana Exemplo' && !bank.transactions[0].self && !JSON.stringify(bank).includes('99999999999'));
ok('Pix entre contas da mesma pessoa é marcado, sem devolver o CPF', counterpart({ type: 'DEBIT', paymentData: { payer: { documentNumber: { value: FAKE_CPF } }, receiver: { name: 'X', documentNumber: { value: FAKE_CPF } } } }).self === true);
{ const c = counterpart({ type: 'CREDIT', paymentData: { reason: 'Parte do aluguel', payer: { documentNumber: { value: FAKE_CPF }, routingNumber: '001' }, receiver: {} } }); ok('mensagem do Pix e banco de origem seguem, sem documento', c.note === 'Parte do aluguel' && c.bankCode === '001' && !JSON.stringify(c).includes(FAKE_CPF)); }
ok('cartão: limite, vencimento e fatura', card.credit.limit === 10000 && card.credit.dueDate === '2027-01-05' && card.bills[0].total === 800 && card.bills[0].dueDate === '2027-01-05');
ok('cartão: parcela 2/3, data da compra e fatura do lançamento', card.transactions[0].card.k === 2 && card.transactions[0].card.N === 3 && card.transactions[0].card.purchaseDate === '2026-11-10' && card.transactions[0].card.billId === 'b1');
ok('investimento: tipo, nome, saldo', it.investments[0].subtype === 'CDB' && it.investments[0].balance === 5000.1);
ok('empréstimo: parcelas pagas/total, saldo devedor, contrato só com 4 dígitos', it.loans[0].total === 60 && it.loans[0].paid === 20 && it.loans[0].outstanding === 35000 && it.loans[0].contractLast4 === '6655');
ok('dados pessoais removidos (CPF, titular, número completo de conta/cartão, CNPJ, dados do pagador)', !/123\.456\.789|PESSOA EXEMPLO|4111|12345-6|00000000000191|documentNumber|taxNumber|cardNumber|owner|ipocCode/.test(raw.replace(/"(id|itemId|accountId|billId)":"[0-9a-f-]+"/g, '')), raw.slice(0, 400));
ok('IDs técnicos (UUID cheio de dígitos) chegam intactos — não confundidos com cartão', it.id === I1 && r.j.items[1].id === I2, it.id);
ok('banco 2 com erro não derruba o banco 1', r.j.items[1].ok === false && /não encontrado/.test(r.j.items[1].error));
ok('só leitura: nenhuma chamada além de /auth é POST; nenhuma rota de pagamento', calls.every(c => c.method === 'GET' || c.path === '/auth') && !calls.some(c => /payment|transfer|pix/i.test(c.path)));
ok('lançamentos pela rota nova (/v2/transactions), nunca a antiga', calls.some(c => c.path.startsWith('/v2/transactions')) && !calls.some(c => c.path.startsWith('/transactions')));
await get('/v1/bank'); ok('chave temporária da Pluggy é reaproveitada (1 login)', authCalls === 1, String(authCalls));
const c0 = calls.length; await get('/v1/bank?from=2000-01-01'); const d = calls.slice(c0).find(c => c.path.startsWith('/v2/transactions')); ok('período limitado a 365 dias', d && !/dateFrom=2000/.test(d.path), d && d.path);
await app1.flush(); { const left = await fs.readdir(dir); ok('nada dos bancos é gravado no servidor', left.every(f => f === 'devices.json'), left.join()); }
srv.close();
const s2 = await serve(mk({ pluggyClientSecret: 'errado' })); const b2 = `http://127.0.0.1:${s2.address().port}`;
const r2 = await (await fetch(b2 + '/v1/bank', { headers: { authorization: 'Bearer ' + 'T'.repeat(43) } })).json();
ok('credenciais da Pluggy erradas: mensagem clara, sem expor o segredo', r2.items && r2.items[0].error === 'Credenciais da Pluggy recusadas.' && r2.items[0].errorCode === 'auth' && !JSON.stringify(r2).includes('errado'));
s2.close();
{ // chaves certas, mas um banco não liberado para a API (Conexões na API desmarcada) e uma chave temporária vencida
  const { createBank } = await import('./bank.mjs'); const I3 = '33333333-3333-4333-8333-333333333333'; let auths = 0, expiredOnce = true;
  const f = async (url, opt = {}) => { const u = new URL(url); if (u.pathname === '/auth') { auths++; return J(200, { apiKey: 'k' + auths }); }
    if (u.pathname === '/items/' + I3) return J(401, {});
    if (u.pathname === '/items/' + I1 && expiredOnce) { expiredOnce = false; return J(401, {}); }
    return pluggy(url, { ...opt, headers: { ...(opt.headers || {}), 'x-api-key': 'chave-temporaria' } }); };
  const bk = createBank({ clientId: 'c', clientSecret: 's', items: [{ id: I1, label: 'Banco A' }, { id: I3, label: 'Banco B' }], fetch: f });
  const out = await bk.sync('2026-12-01'); const a = out.items.find(i => i.id === I1), b = out.items.find(i => i.id === I3);
  ok('chave temporária vencida no meio: renova e tenta de novo (o banco chega normalmente)', a.ok && auths >= 2, JSON.stringify(a).slice(0, 200));
  ok('banco não liberado para a API: diz isso (não "credenciais recusadas")', !b.ok && b.errorCode === 'not_shared' && /Conexões na API/.test(b.error), JSON.stringify(b));
}
const s3 = await serve(createApp({ dataDir: dir, apiKey: '', log: () => {}, pluggyClientId: '', pluggyClientSecret: '', pluggyItems: '' })); const b3 = `http://127.0.0.1:${s3.address().port}`;
ok('sem configuração: 503 com instrução (sudo mfin-pluggy)', (await fetch(b3 + '/v1/bank', { headers: { authorization: 'Bearer ' + 'T'.repeat(43) } })).status === 503);
s3.close();
{ // carteira de Bitcoin: só aparelho pareado, só chave pública, sem registro
  const logs = []; const s4 = await serve(createApp({ dataDir: dir, apiKey: '', log: x => logs.push(JSON.stringify(x)), btcFetch: async () => J(200, { chain_stats: { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 }, mempool_stats: { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 } }) })); const b4 = `http://127.0.0.1:${s4.address().port}/v1/btc`, A = 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu';
  const call = (keys, t = 'T'.repeat(43)) => fetch(b4, { method: 'POST', headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: JSON.stringify({ keys }) });
  ok('carteira: sem pareamento, 401', (await call([A], '')).status === 401); const r = await call([A]), j = await r.json(); ok('carteira: endereço público devolve o saldo', r.status === 200 && j.btc === 0, JSON.stringify(j));
  const s = await call(['abandon '.repeat(11) + 'about']); ok('carteira: frase de recuperação é recusada', s.status === 400); ok('carteira: nada de chave nem endereço no registro', !logs.some(l => l.includes(A) || /abandon/.test(l))); s4.close(); }
await fs.rm(dir, { recursive: true, force: true });
console.log(`\n${n - fails}/${n} testes do Open Finance passaram`); process.exit(fails ? 1 : 0);
