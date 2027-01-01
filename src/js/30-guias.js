/* =====================================================================
 * GUIAS E BOLETOS — uma conta por boleto, com valor que muda todo mês.
 * expense.revTax = 1 (mensal) ou 3 (trimestral): imposto sobre o faturamento
 *   da empresa. Aparece em Pagamentos e na Liquidez, mas não soma nas despesas:
 *   a receita já é contada sem ele.
 * expense.dues[mês] = vencimento daquele mês, quando a guia traz outro dia.
 * expense.single = true: a pessoa disse que é uma conta só (não sugerir separar).
 * O código de barras é lido na hora e nunca é guardado.
 * ===================================================================== */
MF.bills = (() => {
  'use strict';
  const U = MF.util, UI = MF.ui, { h, btn } = UI, S = () => MF.session.state, M = (...a) => MF.app.mutate(...a), P = MF.pdfParse;
  const PART = { 2172: 'cofins', 8109: 'pis', 2089: 'irpj', 2372: 'csll' };
  const TAX = [['', 'Não'], ['1', 'Sim, todo mês'], ['3', 'Sim, por trimestre']], QUARTER = [1, 4, 7, 10];
  const KINDS = [['fat1', 'Imposto do faturamento, mensal'], ['fat3', 'Imposto do faturamento, trimestral'], ['pro', 'Custo da empresa (ex.: contador)'], ['pf', 'Conta pessoal ou da casa']], ONCE = ['once', 'Só esta vez'];
  const COVERS = 'Imposto sobre o faturamento aparece nos pagamentos do mês, mas não soma nas despesas, porque a receita já é contada sem ele.';
  const WORK = /contador|contabil/, HOME = /esocial|\bfgts\b|(encargo|guia|inss|boleto|imposto|recolhimento).*(empregad|domestic)|(empregad|domestic).*(encargo|guia|inss|boleto|imposto)/, SKIP = /^(conta|contas|boleto|guia|imposto|impostos|empresa|mensal|servico|servicos|custo|custos|despesa|despesas|darf|ltda|salario)$/;
  const nat = n => { const t = U.norm(n || ''); return MF.engine.taxNature(t) || (HOME.test(t) ? 'esocial' : WORK.test(t) ? 'contador' : null); };
  const words = t => U.norm(t || '').split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !SKIP.test(w)), live = (e, ym) => e.active !== false && (!e.endYM || e.endYM >= ym);
  /** Conta já cadastrada que é a mesma coisa (mesmo imposto, mesmo serviço ou mesmo nome). */
  function twin(s, name, but, ym = U.ymNow()) { const n = nat(name), W = words(name), L = s.expenses.filter(e => e.id !== but && live(e, ym)); return (n && L.find(e => nat(e.name) === n)) || (W.length && L.find(e => { const V = words(e.name); return V.length && W.every(w => V.includes(w)); })) || null; }
  const payMonth = (e, ym) => { let m = ym; for (let i = 0; i < 12 && e.months && e.months.length && !e.months.includes(Number(m.slice(5))); i++) m = U.addM(m, 1); return m; };
  function setTax(st, id, v) { const e = st.expenses.find(x => x.id === id), n = Number(v) || 0; if (!e) return; if (!n) { delete e.revTax; return; } e.revTax = n; e.variable = true; e.actuals = e.actuals || {}; e.scope = 'profissional'; e.partnerShare = 0; e.growth = 'nenhum'; if (n === 3 && !(e.months && e.months.length)) e.months = [...QUARTER]; }
  function setMonth(e, ym, v, due, sum) { if (U.isNum(v)) { e.variable = true; e.growth = 'nenhum'; e.actuals = e.actuals || {}; e.actuals[ym] = U.r2(v + (sum ? e.actuals[ym] || 0 : 0)); } if (due && U.ymOf(due) === ym) { const d = Number(due.slice(8, 10)); if (!e.dueDay) e.dueDay = d; if (e.dueDay !== d) (e.dues = e.dues || {})[ym] = due; else if (e.dues) delete e.dues[ym]; } }
  const catOf = (st, k) => { const id = /^fat/.test(k) ? 'impostos' : 'contas'; return st.categories.some(c => c.id === id) ? id : 'outros'; };
  /** Cria a conta. Sem valor informado, ela nasce "a informar": nada é estimado. */
  function make(st, { name, kind, v, day, ym }) {
    const e = { id: U.uid(), name: name.trim(), amount: 0, category: catOf(st, kind), scope: kind === 'pf' || kind === 'once' ? 'pessoal' : 'profissional', partnerShare: 0, growth: 'nenhum', variable: true, actuals: {}, dueDay: day || null, months: [], active: true, startYM: ym, prov: 'inf' };
    st.expenses.push(e); if (/^fat/.test(kind)) setTax(st, e.id, kind.slice(3)); if (kind === 'once') e.endYM = ym;
    if (v > 0) { const m = kind === 'once' ? ym : payMonth(e, ym); e.amount = v; e.actuals[m] = v; } return e;
  }
  const linked = (st, ids, ym) => { MF.pay.auto(st); return ids.filter(id => ((st.payLinks || {})[`exp:${id}:${ym}`] || {}).tx).length; };

  /* ------------------------------ separar ------------------------------ */
  async function split(id) {
    const s = S(), old = s.expenses.find(e => e.id === id), ym = U.ymNow(), prev = U.addM(ym, -1); if (!old) return false; const was = MF.engine.expensesFor(s, ym), it = [...was.items, ...was.taxes].find(x => x.e.id === id), had = it ? it.gross : Number(old.amount) || 0;
    const guides = (s.taxPayments || []).map(t => ({ t, n: MF.engine.taxNature([t.type, ...(t.items || []).map(i => i.desc)].join(' ')) })), read = n => { const x = guides.filter(g => g.t.ym === prev && g.n === n), d = x.find(g => g.t.dueDate && U.ymOf(g.t.dueDate) === ym); return { v: x.length ? U.r2(U.sum(x, g => g.t.total)) : null, day: d ? Number(d.t.dueDate.slice(8, 10)) : null }; };
    const T = { presumido: [['ISS', 'fat1', 'iss'], ['PIS e COFINS (DARF)', 'fat1', 'fed'], ['IRPJ e CSLL (DARF)', 'fat3', null]], simples: [['DAS (Simples Nacional)', 'fat1', 'das']], branco: [['', old.scope === 'profissional' ? 'pro' : 'pf', null], ['', old.scope === 'profissional' ? 'pro' : 'pf', null]] };
    let rows = []; const use = k => { rows = T[k].map(([name, kind, n]) => ({ name, kind, v: null, day: null, ...(n ? read(n) : {}) })); if (k !== 'branco' && !twin(s, 'Contador', id)) rows.push({ name: 'Contador', kind: 'pro', v: null, day: null }); };
    use(old.scope !== 'profissional' ? 'branco' : guides.some(g => g.n === 'das') ? 'simples' : 'presumido');
    const list = h('div', { class: 'bl-l' }), foot = h('p', { class: 'bl-f', 'aria-live': 'polite' }), apart = s.expenses.filter(e => e.id !== id && live(e, ym) && (e.scope === 'profissional' || nat(e.name)));
    const sum = () => { const F = rows.filter(r => r.name.trim() && r.v > 0), t = U.r2(U.sum(F, r => r.v)), d = U.r2(had - t); foot.textContent = `Soma das contas: ${U.brl(t)}. "${old.name}" tinha ${U.brl(had)}${Math.abs(d) < 0.01 ? '.' : d > 0 ? `: faltam ${U.brl(d)}. Pode ser uma conta que ainda não está na lista ou um valor que estava a mais.` : `: ${U.brl(-d)} a mais.`}`; };
    const draw = () => { list.replaceChildren(...rows.map((r, i) => { const tw = r.name.trim() ? twin(s, r.name, id) : null, F = (l, el, c) => h('label', { class: 'fld ' + (c || '') }, h('span', null, l), el);
      return h('fieldset', { class: 'bl-r' }, h('legend', { class: 'sr-only' }, `Conta ${i + 1}`), F('Conta', UI.input('text', r.name, v => { r.name = v || ''; draw(); }, { placeholder: 'ex.: Contador' }), 'n'), F('Tipo', UI.input('select', r.kind, v => { r.kind = v; }, { options: KINDS }), 'k'), F(r.kind === 'fat3' ? 'Valor da próxima guia' : `Valor de ${U.ymLabel(ym)}`, UI.input('money', r.v, v => { r.v = v; sum(); })), F('Dia', UI.input('day', r.day, v => { r.day = v; })),
        btn('Tirar', () => { rows.splice(i, 1); draw(); }, 'sm ghost'), tw ? h('small', { class: 'full' }, `Já existe "${tw.name}". O valor vai para ela, sem criar outra.`) : null); })); sum(); };
    draw(); const body = h('div', { class: 'bl' }, h('p', null, `"${old.name}" vira uma conta para cada boleto. O valor de cada uma muda todo mês. Se não souber algum, deixe vazio e informe quando a guia chegar.`),
      old.scope === 'profissional' ? h('div', { class: 'btns' }, btn('Lucro presumido', () => { use('presumido'); draw(); }, 'sm'), btn('Simples Nacional', () => { use('simples'); draw(); }, 'sm'), btn('Em branco', () => { use('branco'); draw(); }, 'sm')) : null,
      list, h('div', { class: 'btns' }, btn('Mais uma conta', () => { rows.push({ name: '', kind: old.scope === 'profissional' ? 'pro' : 'pf', v: null, day: null }); draw(); }, 'sm', 'plus')), foot,
      apart.length ? h('p', { class: 'muted' }, `Já cadastradas à parte, não repita: ${apart.map(e => e.name).join(', ')}.`) : null, h('p', { class: 'muted' }, `${COVERS} "${old.name}" fica guardada até ${U.ymLabel(prev)}.`));
    const ok = await UI.modal(`Separar ${old.name}`, body, [{ label: 'Cancelar', value: false }, { label: 'Separar', cls: 'primary', value: true, validate: () => { document.activeElement && document.activeElement.blur(); if (rows.some(r => r.name.trim())) return true; UI.toast('Escreva o nome de pelo menos uma conta.', 'err'); return false; } }], { wide: true });
    if (!ok) return false; const L = rows.filter(r => r.name.trim()); let n = 0; const ids = []; MF.uiState.payYM = ym;
    M(`${old.name}: separada em ${L.length} contas`, st => {
      const o = st.expenses.find(e => e.id === id); MF.pay.undo(st, `exp:${id}:${ym}`); if (o.startYM && o.startYM >= ym) o.active = false; else o.endYM = prev;
      for (const r of L) { const tw = twin(st, r.name, id); if (tw) { if (r.v > 0) { const m = payMonth(tw, ym); setMonth(tw, m, r.v); } if (r.day) tw.dueDay = r.day; if (/^fat/.test(r.kind) && !tw.revTax) setTax(st, tw.id, r.kind.slice(3)); ids.push(tw.id); } else ids.push(make(st, { ...r, ym }).id); }
      n = linked(st, ids, ym);
    });
    UI.toast(`Pronto: ${L.length} ${L.length === 1 ? 'conta' : 'contas'} no lugar de "${old.name}".${n ? ` ${n === 1 ? 'Uma já foi ligada' : `${n} já foram ligadas`} ao pagamento no banco.` : ' Toque em "Paguei" em cada uma para ligar ao banco.'}`, 'ok', 8000); return true;
  }
  /** Aviso: uma conta fixa que parece somar vários impostos e custos da empresa. */
  function hint(s) {
    const e = s.expenses.find(x => live(x, U.ymNow()) && !x.revTax && !x.single && !nat(x.name) && /impost|tribut|\bguias?\b|administrativ|(custos?|despesas?|gastos?|contas?) (da |do |de )?(pj|empresa|cnpj)/.test(U.norm(x.name))); if (!e) return null;
    return h('div', { class: 'banner info bl-h' }, h('span', null, h('b', null, `"${e.name}" junta mais de um boleto? `), 'Separe para acompanhar e ligar cada um ao banco. Imposto sobre o faturamento dentro dela está sendo descontado duas vezes.'), h('div', { class: 'btns' }, btn('Separar', () => split(e.id), 'sm primary'), btn('É uma conta só', () => M(`${e.name}: conta única`, st => { st.expenses.find(x => x.id === e.id).single = true; }), 'sm ghost')));
  }

  /* ---------------------- valor e vencimento do mês ---------------------- */
  async function adjust(key) {
    const it = MF.pay.find(S(), key); if (!it) return false; if (it.done && it.at) return MF.pay.choose(key); if (it.parts) return MF.valor.open(it.id, it.ym); const e = it.x, fixed = !e.variable;
    const v = await UI.form(`${e.name}, ${U.ymLabel(it.ym)}`, [{ key: 'v', label: 'Valor', type: 'money', required: true }, { key: 'due', label: 'Vencimento', type: 'date', help: `Um dia de ${U.ymLong(it.ym)}.` }, ...(fixed ? [{ key: 'all', label: 'Vale deste mês em diante', type: 'bool', full: true, help: 'Desmarque se o valor muda todo mês.' }] : [])], { v: it.v > 0 ? it.v : null, due: it.due, all: true });
    if (!v) return false; const off = v.due && U.ymOf(v.due) !== it.ym;
    M(`${e.name}: ${U.brl(v.v)} em ${U.ymLabel(it.ym)}`, st => { const x = st.expenses.find(y => y.id === e.id); if (fixed && v.all) { MF.engine.setRate(x, v.v, it.ym); setMonth(x, it.ym, null, off ? null : v.due); } else setMonth(x, it.ym, v.v, off ? null : v.due); MF.pay.auto(st); });
    UI.toast(off ? `Valor salvo. O vencimento não mudou: escolha um dia de ${U.ymLong(it.ym)}.` : 'Salvo.', off ? 'info' : 'ok'); return true;
  }
  /** Guia lida por IA que é de uma conta já separada: leva o valor para o mês em que ela vence. */
  function fill(st, comp, type, items, total, due) { const n = MF.engine.taxNature([type, ...(items || []).map(i => i.desc)].join(' ')), e = n && st.expenses.find(x => x.revTax && live(x, comp) && MF.engine.taxNature(x.name) === n), ym = due ? U.ymOf(due) : U.addM(comp, 1); if (e && !U.isNum((e.actuals || {})[ym])) { setMonth(e, ym, total, due); MF.pay.auto(st); } }

  /* ------------------------- ler guia ou boleto ------------------------- */
  /* ------------------------ histórico de faturas ------------------------ */
  const KIND = { luz: [/energia|eletric|\bluz\b|neoenergia|enel|cemig|copel|equatorial|\bceb\b/, 'Energia elétrica'], agua: [/\bagua\b|caesb|sabesp|copasa|saneament|esgoto/, 'Água'], gas: [/\bgas\b|comgas/, 'Gás'] };
  /** Guarda o valor real de cada mês, só do início do uso do app para cá. */
  async function history(b) {
    const s = S(), k = KIND[b.kind], cur = U.ymNow(), L = s.expenses.filter(e => live(e, cur) && !e.revTax), hit = k && L.find(e => k[0].test(U.norm(e.name))), first = MF.passado.first(s), last = b.rows[b.rows.length - 1];
    const v = await UI.form('Histórico de faturas', [{ key: 'to', label: 'De qual conta é', type: 'select', full: true, options: [['new', `Criar "${k ? k[1] : 'Nova conta'}"`], ...L.map(e => [e.id, e.name])] }, { key: 'from', label: 'Seu primeiro mês no Lobeira', type: 'ym', required: true, full: true, help: `Faturas de antes desse mês não entram. A lista tem ${b.rows.length}, de ${U.ymLabel(b.rows[0].ym)} a ${U.ymLabel(last.ym)}.` }], { to: hit ? hit.id : 'new', from: first });
    if (!v) return false; const R = b.rows.filter(r => r.ym >= v.from); if (!R.length) { UI.toast(`Nenhuma fatura a partir de ${U.ymLabel(v.from)}.`, 'info'); return false; }
    const used = new Set(), K = R.map(r => { const p = r.paid ? U.ymOf(r.paid) : r.ym, y = !used.has(p) && p >= v.from ? p : r.ym; used.add(y); return { ...r, at: y }; });
    M(`Histórico de faturas: ${K.length} meses`, st => { st.meta.startYM = v.from; let e = st.expenses.find(x => x.id === v.to); if (!e) { e = make(st, { name: k ? k[1] : 'Conta', kind: 'pf', v: last.v, day: null, ym: cur }); e.startYM = v.from; e.actuals = {}; } e.variable = true; e.growth = 'nenhum'; e.actuals = e.actuals || {};
      for (const r of K) { e.actuals[r.at] = r.v; const key = `exp:${e.id}:${r.at}`; if (r.paid && !st.paidMarks[key] && r.at < cur) st.paidMarks[key] = r.paid; } });
    UI.toast(`Guardei ${K.length} ${K.length === 1 ? 'mês' : 'meses'}. O próximo repete ${U.brl(last.v)} até a fatura chegar.`, 'ok', 7000); return true;
  }
  async function read() {
    let code = null; const inp = UI.input('text', '', () => { }, { placeholder: 'números do código de barras', label: 'Código do boleto' }); inp.inputMode = 'numeric'; inp.autocomplete = 'off';
    const r = await UI.modal('Ler guia ou boleto', h('div', { class: 'bl' }, h('p', null, 'Escolha o PDF, ou cole a linha de números do boleto. O app tira o valor e o vencimento ali mesmo, no aparelho.'), h('label', { class: 'fld' }, h('span', null, 'Números do boleto'), inp)), [{ label: 'Cancelar', value: null }, { label: 'Escolher PDF', value: 'pdf' }, { label: 'Ler números', cls: 'primary', value: 'code', validate: () => { code = P.payCode(inp.value); if (code) return true; UI.toast('Esses números não formam um código de boleto válido. Confira se copiou todos.', 'err'); return false; } }]);
    if (r === 'code') return receive({ ...code, name: '', kind: 'pf', nature: null }); if (r !== 'pdf') return false;
    const f = await UI.pickFile('application/pdf,.pdf'); return f ? MF.pdfImport.handle(f) : false;
  }
  /** Boleto de quem não diz o que faz: já veio dele antes, ou só uma conta tem este valor e vence perto. */
  const byIssuer = (L, b) => { if (!b.issuer) return null; const k = U.norm(b.issuer), A = L.filter(e => e.issuer && U.norm(e.issuer) === k); if (A.length === 1) return A[0]; const d = b.due ? Number(b.due.slice(8, 10)) : null, C = L.filter(e => !e.issuer && !e.revTax && b.v > 0 && Math.abs((Number(e.amount) || 0) - b.v) < 0.005 && (!e.dueDay || !d || Math.abs(e.dueDay - d) <= 5)); return C.length === 1 ? C[0] : null; };
  async function receive(b) {
    const s = S(), base = b.due ? U.ymOf(b.due) : U.ymNow(), L = s.expenses.filter(e => live(e, base)), tw = b.t13 ? null : byIssuer(L, b) || (b.nature && L.find(e => nat(e.name) === b.nature)) || (b.name && twin(s, b.name, null, base)), now = tw && U.isNum((tw.actuals || {})[base]) ? tw.actuals[base] : null;
    const v = await UI.form(b.type === 'guia' ? 'Guia lida' : 'Boleto lido', [{ key: 'v', label: 'Valor', type: 'money', required: true }, { key: 'due', label: 'Vencimento', type: 'date', required: true }, { key: 'to', label: 'De qual conta é?', type: 'select', full: true, options: [['new', 'Conta nova'], ...L.map(e => [e.id, e.name])], help: [b.issuer ? `Emitido por ${b.issuer}.` : '', b.comp ? `Referente a ${U.ymLabel(b.comp)}.` : ''].filter(Boolean).join(' ') }, ...(now !== null && Math.abs(now - (b.v || 0)) > 0.005 ? [{ key: 'sum', label: `Somar aos ${U.brl(now)} que já estão em ${U.ymLabel(base)}`, type: 'bool', full: true, help: 'Marque se são duas guias da mesma conta no mês.' }] : []), { type: 'section', label: 'Se for conta nova' }, { key: 'name', label: 'Nome', placeholder: 'ex.: Contador' }, { key: 'kind', label: 'Tipo', type: 'select', options: [...KINDS, ONCE], help: COVERS }], { v: b.v, due: b.due, to: tw ? tw.id : 'new', name: b.name, kind: b.kind });
    if (!v) return false; const ym = U.ymOf(v.due), day = Number(v.due.slice(8, 10)); let id = v.to, name = v.name; if (id === 'new' && !String(name || '').trim()) name = 'Boleto'; let n = 0;
    if (ym >= U.addM(U.ymNow(), -1) && ym <= U.addM(U.ymNow(), 1)) MF.uiState.payYM = ym;
    M(`Guia ou boleto: ${id === 'new' ? name : s.expenses.find(e => e.id === id).name} ${U.brl(v.v)}`, st => { if (id === 'new') { const e = make(st, { name, kind: v.kind, v: v.v, day, ym }); if (v.kind === 'fat3') { e.months = [0, 3, 6, 9].map(k => (Number(ym.slice(5)) - 1 + k) % 12 + 1).sort((a, c) => a - c); e.actuals = { [ym]: v.v }; } id = e.id; } else setMonth(st.expenses.find(e => e.id === id), ym, v.v, v.due, v.sum); const x = st.expenses.find(e => e.id === id); if (b.issuer) x.issuer = b.issuer; const fed = (b.items || []).filter(i => PART[i.code]); if (fed.length && x.revTax) (x.taxParts = x.taxParts || {})[ym] = Object.fromEntries(fed.map(i => [PART[i.code], i.v])); n = linked(st, [id], ym); });
    const e = S().expenses.find(x => x.id === id);
    UI.toast(`${e.name}: ${U.brl(v.v)}, vence em ${U.fmtDate(v.due)}.${n ? ' Pagamento achado no banco e ligado.' : ''}${b.inss ? ' A guia inclui um valor de INSS; ele ficou junto.' : ''}`, 'ok', 8000); return true;
  }
  return { history, nat, TAX, split, hint, adjust, fill, read, receive, setTax, twin };
})();
