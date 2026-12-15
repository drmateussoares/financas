// Testes dos leitores de PDF com documentos FICTÍCIOS (tests/fixtures/*-ficticio(a).pdf).
// Uso: node tests/pdf.test.mjs
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath } from 'url';
const DIR = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(DIR, '../src'), FX = f => path.join(DIR, 'fixtures', f);
globalThis.MF = {}; for (const f of ['01-core.js', '12-pdf-parse.js']) vm.runInThisContext(fs.readFileSync(path.join(SRC, 'js', f), 'utf8'), { filename: f });
globalThis.DOMMatrix = globalThis.DOMMatrix || class { constructor() { Object.assign(this, { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }); } };
const origWarn = console.warn, origLog = console.log; console.warn = () => {};
const pdfjs = await import(path.join(SRC, 'vendor/pdfjs-6.2.108/pdf.min.mjs'));
pdfjs.GlobalWorkerOptions.workerSrc = path.join(SRC, 'vendor/pdfjs-6.2.108/pdf.worker.min.mjs');
const P = MF.pdfParse;
async function pages(f) { const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(FX(f))), isEvalSupported: false, verbosity: 0 }).promise; const out = [];
  for (let i = 1; i <= doc.numPages; i++) { const tc = await (await doc.getPage(i)).getTextContent(); out.push({ rows: P.toRows(tc.items.map(t => ({ x: t.transform[4], y: t.transform[5], str: t.str }))) }); } return out; }
let n = 0, fails = 0; const ok = (name, c, x = '') => { n++; if (!c) fails++; origLog((c ? '✔ ' : '✘ ') + name + (c ? '' : ' — ' + x)); };
const cc = await pages('contracheque-ficticio.pdf'), cp = P.payslip(cc);
ok('detecta contracheque', P.detect(cc) === 'contracheque');
ok('contracheque: competência jan/2027, mensal', cp.comp === '2027-01' && cp.kind === 'mensal', JSON.stringify([cp.comp, cp.kind]));
ok('contracheque: 6 rubricas (inclui a que tem mês/ano em outra linha)', cp.items.length === 6, cp.items.length);
ok('contracheque: rodapé 11.000 / 4.600 / 6.400 e somas conferem', cp.gross === 11000 && cp.ded === 4600 && cp.net === 6400 && cp.ok);
ok('contracheque: empréstimo com prazo 011', cp.items.some(i => i.code === '526002' && i.prazo === '011' && i.value === 1000 && i.type === 'D'));
const nt = await pages('natalina-ficticia.pdf'), np = P.payslip(nt);
ok('natalina: tipo e competência nov/2026', np.kind === 'natalina' && np.comp === '2026-11', JSON.stringify([np.kind, np.comp]));
ok('natalina: rubricas sem mês/ano e somas conferem', np.items.length === 3 && np.ok && np.net === 3000);
const it = await pages('fatura-itau-ficticia.pdf'), ip = P.itau(it);
ok('detecta fatura Itaú', P.detect(it) === 'itau');
ok('fatura: vencimento e total', ip.due === '2027-02-10' && ip.total === 1400, JSON.stringify([ip.due, ip.total]));
ok('fatura: 3 compras (ignora pagamento e parcelas futuras)', ip.items.length === 3 && ip.ok, JSON.stringify(ip.items));
ok('fatura: ano inferido (dez → ano anterior à emissão)', ip.items.some(i => i.desc === 'LOJA EXEMPLO' && i.date === '2026-12-15' && i.k === 2 && i.N === 5));
ok('fatura: categoria do banco aproveitada', ip.items.find(i => i.desc === 'MERCADO FICTICIO').catHint === 'mercado' && ip.items.find(i => i.desc === 'POSTO FICTICIO').catHint === 'transporte');
const bb = await pages('extrato-bb-ficticio.pdf'), bp = P.bbCdc(bb);
ok('detecta extrato BB', P.detect(bb) === 'bb-cdc');
const f = bp.fields;
ok('BB: taxas, parcelas, saldo e datas', f.rateMonthlyPct === 1.5 && f.rateAnnualPct === 19.56 && f.remaining === 12 && f.balance === 10900 && f.nextDue === '2027-01-20' && f.endYM === '2027-12' && f.payment === 1000 && f.cetAnnualPct === 20.98, JSON.stringify(f));
ok('BB: guarda só o final do contrato', f.contractRef === '…6789');
ok('documento desconhecido → null', P.detect([{ rows: P.toRows([{ x: 0, y: 10, str: 'Um texto qualquer que não é documento conhecido, longo o bastante.' }]) }]) === null);
origLog(`\n${n - fails}/${n} testes de PDF passaram`); process.exit(fails ? 1 : 0);
