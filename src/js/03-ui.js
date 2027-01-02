/* =====================================================================
 * UI — construção de DOM segura (sempre textContent, nunca innerHTML),
 * ícones, modais, formulários, tabela editável e gráficos SVG próprios.
 * ===================================================================== */
MF.ui = (() => {
  const U = MF.util, SVGNS = 'http://www.w3.org/2000/svg';
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else if (k === 'style') Object.assign(el.style, v.background ? { ...v, background: tone(v.background) } : v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k in el && k !== 'list' && k !== 'form' && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    append(el, kids); return el;
  }
  /** "3 item(ns) novo(s)" → "3 itens novos"; "1 item(ns) novo(s)" → "1 item novo". O número que vale é o último antes da palavra. */
  const PL = /(^|[\s(,.:;])(\d+)(?=\s+[a-zà-ú])|([A-Za-zÀ-ú]*)\((s|es|is|ns|ões|m)\)/gi;
  function plural(t) { if (!/[a-zà-ú]\((s|es|is|ns|ões|m)\)/i.test(t)) return t; let n = 2; return t.replace(PL, (all, b, num, w, end) => { if (num !== undefined) { n = Number(num); return all; } if (!w) return all; if (n === 1) return w; return end === 'ões' ? w.replace(/ão$/, 'ões') : end === 'ns' ? w.replace(/m$/, 'ns') : end === 'is' ? w.replace(/(ível|ável|al|el|l)$/, x => ({ 'ível': 'íveis', 'ável': 'áveis', al: 'ais', el: 'éis', l: 'is' })[x]) : end === 'es' && /ês$/.test(w) ? w.replace(/ês$/, 'eses') : w + end; }); }
  function append(el, kids) {
    for (const c of kids.flat(Infinity)) { if (c === null || c === undefined || c === false) continue; el.appendChild(c instanceof Node ? c : document.createTextNode(plural(String(c)))); }
    return el;
  }
  /** Paleta dos gráficos: tons minerais, legíveis no diurno e no noturno (as cores gravadas nos dados não mudam). */
  const TONES = {'#2563eb':'#5b83a6','#1e3a8a':'#4a6c90','#60a5fa':'#86a9c4','#93c5fd':'#a3bfd2','#0ea5e9':'#6fa3b5','#0891b2':'#5c93a3','#0d9488':'#5e9a90','#14b8a6':'#79afa4','#0f766e':'#4b8279','#059669':'#5c9574','#16a34a':'#6fa585','#22c55e':'#6fa585','#65a30d':'#8e9f62','#ca8a04':'#b59550','#eab308':'#cdb06a','#f59e0b':'#c9a25e','#f97316':'#c98a5e','#ea580c':'#ba7350','#dc2626':'#c0705f','#ef4444':'#c0705f','#db2777':'#ad6b85','#9333ea':'#8b74a8','#7c3aed':'#7d6fa6','#8b5cf6':'#9787b8','#6366f1':'#7480ae','#4f46e5':'#6470a0','#94a3b8':'#98a2ae','#a78bfa':'#9787b8'};
  const tone = c => TONES[String(c).toLowerCase()] || c;
  function s(tag, attrs, ...kids) {
    const el = document.createElementNS(SVGNS, tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) { if (k === 'text') el.textContent = v; else if (k === 'on') for (const [e, f] of Object.entries(v)) el.addEventListener(e, f); else el.setAttribute(k, k === 'fill' || k === 'stroke' ? tone(v) : v); }
    for (const c of kids.flat()) if (c) el.appendChild(c); return el;
  }
  const clear = el => { while (el.firstChild) el.removeChild(el.firstChild); return el; };

  /* ------------------------------ ÍCONES ------------------------------ */
  const P = {
    home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', income: 'M12 3v14m0 0l-5-5m5 5l5-5M4 21h16', expense: 'M12 21V7m0 0l-5 5m5-5l5 5M4 3h16',
    users: 'M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM21 19v-1a4 4 0 00-3-3.9M16 3.1a3.5 3.5 0 010 6.8',
    calendar: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4M8 14h2M14 14h2M8 17h2', bank: 'M3 9l9-6 9 6M5 9v9M9 9v9M15 9v9M19 9v9M3 21h18',
    card: 'M2 6h20v12H2zM2 10h20M6 15h4', trend: 'M3 17l6-6 4 4 8-8M15 7h6v6', bitcoin: 'M9 4v16M13 4v2M13 18v2M7 6h7.5a3 3 0 010 6H7M7 12h8.5a3 3 0 010 6H7',
    chart: 'M3 3v18h18M7 15l4-5 3 3 5-7', target: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 17a5 5 0 100-10 5 5 0 000 10zM12 13a1 1 0 100-2 1 1 0 000 2z',
    building: 'M4 21V5l8-3 8 3v16M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4', file: 'M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6',
    check: 'M9 11l3 3 8-8M20 12v7H4V5h11', settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
    lock: 'M5 11h14v10H5zM8 11V7a4 4 0 118 0v4', sun: 'M12 17a5 5 0 100-10 5 5 0 000 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4', moon: 'M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z',
    undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3', plus: 'M12 5v14M5 12h14', search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3', download: 'M12 3v12m0 0l-4-4m4 4l4-4M4 21h16', upload: 'M12 21V9m0 0l-4 4m4-4l4 4M4 3h16',
    refresh: 'M21 12a9 9 0 11-3-6.7L21 8M21 3v5h-5', x: 'M6 6l12 12M18 6L6 18', menu: 'M4 6h16M4 12h16M4 18h16', alert: 'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
    info: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 16v-4M12 8h.01', trash: 'M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15', cloud: 'M18 10h-1.3A8 8 0 109 20h9a5 5 0 000-10z', pie: 'M21.2 15.9A10 10 0 118 2.8M22 12A10 10 0 0012 2v10z',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z', help: 'M12 22a10 10 0 100-20 10 10 0 000 20zM9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01', mail: 'M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zM22 6l-10 7L2 6',
    chev: 'M9 6l6 6-6 6', print: 'M6 9V2h12v7M6 18H4v-7h16v7h-2M6 14h12v8H6z', more: 'M5 12h.01M12 12h.01M19 12h.01', eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12zM12 15a3 3 0 100-6 3 3 0 000 6z', edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z',
  };
  const icon = (name, size = 20) => s('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ic' }, s('path', { d: P[name] || P.info }));

  /* ----------------------------- BÁSICOS ----------------------------- */
  const money = (v, cls = '') => h('span', { class: 'money ' + cls + (U.isNum(v) && v < 0 ? ' neg' : '') }, U.brl(v));
  const PROV = { doc: ['Documento', 'b-doc', 'Extraído de documento anexado (contracheque/extrato).'], inf: ['Informado', 'b-inf', 'Informado por você na base consolidada.'], est: ['Estimado', 'b-est', 'Estimativa ou valor derivado — confira.'], unk: ['Desconhecido', 'b-unk', 'Dado ausente.'] };
  const prov = p => p && PROV[p] ? h('span', { class: 'badge ' + PROV[p][1], title: PROV[p][2] }, PROV[p][0]) : null;
  const badge = (text, kind = '') => h('span', { class: 'badge ' + kind }, text);
  const btn = (label, onClick, cls = '', ic) => h('button', { type: 'button', class: 'btn ' + cls, on: { click: onClick } }, ic ? icon(ic, 18) : null, label ? h('span', null, label) : null);
  const iconBtn = (ic, title, onClick, cls = '') => h('button', { type: 'button', class: 'icon-btn ' + cls, title, 'aria-label': title, on: { click: onClick } }, icon(ic, 18));
  const monthBtn = (dir, onClick) => { const b = iconBtn('chev', dir < 0 ? 'Mês anterior' : 'Próximo mês', onClick, 'month-b'); if (dir < 0) b.classList.add('prev'); return b; };
  const card = (title, body, opts = {}) => h('section', { class: 'card ' + (opts.cls || ''), ...(opts.anchor ? { 'data-anchor': opts.anchor } : {}) },
    title ? h('header', { class: 'card-h' }, h('h3', null, opts.icon ? icon(opts.icon, 18) : null, title), opts.actions ? h('div', { class: 'card-actions' }, opts.actions) : null) : null,
    h('div', { class: 'card-b' }, body));
  /** Quadro de número. opts.go = 'tela' ou 'tela#âncora' → o quadro vira um botão que abre a tela (e rola até a âncora). */
  const kpi = (label, value, opts = {}) => {
    const kids = [h('div', { class: 'kpi-l' }, label), h('div', { class: 'kpi-v' }, value), opts.extra || null, opts.sub ? h('div', { class: 'kpi-s' }, opts.sub) : null];
    if (opts.on) return h('button', { type: 'button', class: 'kpi link ' + (opts.tone || ''), 'aria-label': `${label}: ${typeof value === 'string' ? value : ''} — abrir ${opts.goLabel || 'detalhes'}`, on: { click: opts.on } }, ...kids);
    if (!opts.go) return h('div', { class: 'kpi ' + (opts.tone || '') }, ...kids);
    const [route, anchor] = String(opts.go).split('#');
    return h('button', { type: 'button', class: 'kpi link ' + (opts.tone || ''), 'aria-label': `${label}: ${typeof value === 'string' ? value : ((value && value.textContent) || '')} — abrir ${opts.goLabel || 'detalhes'}`, title: 'Abrir ' + (opts.goLabel || 'detalhes'),
      on: { click: () => { Object.assign(MF.uiState, opts.ui || {}); MF.app.go(route); if (anchor) requestAnimationFrame(() => { const el = document.querySelector(`[data-anchor="${anchor}"]`); if (el) { MF.folds.reveal(el); el.scrollIntoView({ block: 'start' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600); } }); } } }, ...kids);
  };
  const progress = (frac, tone = '') => h('div', { class: 'progress ' + tone }, h('div', { style: { width: (U.clamp(frac || 0, 0, 1) * 100).toFixed(1) + '%' } }));
  const note = (text, kind = 'info') => h('div', { class: 'note note-' + kind }, icon(kind === 'warn' ? 'alert' : 'info', 18), h('div', null, text));
  /** Bloco "Como calculamos" — transparência das fórmulas */
  const formula = (title, lines) => h('details', { class: 'formula' }, h('summary', null, icon('info', 16), title || 'Como calculamos'), h('div', null, lines.map(l => h('p', null, l))));
  const tabs = (items, current, onPick) => h('div', { class: 'tabs', role: 'tablist' }, items.map(([k, label]) => h('button', { type: 'button', role: 'tab', class: 'tab' + (k === current ? ' on' : ''), 'aria-selected': k === current ? 'true' : 'false', on: { click: () => onPick(k) } }, label)));

  /* ---------------------------- TOAST/MODAL --------------------------- */
  function toast(text, kind = 'ok', ms = 3200) {
    const host = document.getElementById('toasts'); if (!host) return;
    const t = h('div', { class: 'toast t-' + kind, role: 'status' }, text); host.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, ms);
    return t;
  }
  function modal(title, body, actions = [], opts = {}) {
    return new Promise(resolve => {
      const prev = document.activeElement;
      const close = v => { ov.remove(); document.removeEventListener('keydown', onKey); if (prev && prev.focus) prev.focus(); resolve(v); };
      const onKey = e => { if (e.key === 'Escape' && !opts.locked) close(null); };
      const box = h('div', { class: 'modal ' + (opts.wide ? 'wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('header', null, h('h2', null, title), opts.locked ? null : iconBtn('x', 'Fechar', () => close(null))),
        h('div', { class: 'modal-b' }, body),
        actions.length ? h('footer', null, actions.map(a => btn(a.label, async e => { const b = e.currentTarget; if (b.disabled) return; b.disabled = true; try { if (a.validate && !(await a.validate())) return; close(a.value !== undefined ? a.value : (a.get ? a.get() : true)); } finally { b.disabled = false; } }, a.cls || ''))) : null);
      const ov = h('div', { class: 'overlay', on: { mousedown: e => { if (e.target === ov && !opts.locked) close(null); } } }, box);
      document.body.appendChild(ov); document.addEventListener('keydown', onKey);
      setTimeout(() => { if (box.contains(document.activeElement)) return; /* não tira o cursor de quem já começou a digitar */ const f = box.querySelector('input.inp,input:not([tabindex="-1"]),select,textarea,button.primary'); if (f) f.focus(); }, 30);
    });
  }
  /** Grade de escolhas grandes (bom para o dedo no iPhone). Resolve com a chave escolhida ou null. */
  function choose(title, items) {
    return new Promise(resolve => {
      const done = v => { ov.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = e => { if (e.key === 'Escape') done(null); };
      const ov = h('div', { class: 'overlay', on: { mousedown: e => { if (e.target === ov) done(null); } } },
        h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('header', null, h('h2', null, title), iconBtn('x', 'Fechar', () => done(null))),
          h('div', { class: 'modal-b' }, h('div', { class: 'quick-grid' }, items.map(([k, l, ic]) => h('button', { type: 'button', class: 'choice sm', on: { click: () => done(k) } }, icon(ic, 22), h('b', null, l)))))));
      document.body.appendChild(ov); document.addEventListener('keydown', onKey);
      setTimeout(() => { const b = ov.querySelector('.choice'); if (b) b.focus(); }, 30);
    });
  }
  const confirmBox = (text, opts = {}) => modal(opts.title || 'Confirmar', h('p', null, text), [{ label: opts.cancel || 'Cancelar', value: false }, { label: opts.ok || 'Confirmar', value: true, cls: opts.danger ? 'danger' : 'primary' }]);
  const alertBox = (title, body) => modal(title, typeof body === 'string' ? h('p', null, body) : body, [{ label: 'Entendi', value: true, cls: 'primary' }]);
  function askPassword(title, text) {
    const inp = h('input', { type: 'password', autocomplete: 'current-password', class: 'inp' });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') e.target.closest('.modal').querySelector('footer .primary').click(); });
    return modal(title, h('div', null, text ? h('p', null, text) : null, h('label', { class: 'fld' }, h('span', null, 'Senha'), inp)), [{ label: 'Cancelar', value: null }, { label: 'OK', cls: 'primary', get: () => inp.value }]);
  }

  /* ----------------------------- CAMPOS ------------------------------ */
  /** Converte valor do modelo → texto do input e de volta, por tipo. */
  const fieldIO = {
    money: { show: v => U.isNum(v) ? U.num(v, 2) : '', read: t => U.parseNum(t), attrs: { inputmode: 'decimal', placeholder: '0,00' } },
    num: { show: v => U.isNum(v) ? U.numMax(v, 8) : '', read: t => U.parseNum(t), attrs: { inputmode: 'decimal' } },
    pct: { show: v => U.isNum(v) ? U.numMax(v, 4) : '', read: t => U.parseNum(t), attrs: { inputmode: 'decimal', placeholder: '%' } },
    int: { show: v => U.isNum(v) ? String(v) : '', read: t => { const n = U.parseNum(t); return n === null ? null : Math.round(n); }, attrs: { inputmode: 'numeric' } },
    day: { show: v => U.isNum(v) ? String(v) : '', read: t => { const n = U.parseNum(t); return n === null ? null : U.clamp(Math.round(n), 1, 31); }, attrs: { inputmode: 'numeric', placeholder: 'dia' } },
    text: { show: v => v ?? '', read: t => U.clean(t).trim() },
    textarea: { show: v => v ?? '', read: t => U.clean(t, 3000).replace(/\s+$/, '') },
    // Datas: aceitam o seletor nativo (AAAA-MM-DD) e, onde o navegador mostra texto, dd/mm/aaaa.
    date: { show: v => v || '', read: t => { t = String(t || '').trim(); if (!t) return null; if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t; return U.parseDateBR(t) || null; }, type: 'date', attrs: { placeholder: 'dd/mm/aaaa' } },
    ym: { show: v => v || '', read: t => { t = String(t || '').trim(); if (!t) return null; if (/^\d{4}-\d{2}$/.test(t)) return t; const m = /^(\d{1,2})[/.-](\d{4})$/.exec(t); return m && +m[1] >= 1 && +m[1] <= 12 ? `${m[2]}-${String(m[1]).padStart(2, '0')}` : null; }, type: 'month', attrs: { placeholder: 'mm/aaaa' } },
  };
  /**
   * Campo de data (dd/mm/aaaa) ou mês (mm/aaaa) com máscara, igual em todos os navegadores.
   * Motivo: os campos nativos de data se comportam diferente no Chrome, Safari e iPad e consideram
   * "0001" um ano válido enquanto se digita. Aqui: digita-se só números, a barra entra sozinha, e o valor
   * só é gravado ao sair do campo ou com Enter — e apenas se for uma data real com ano entre 1900 e 2199.
   * O botão de calendário abre o seletor nativo do aparelho (útil no iPhone/iPad).
   */
  function dateField(type, value, onChange, opts = {}) {
    const isYM = type === 'ym', N = isYM ? 6 : 8;
    const toText = v => { if (!v) return ''; const [y, m, d] = String(v).split('-'); return isYM ? `${m}/${y}` : `${d}/${m}/${y}`; };
    const mask = digits => { const d = digits.slice(0, N); if (isYM) return d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; return d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; };
    const parse = t => {
      const d = String(t || '').replace(/\D/g, ''); if (!d) return { empty: true };
      if (d.length !== N) return { bad: true };
      const dd = isYM ? 1 : +d.slice(0, 2), mm = isYM ? +d.slice(0, 2) : +d.slice(2, 4), yy = +d.slice(isYM ? 2 : 4);
      if (yy < 1900 || yy > 2199 || mm < 1 || mm > 12 || dd < 1 || dd > new Date(Date.UTC(yy, mm, 0)).getUTCDate()) return { bad: true };
      const ymS = `${yy}-${String(mm).padStart(2, '0')}`; return { v: isYM ? ymS : `${ymS}-${String(dd).padStart(2, '0')}` };
    };
    const el = h('input', { class: 'inp t-' + type, type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: isYM ? 7 : 10, placeholder: opts.placeholder || (isYM ? 'mm/aaaa' : 'dd/mm/aaaa'), 'aria-label': opts.label || (isYM ? 'mês/ano' : 'data') });
    let last = value || null; el.value = toText(last);
    el.addEventListener('input', () => { const pos = el.selectionStart === el.value.length; el.value = mask(el.value.replace(/\D/g, '')); if (pos) el.setSelectionRange(el.value.length, el.value.length); });
    const flash = () => { el.classList.add('inp-err'); setTimeout(() => el.classList.remove('inp-err'), 1600); };
    const commit = () => {
      const r = parse(el.value);
      if (r.empty) { if (last !== null) { last = null; onChange(null); } return; }
      if (r.bad) { el.value = toText(last); flash(); return; }
      el.value = toText(r.v); if (r.v !== last) { last = r.v; onChange(r.v); }
    };
    el.addEventListener('blur', commit);
    el.addEventListener('keydown', e => { if (e.key === 'Enter') commit(); });
    // seletor nativo (calendário/roda do aparelho), quando o navegador oferece
    const native = h('input', { type: isYM ? 'month' : 'date', tabindex: '-1', 'aria-hidden': 'true', class: 'date-native' });
    const canPick = native.type === (isYM ? 'month' : 'date') && typeof native.showPicker === 'function';
    native.addEventListener('change', () => { if (!native.value) return; const r = parse(toText(native.value)); if (r.v) { el.value = toText(r.v); if (r.v !== last) { last = r.v; onChange(r.v); } } else flash(); });
    const pick = canPick ? h('button', { type: 'button', class: 'date-btn', title: 'Abrir calendário', 'aria-label': 'Abrir calendário', on: { click: e => { e.preventDefault(); native.value = last || ''; try { native.showPicker(); } catch (_) { native.focus(); native.click(); } } } }, icon('calendar', 16)) : null;
    const wrap = h('span', { class: 'date-wrap' }, el, pick, canPick ? native : null);
    wrap.input = el; wrap.commitNow = commit;
    return wrap;
  }
  /** Como el.append, mas ignora null/undefined/false (append escreveria "null" na tela). */
  function put(el, ...kids) { el.append(...kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false)); return el; }
  function input(type, value, onChange, opts = {}) {
    if (type === 'select') {
      const sel = h('select', { class: 'inp', 'aria-label': opts.label || '' }, (opts.allowEmpty ? [h('option', { value: '' }, '—')] : []).concat((opts.options || []).map(([v, l]) => h('option', { value: v, selected: String(v) === String(value ?? '') }, l))));
      sel.addEventListener('change', () => onChange(sel.value === '' ? null : sel.value)); return sel;
    }
    if (type === 'bool') { const c = h('input', { type: 'checkbox', checked: !!value, 'aria-label': opts.label || '' }); c.addEventListener('change', () => onChange(c.checked)); return c; }
    if (type === 'date' || type === 'ym') return dateField(type, value, onChange, opts);
    const io = fieldIO[type] || fieldIO.text;
    const el = type === 'textarea' ? h('textarea', { class: 'inp', rows: 3 }) : h('input', { class: 'inp', type: io.type || 'text', ...(io.attrs || {}), ...(opts.placeholder ? { placeholder: opts.placeholder } : {}), 'aria-label': opts.label || '' });
    el.value = io.show(value); el.classList.add('t-' + type);
    el.addEventListener('change', () => { const v = io.read(el.value); el.value = io.show(v); onChange(v); });
    if (opts.size) el.size = opts.size;
    return el;
  }
  /** Nome editável no celular: quebra linha e cresce, para nunca ficar cortado. Enter confirma. */
  function longText(value, onChange, label) {
    const el = h('textarea', { class: 'inp t-text t-long', rows: 1, cols: 1, 'aria-label': label || '', enterkeyhint: 'done' }); el.value = fieldIO.text.show(value);
    const grow = () => { if (!el.clientWidth) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; };
    el.addEventListener('input', grow); el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
    el.addEventListener('change', () => { const v = fieldIO.text.read(el.value.replace(/\s*\n\s*/g, ' ')); el.value = fieldIO.text.show(v); onChange(v); });
    if (typeof ResizeObserver === 'function') { let w = 0; new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; grow(); } }).observe(el); } else setTimeout(grow, 0);
    return el;
  }
  /** Formulário em modal. fields: [{key,label,type,options,required,help}] → Promise<valores|null> */
  function form(title, fields, initial = {}, opts = {}) {
    const vals = { ...initial };
    const body = h('div', { class: 'form-grid' }, fields.map(f => {
      if (f.type === 'section') return h('h4', { class: 'form-sec' }, f.label);
      const el = input(f.type || 'text', vals[f.key], v => { vals[f.key] = v; }, { options: typeof f.options === 'function' ? f.options() : f.options, allowEmpty: f.allowEmpty, placeholder: f.placeholder, label: f.label });
      return h('label', { class: 'fld' + (f.full ? ' full' : '') + (f.type === 'bool' ? ' chk' : '') }, h('span', null, f.label, f.required ? ' *' : ''), el, f.help ? h('small', null, f.help) : null);
    }));
    // Enter em qualquer campo envia o formulário (clica no botão principal); evita envio duplicado
    const formEl = h('form', { on: { submit: e => { e.preventDefault(); const b = e.target.closest('.modal') && e.target.closest('.modal').querySelector('footer .primary'); if (b && !b.disabled) b.click(); } } }, body, h('button', { type: 'submit', hidden: true, tabindex: '-1', 'aria-hidden': 'true' }));
    return modal(title, formEl, [{ label: 'Cancelar', value: null }, {
      label: opts.submit || 'Salvar', cls: 'primary', get: () => vals,
      validate: () => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); for (const f of fields) if (f.required && (vals[f.key] === null || vals[f.key] === undefined || vals[f.key] === '')) { toast(`Preencha: ${f.label}`, 'err'); return false; } return true; },
    }], { wide: opts.wide });
  }

  /* ------------------------- TABELA EDITÁVEL ------------------------- */
  /** columns: [{key,label,type,options,editable,get(row),fmt(row),align,cls,sum}] */
  /** Ordem, filtro e página de cada lista ficam lembrados enquanto o app está aberto; o tamanho da página, no aparelho. */
  const VIEWS = new Map(), SIZES = [10, 20, 30];
  const pageSize = () => { let n = 0; try { n = Number(localStorage.getItem('mf:linhas')); } catch (e) { } return n > 0 ? n : 10; };
  function table(o) {
    const id = o.id || (MF.app && MF.app.route || '') + '|' + o.columns.map(c => c.key).join(), vw = VIEWS.get(id) || { q: '', sort: null, dir: 1, page: 0, f: {} }; VIEWS.set(id, vw); let q = o.id ? vw.q : '';
    const wrap = h('div', { class: 'tbl-wrap' }), val = (r, c) => { const v = c.get ? c.get(r) : r[c.key]; if (c.type === 'select') { const p = (typeof c.options === 'function' ? c.options(r) : c.options || []).find(x => String(x[0]) === String(v)); return p ? p[1] : v; } return v; };
    const cmp = c => (a, b) => { const x = val(a, c), y = val(b, c), ex = x === null || x === undefined || x === '', ey = y === null || y === undefined || y === ''; if (ex || ey) return ex - ey; return (typeof x === 'number' && typeof y === 'number' ? x - y : typeof x === 'boolean' ? x - y : String(x).localeCompare(String(y), 'pt-BR', { numeric: true })) * vw.dir; };
    const sortable = c => c.sort !== false && c.type !== 'bool' && !!c.label && (!c.fmt || c.get || c.type || o.rows.some(r => r[c.key] !== undefined && typeof r[c.key] !== 'object')), many = o.rows.length > 6;
    const setSort = k => { vw.fit = null; if (vw.sort !== k) { const c = o.columns.find(x => x.key === k); vw.sort = k; vw.dir = c && ['money', 'num', 'pct', 'int', 'date', 'ym'].includes(c.type) ? -1 : 1; vw.first = vw.dir; } else if (vw.dir === vw.first) vw.dir = -vw.dir; else vw.sort = null; vw.page = 0; render(); };
    const FC = o.columns.filter(c => c.filter), opts = c => { const m = new Map(); for (const r of o.rows) { const v = val(r, c); if (v !== null && v !== undefined && v !== '') m.set(String(v), (m.get(String(v)) || 0) + 1); } return [...m].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')); };
    for (const c of FC) if (vw.f[c.key] && !opts(c).some(x => x[0] === vw.f[c.key])) delete vw.f[c.key];
    const pick = (label, list, cur, f) => { const e = h('select', { class: 'inp', 'aria-label': label }, list.map(([v, t]) => h('option', { value: v, ...(String(v) === String(cur ?? '') ? { selected: true } : {}) }, t))); e.addEventListener('change', () => f(e.value)); return e; };
    const selF = FC.length && many ? h('div', { class: 'tbl-f' }, FC.map(c => pick(c.label, [['', `${c.label}: todos`], ...opts(c).map(([v, n]) => [v, `${v} (${n})`])], vw.f[c.key], v => { if (v) vw.f[c.key] = v; else delete vw.f[c.key]; vw.page = 0; render(); }))) : null;
    const selS = o.stack && many ? h('div', { class: 'tbl-sort' }, pick('Ordenar por', [['', 'Ordenar por…'], ...o.columns.filter(sortable).flatMap(c => [[c.key + '|1', `${c.label}: ${c.type === 'date' ? 'mais antigos primeiro' : ['money', 'num', 'pct'].includes(c.type) ? 'menor primeiro' : 'A a Z'}`], [c.key + '|-1', `${c.label}: ${c.type === 'date' ? 'mais novos primeiro' : ['money', 'num', 'pct'].includes(c.type) ? 'maior primeiro' : 'Z a A'}`]])], vw.sort ? vw.sort + '|' + vw.dir : '', v => { const [k, d] = v.split('|'); vw.sort = k || null; vw.dir = Number(d) || 1; vw.first = vw.dir; vw.page = 0; render(); })) : null;
    const tools = o.search !== false && many ? h('div', { class: 'tbl-tools' }, h('label', { class: 'search' }, icon('search', 16), (() => { const i = h('input', { type: 'search', placeholder: o.placeholder || 'Buscar…', 'aria-label': 'Buscar na tabela', class: 'tbl-search', value: q }); i.addEventListener('input', () => { q = vw.q = U.norm(i.value); vw.page = 0; render(); }); return i; })()), selF, selS, o.filters || null) : (o.filters || selF || selS ? h('div', { class: 'tbl-tools' }, selF, selS, o.filters || null) : null);
    const scroller = h('div', { class: 'tbl-scroll' });
    /** Campo do tamanho do conteúdo da coluna, e não de uma largura fixa. */
    const lens = new Map(), colLen = c => { if (!lens.has(c.key)) lens.set(c.key, Math.max(0, ...o.rows.map(r => { const v = c.get ? c.get(r) : r[c.key]; return v === null || v === undefined ? 0 : c.type === 'money' ? U.num(v).length : c.type === 'num' ? Math.min(14, U.numMax(v, 8).length) : String(v).length; }))); return lens.get(c.key); };
    /* Tabela que cabe na tela: o que não couber sai da linha, do menos para o mais importante, e aparece ao tocar na seta. Nada fica cortado nem exige rolar para o lado. */
    let fitting = false, auto = !!(vw.fit && vw.fit.auto), hid = new Set(vw.fit ? vw.fit.hid : []); vw.more = vw.more || new Set();
    const LOW = /^(note|notes|obs|prov|src|source|cgId|scope|asof|code|id|foreign)$/, MAIN = /^(amount|val|value|balance|v|gross|net|kind)$/;
    const rank = (c, i) => c.keep || i === 0 || /^(desc|nick|name|source)$/.test(c.key) || /\bopt\b/.test(c.cls || '') ? 1e4 : (c.sum ? 200 : 0) + (MAIN.test(c.key) ? 100 : 0) + (LOW.test(c.key) ? 0 : 40) + (c.type === 'money' ? 15 : 0) + (o.columns.length - i);
    const queue = () => [...o.columns.map((c, i) => [c.key, rank(c, i)]), ...(o.actions ? [['@act', 45]] : [])].filter(x => x[1] < 1e4).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    const over = () => scroller.scrollWidth > scroller.clientWidth + 1, phone = () => window.matchMedia('(max-width:860px)').matches, cards = () => o.stack && phone();
    function fit() { if (fitting) return;
      const ae = document.activeElement; if (ae && wrap.contains(ae) && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName)) { if (!vw.late) { vw.late = true; wrap.addEventListener('focusout', () => setTimeout(() => { vw.late = false; fit(); }, 0), { once: true }); } return; } // não redesenha enquanto alguém digita: ajusta ao sair do campo
      fitting = true; const b = scroller.firstChild; try { fit0(); } finally { fitting = false; } if (scroller.firstChild !== b && MF.app && MF.app.mark) MF.app.mark(); }
    function fit0() {
      const w = scroller.clientWidth; if (!w || !scroller.isConnected || !o.rows.length) return;
      if (cards()) { if (hid.size || auto) { hid = new Set(); auto = false; draw(); } vw.fit = null; return; }
      if (vw.fit && vw.fit.w === w && (auto || !over())) return;
      if (hid.size || auto) { hid = new Set(); auto = false; draw(); }
      // largura natural de cada coluna, medida uma vez; texto corrido pode quebrar linha, então pede no máximo 150
      const t = scroller.firstChild, W = new Map(); t.style.width = 'max-content'; for (const th of t.querySelectorAll('thead th[data-k]')) W.set(th.dataset.k, th.offsetWidth); const act = (t.querySelector('thead th.act') || {}).offsetWidth || 0; t.style.width = '';
      const pref = c => { const m = W.get(c.key) || 0; if (c.editable && (!c.type || c.type === 'text')) return Math.min(150, Math.max(76, colLen(c) * 7.8 + 22) + 20, m); return (c.editable && c.type && c.type !== 'text') || ['money', 'num', 'pct', 'int', 'date', 'ym'].includes(c.type) ? m : Math.min(m, 150); }, small = 52 + (o.onDelete ? 36 : 0);
      const need = H => U.sum(o.columns.filter(c => !H.has(c.key)), pref) + (H.has('@act') ? small : act + (H.size ? (act ? 36 : 52) : 0)), Q = queue(), H = new Set();
      for (const k of Q) { if (need(H) <= w) break; H.add(k); }
      for (const k of [...H].reverse()) { H.delete(k); if (need(H) > w) H.add(k); } // sobrou espaço: devolve o que couber
      if (H.size) { hid = H; draw(); } for (const k of Q) { if (!over()) break; if (!hid.has(k)) { hid.add(k); draw(); } }
      if (over() && phone()) { auto = true; hid = new Set(); draw(); } vw.fit = { w, hid: [...hid], auto }; // no celular, se nem assim couber, cada linha vira um cartão
    }
    function cell(row, c) {
      const v = c.get ? c.get(row) : row[c.key];
      const editable = typeof c.editable === 'function' ? c.editable(row) : c.editable;
      if (editable && o.onEdit) { if ((!c.type || c.type === 'text') && (phone() || (c.key === 'name' && String(v || '').length > 10))) return longText(v, nv => o.onEdit(row, c.key, nv), c.label); const e = input(c.type || 'text', v, nv => o.onEdit(row, c.key, nv), { options: typeof c.options === 'function' ? c.options(row) : c.options, allowEmpty: c.allowEmpty, label: c.label }); if (e.tagName === 'INPUT' && e.type !== 'checkbox') { e.style.setProperty('--ch', Math.max(4, Math.min(28, colLen(c)))); e.classList.add('fitw'); } return e; }
      if (c.fmt) { const r = c.fmt(row, v); return r instanceof Node ? r : document.createTextNode(r ?? ''); }
      if (c.type === 'money') return money(v);
      if (c.type === 'pct') return document.createTextNode(U.isNum(v) ? U.numMax(v, 2) + '%' : '—');
      if (c.type === 'date') return document.createTextNode(U.fmtDate(v));
      if (c.type === 'ym') return document.createTextNode(U.ymLabel(v));
      if (c.type === 'select') { const op = (typeof c.options === 'function' ? c.options(row) : c.options || []).find(x => String(x[0]) === String(v)); return document.createTextNode(op ? op[1] : (v ?? '—')); }
      if (c.type === 'bool') return document.createTextNode(v ? 'Sim' : 'Não');
      if (c.type === 'num') return document.createTextNode(U.isNum(v) ? U.numMax(v, 8) : '—');
      return document.createTextNode(v === null || v === undefined || v === '' ? '—' : String(v));
    }
    function render() { draw(); if (scroller.isConnected) fit(); }
    function draw() {
      const all = list(), size = pageSize(), pages = Math.max(1, Math.ceil(all.length / size)); vw.page = Math.min(vw.page, pages - 1); const VC = o.columns.filter(c => !hid.has(c.key)), HC = o.columns.filter(c => hid.has(c.key)), aIn = o.actions && !hid.has('@act'), hasAct = o.onDelete || aIn || hid.size > 0; const rows = o.page === false ? all : all.slice(vw.page * size, (vw.page + 1) * size);
      const t = h('table', { class: 'tbl' + (o.compact ? ' compact' : '') + (o.stack || auto ? ' stack' : '') + (o.brief ? ' has-brief' : '') },
        !o.rows.length ? null : h('thead', null, h('tr', null, o.brief ? h('th', { class: 'brief' }) : null, VC.map(c => { const on = vw.sort === c.key; return h('th', { 'data-k': c.key, class: (c.align === 'right' || ['money', 'num', 'pct', 'int'].includes(c.type) ? 'r ' : '') + (c.cls || ''), ...(on ? { 'aria-sort': vw.dir > 0 ? 'ascending' : 'descending' } : {}) }, sortable(c) && o.rows.length > 1 ? h('button', { type: 'button', class: 'th-s' + (on ? ' on' : ''), title: `Ordenar por ${c.label}`, on: { click: () => setSort(c.key) } }, c.label, h('i', { 'aria-hidden': 'true' }, on ? (vw.dir > 0 ? '▲' : '▼') : '')) : c.label); }), hasAct ? h('th', { class: 'act' }, '') : null)),
        h('tbody', null, rows.length ? rows.map(r => [h('tr', { class: [(o.brief && o.openRow && !vw.seen.has(r.id) && o.openRow(r) && (vw.seen.add(r.id), vw.open.add(r.id)), ''), o.rowClass ? o.rowClass(r) || '' : '', o.brief && vw.open.has(r.id) ? 'open' : ''].join(' ').trim(), ...(r.id ? { 'data-row': r.id } : {}) }, o.brief ? briefCell(r) : null, VC.map(c => h('td', { 'data-k': c.key, class: (c.align === 'right' || ['money', 'num', 'pct', 'int'].includes(c.type) ? 'r ' : '') + (c.cls || ''), 'data-label': c.label }, cell(r, c))),
          hasAct ? h('td', { class: 'act' }, aIn ? o.actions(r) : null, hid.size ? moreBtn(r) : null, o.onDelete ? iconBtn('trash', 'Excluir', () => o.onDelete(r), 'del') : null) : null), hid.size ? moreRow(r, HC, VC.length + 1 + (o.brief ? 1 : 0)) : null])
          : h('tr', null, h('td', { colspan: o.columns.length + 1, class: 'empty' }, o.empty || 'Nada por aqui ainda.'))),
        VC.some(c => c.sum) ? h('tfoot', null, h('tr', null, o.brief ? h('td', { class: 'brief' }) : null, VC.map((c, i) => h('td', { class: c.sum ? 'r' : '', ...(o.stack || auto ? { 'data-label': c.sum ? c.label : '' } : {}) }, c.sum ? money(U.sum(all, r => (c.sumOf ? c.sumOf(r) : c.get ? c.get(r) : r[c.key]) || 0)) : i === 0 ? (all.length < o.rows.length ? 'Total do filtro' : 'Total') : '')), hasAct ? h('td') : null)) : null);
      clear(scroller).appendChild(t); clear(foot);
      if (o.page !== false && all.length > SIZES[0]) {
        const go = p => { vw.page = Math.max(0, Math.min(pages - 1, p)); render(); const y = wrap.getBoundingClientRect().top; if (y < 0) wrap.scrollIntoView({ block: 'start' }); }, b = (t2, p, off, cls) => h('button', { type: 'button', class: 'pg' + (cls ? ' ' + cls : ''), ...(off ? { disabled: true } : {}), ...(cls === 'on' ? { 'aria-current': 'page' } : {}), 'aria-label': /^\d+$/.test(t2) ? `Página ${t2}` : t2, on: { click: () => go(p) } }, t2);
        const near = [...new Set([0, vw.page - 1, vw.page, vw.page + 1, pages - 1])].filter(p => p >= 0 && p < pages), num = []; near.forEach((p, i) => { if (i && p - near[i - 1] > 1) num.push(h('span', { class: 'muted' }, '…')); num.push(b(String(p + 1), p, false, p === vw.page ? 'on' : '')); });
        append(foot, [h('span', { class: 'muted' }, `${vw.page * size + 1} a ${Math.min(all.length, (vw.page + 1) * size)} de ${all.length}`), pages > 1 ? h('nav', { class: 'pgs', 'aria-label': 'Páginas' }, b('Anteriores', vw.page - 1, vw.page === 0), num, b(`Próximos ${Math.min(size, Math.max(0, all.length - (vw.page + 1) * size)) || size}`, vw.page + 1, vw.page >= pages - 1)) : null,
          h('label', { class: 'pg-n' }, h('span', null, 'Linhas'), pick('Linhas por página', SIZES.map(n => [n, String(n)]), size, v => { try { localStorage.setItem('mf:linhas', v); } catch (e) { } vw.page = 0; render(); }))]);
      }
    }
    function list() {
      let L = q ? o.rows.filter(r => U.norm(o.columns.map(c => { const v = val(r, c); return typeof v === 'object' ? '' : v; }).join(' ') + ' ' + (o.hay ? o.hay(r) : '')).includes(q)) : o.rows; if (many) for (const c of FC) if (vw.f[c.key]) L = L.filter(r => String(val(r, c)) === vw.f[c.key]);
      const c = vw.sort && o.columns.find(x => x.key === vw.sort); return c ? L.slice().sort(cmp(c)) : L;
    }
    const foot = h('div', { class: 'tbl-pg' }); vw.open = vw.open || new Set(); vw.seen = vw.seen || new Set();
    /** Só no celular: uma linha curta por registro; tocar mostra os campos para corrigir. */
    function briefCell(r) { const b = o.brief(r), e = h('button', { type: 'button', class: 'brief-b', 'aria-expanded': String(vw.open.has(r.id)), on: { click: () => { const on = !vw.open.has(r.id); if (on) vw.open.add(r.id); else vw.open.delete(r.id); e.closest('tr').classList.toggle('open', on); e.setAttribute('aria-expanded', String(on)); } } }, h('b', null, b[0]), h('span', { class: 'brief-v' + (b[3] ? ' pos' : '') }, b[2]), h('small', null, b[1])); return h('td', { class: 'brief' }, e); }
    /** Leva à página onde está a linha procurada (Conferência → "ver no lugar"). */
    wrap.showRow = ids => { fit(); let L = list(), i = L.findIndex(r => ids.includes(r.id)); if (i < 0 && o.rows.some(r => ids.includes(r.id))) { q = vw.q = ''; vw.f = {}; L = list(); i = L.findIndex(r => ids.includes(r.id)); } ids.forEach(x => { vw.more.add(x); const e = wrap.querySelector(`tr[data-row="${CSS.escape(String(x))}"] + tr.more`); if (e) { e.hidden = false; const k = e.previousElementSibling.querySelector('.more-b'); if (k) k.setAttribute('aria-expanded', 'true'); } }); if (o.brief) ids.forEach(x => { vw.open.add(x); const e = wrap.querySelector(`tr[data-row="${CSS.escape(String(x))}"]`); if (e) e.classList.add('open'); }); if (i >= 0 && Math.floor(i / pageSize()) !== vw.page) { vw.page = Math.floor(i / pageSize()); render(); } };
    function moreBtn(r) { const e = h('button', { type: 'button', class: 'more-b', 'aria-expanded': String(vw.more.has(r.id)), 'aria-label': 'Mais informações', title: 'Mais informações', on: { click: () => { const on = !vw.more.has(r.id); if (on) vw.more.add(r.id); else vw.more.delete(r.id); e.setAttribute('aria-expanded', String(on)); e.closest('tr').nextElementSibling.hidden = !on; } } }, icon('chev', 16)); return e; }
    const moreRow = (r, HC, n) => h('tr', { class: 'more', ...(vw.more.has(r.id) ? {} : { hidden: true }) }, h('td', { colspan: n }, h('div', { class: 'more-g' }, HC.map(c => h('div', { class: 'more-i' + (c.type === 'bool' ? ' chk' : ''), 'data-k': c.key }, h('span', null, c.label), cell(r, c)))), hid.has('@act') ? h('div', { class: 'btns' }, o.actions(r)) : null));
    render(); if (window.ResizeObserver) new ResizeObserver(() => fit()).observe(scroller); return append(wrap, [tools, scroller, foot]);
  }

  /* ----------------------------- GRÁFICOS ---------------------------- */
  let tipEl = null;
  function tip(e, lines) {
    if (!tipEl) { tipEl = h('div', { class: 'chart-tip', role: 'tooltip' }); document.body.appendChild(tipEl); }
    clear(tipEl); lines.forEach(l => tipEl.appendChild(h('div', { class: l.cls || '' }, l.color ? h('i', { style: { background: l.color } }) : null, l.text)));
    tipEl.style.display = 'block';
    const x = (e.touches ? e.touches[0].clientX : e.clientX), y = (e.touches ? e.touches[0].clientY : e.clientY);
    const w = tipEl.offsetWidth; tipEl.style.left = Math.min(window.innerWidth - w - 8, Math.max(8, x + 12)) + 'px'; tipEl.style.top = Math.max(8, y - tipEl.offsetHeight - 12) + 'px';
  }
  const hideTip = () => { if (tipEl) tipEl.style.display = 'none'; };
  function niceTicks(min, max, n = 5) {
    if (min === max) { max = min + 1; }
    const span = max - min, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0))), r = step0 / mag;
    const step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step; const t = [];
    for (let v = lo; v <= hi + step / 2; v += step) t.push(Math.abs(v) < 1e-9 ? 0 : v); return t;
  }
  /** Gráfico de linhas multi-série. labels: array de rótulos (ym); series:[{name,color,values,dash}] */
  function lineChart({ labels, series, height = 260, yFmt = U.brlShort, xFmt = U.ymLabel, markers = [], zero = true, area = false }) {
    const W = 760, H = height, L = 64, R = 12, T = 14, B = 30;
    const all = series.flatMap(x => x.values).filter(U.isNum); if (!all.length) return h('div', { class: 'chart-empty' }, 'Sem dados para o gráfico.');
    let mn = Math.min(...all), mx = Math.max(...all); if (zero) { mn = Math.min(0, mn); mx = Math.max(0, mx); }
    const ticks = niceTicks(mn, mx); mn = ticks[0]; mx = ticks[ticks.length - 1];
    const X = i => L + (labels.length < 2 ? 0 : i * (W - L - R) / (labels.length - 1)), Y = v => T + (H - T - B) * (1 - (v - mn) / (mx - mn || 1));
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': series.map(x => x.name).join(', ') });
    ticks.forEach(t => { g.appendChild(s('line', { x1: L, x2: W - R, y1: Y(t), y2: Y(t), class: t === 0 ? 'grid zero' : 'grid' })); g.appendChild(s('text', { x: L - 6, y: Y(t) + 4, class: 'ax', 'text-anchor': 'end', text: yFmt(t) })); });
    const every = Math.max(1, Math.ceil(labels.length / 8));
    labels.forEach((l, i) => { if (i % every === 0 || i === labels.length - 1) g.appendChild(s('text', { x: X(i), y: H - 8, class: 'ax', 'text-anchor': 'middle', text: xFmt(l) })); });
    markers.forEach(m => { const i = labels.indexOf(m.at); if (i < 0) return; g.appendChild(s('line', { x1: X(i), x2: X(i), y1: T, y2: H - B, class: 'marker' })); g.appendChild(s('text', { x: X(i) + 4, y: T + 10, class: 'ax mk', text: m.label })); });
    series.forEach(sr => {
      let d = ''; sr.values.forEach((v, i) => { if (!U.isNum(v)) return; d += (d ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); });
      if (area && d) g.appendChild(s('path', { d: d + `L${X(sr.values.length - 1)} ${Y(Math.max(mn, 0))}L${X(0)} ${Y(Math.max(mn, 0))}Z`, fill: sr.color, opacity: 0.12 }));
      g.appendChild(s('path', { d, fill: 'none', stroke: sr.color, 'stroke-width': 2.4, 'stroke-dasharray': sr.dash || null, 'stroke-linejoin': 'round' }));
    });
    const cursor = s('line', { y1: T, y2: H - B, class: 'cursor', x1: -10, x2: -10 }); g.appendChild(cursor);
    const hit = s('rect', { x: L, y: T, width: W - L - R, height: H - T - B, fill: 'transparent' });
    const move = e => {
      const r = g.getBoundingClientRect(); const cx = ((e.touches ? e.touches[0].clientX : e.clientX) - r.left) * W / r.width;
      const i = U.clamp(Math.round((cx - L) / ((W - L - R) / Math.max(1, labels.length - 1))), 0, labels.length - 1);
      cursor.setAttribute('x1', X(i)); cursor.setAttribute('x2', X(i));
      tip(e, [{ text: xFmt(labels[i]), cls: 'tt-h' }, ...series.map(sr => ({ color: sr.color, text: `${sr.name}: ${U.brl(sr.values[i])}` }))]);
    };
    hit.addEventListener('mousemove', move); hit.addEventListener('touchstart', move, { passive: true }); hit.addEventListener('touchmove', move, { passive: true });
    hit.addEventListener('mouseleave', () => { hideTip(); cursor.setAttribute('x1', -10); cursor.setAttribute('x2', -10); });
    g.appendChild(hit);
    return h('div', { class: 'chart-box' }, g, legend(series));
  }
  const legend = series => h('div', { class: 'legend' }, series.map(sr => h('span', null, h('i', { style: { background: sr.color } }), sr.name)));
  /** Barras (agrupadas ou empilhadas), valores podem ser negativos. */
  function barChart({ labels, series, height = 240, stacked = false, yFmt = U.brlShort, xFmt = x => x }) {
    const W = 760, H = height, L = 64, R = 10, T = 12, B = 30;
    const tot = labels.map((_, i) => stacked ? [U.sum(series, sr => Math.max(0, sr.values[i] || 0)), U.sum(series, sr => Math.min(0, sr.values[i] || 0))] : series.map(sr => sr.values[i] || 0)).flat();
    if (!tot.length) return h('div', { class: 'chart-empty' }, 'Sem dados.');
    const ticks = niceTicks(Math.min(0, ...tot), Math.max(0, ...tot)); const mn = ticks[0], mx = ticks[ticks.length - 1];
    const Y = v => T + (H - T - B) * (1 - (v - mn) / (mx - mn || 1));
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img' });
    ticks.forEach(t => { g.appendChild(s('line', { x1: L, x2: W - R, y1: Y(t), y2: Y(t), class: t === 0 ? 'grid zero' : 'grid' })); g.appendChild(s('text', { x: L - 6, y: Y(t) + 4, class: 'ax', 'text-anchor': 'end', text: yFmt(t) })); });
    const bw = (W - L - R) / labels.length; const every = Math.max(1, Math.ceil(labels.length / 12));
    labels.forEach((lab, i) => {
      const x0 = L + i * bw; let pos = 0, neg = 0;
      series.forEach((sr, j) => {
        const v = sr.values[i] || 0; if (!v) return;
        let y1, y2, x, w;
        if (stacked) { const base = v >= 0 ? pos : neg; y1 = Y(base + v); y2 = Y(base); if (v >= 0) pos += v; else neg += v; x = x0 + bw * 0.18; w = bw * 0.64; }
        else { const gw = bw * 0.76 / series.length; x = x0 + bw * 0.12 + j * gw; w = gw * 0.9; y1 = Y(Math.max(0, v)); y2 = Y(Math.min(0, v)); }
        const r = s('rect', { x, y: Math.min(y1, y2), width: Math.max(1, w), height: Math.max(1, Math.abs(y2 - y1)), rx: 3, fill: sr.color });
        r.addEventListener('mousemove', e => tip(e, [{ text: xFmt(lab), cls: 'tt-h' }, ...series.map(q => ({ color: q.color, text: `${q.name}: ${U.brl(q.values[i])}` }))]));
        r.addEventListener('touchstart', e => tip(e, [{ text: xFmt(lab), cls: 'tt-h' }, ...series.map(q => ({ color: q.color, text: `${q.name}: ${U.brl(q.values[i])}` }))]), { passive: true });
        r.addEventListener('mouseleave', hideTip); g.appendChild(r);
      });
      if (i % every === 0) g.appendChild(s('text', { x: x0 + bw / 2, y: H - 8, class: 'ax', 'text-anchor': 'middle', text: xFmt(lab) }));
    });
    return h('div', { class: 'chart-box' }, g, series.length > 1 ? legend(series) : null);
  }
  function donut(items, center, size = 200) {
    const total = U.sum(items, i => Math.max(0, i.value)); const R = 80, r = 52, C = 100;
    const g = s('svg', { viewBox: '0 0 200 200', class: 'donut', width: size, height: size, role: 'img' });
    if (!total) { g.appendChild(s('circle', { cx: C, cy: C, r: (R + r) / 2, fill: 'none', class: 'grid', 'stroke-width': R - r })); }
    let a0 = -Math.PI / 2;
    items.filter(i => i.value > 0).forEach(it => {
      const a1 = a0 + (it.value / total) * Math.PI * 2 - 1e-6; const big = a1 - a0 > Math.PI ? 1 : 0;
      const p = (rad, a) => `${C + rad * Math.cos(a)} ${C + rad * Math.sin(a)}`;
      const path = s('path', { d: `M${p(R, a0)}A${R} ${R} 0 ${big} 1 ${p(R, a1)}L${p(r, a1)}A${r} ${r} 0 ${big} 0 ${p(r, a0)}Z`, fill: it.color, class: 'seg' });
      const f = e => tip(e, [{ text: it.label, cls: 'tt-h' }, { text: `${U.brl(it.value)} · ${U.pct(it.value / total)}` }]);
      path.addEventListener('mousemove', f); path.addEventListener('touchstart', f, { passive: true }); path.addEventListener('mouseleave', hideTip);
      g.appendChild(path); a0 = a1;
    });
    if (center) { g.appendChild(s('text', { x: C, y: C - 2, 'text-anchor': 'middle', class: 'donut-v', text: center[0] })); g.appendChild(s('text', { x: C, y: C + 16, 'text-anchor': 'middle', class: 'donut-l', text: center[1] })); }
    return h('div', { class: 'donut-wrap' }, g, h('ul', { class: 'donut-leg' }, items.filter(i => i.value > 0).map(i => h('li', null, h('i', { style: { background: i.color } }), h('span', null, i.label), h('b', null, U.pct(i.value / (total || 1)))))));
  }
  function gauge(score, label) {
    const g = s('svg', { viewBox: '0 0 200 120', class: 'gauge', role: 'img', 'aria-label': `Saúde financeira ${score} de 100` });
    const arc = (a0, a1, cls, col) => { const p = a => `${100 + 80 * Math.cos(a)} ${100 + 80 * Math.sin(a)}`; return s('path', { d: `M${p(a0)}A80 80 0 0 1 ${p(a1)}`, class: cls, stroke: col || null, fill: 'none', 'stroke-width': 16, 'stroke-linecap': 'round' }); };
    g.appendChild(arc(Math.PI, 2 * Math.PI - 0.001, 'g-bg'));
    const col = score >= 80 ? '#16a34a' : score >= 65 ? '#65a30d' : score >= 50 ? '#d97706' : score >= 35 ? '#ea580c' : '#dc2626';
    if (score > 0) g.appendChild(arc(Math.PI, Math.PI + Math.PI * U.clamp(score, 1, 100) / 100, '', col));
    g.appendChild(s('text', { x: 100, y: 92, 'text-anchor': 'middle', class: 'gauge-v', text: String(score) }));
    g.appendChild(s('text', { x: 100, y: 114, 'text-anchor': 'middle', class: 'gauge-l', fill: col, text: label }));
    return g;
  }
  function download(name, content, type = 'application/json') {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  function pickFiles(accept) {
    return new Promise(res => { const i = h('input', { type: 'file', accept, multiple: true, style: { display: 'none' } }); i.addEventListener('change', () => { res([...i.files]); i.remove(); }); document.body.appendChild(i); i.click(); });
  }
  function pickFile(accept) {
    return new Promise(res => { const i = h('input', { type: 'file', accept, style: { display: 'none' } }); i.addEventListener('change', () => { res(i.files[0] || null); i.remove(); }); document.body.appendChild(i); i.click(); });
  }
  /* Menu ou janela por cima: a página de trás não rola. No iPhone, arrastar fora de uma área rolável (ou além do fim dela) mexeria na página de trás,
   * e o toque seguinte serviria só para parar esse movimento, sem abrir a opção escolhida. */
  { const top = () => { const L = document.querySelectorAll('.overlay'); return L[L.length - 1] || null; }, sync = () => document.documentElement.classList.toggle('still', !!top()); let x0 = 0, y0 = 0;
    new MutationObserver(sync).observe(document.body, { childList: true });
    document.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    document.addEventListener('touchmove', e => { const ov = top(); if (!ov || !e.cancelable || e.touches.length > 1) return; const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0; if (Math.abs(dx) > Math.abs(dy) || (e.target.matches && e.target.matches('input[type=range],textarea'))) return;
      for (let n = e.target; n && n !== document.documentElement; n = n.parentElement) { if (n.scrollHeight > n.clientHeight + 1 && ov.contains(n) && /auto|scroll/.test(getComputedStyle(n).overflowY)) { const up = dy > 0; if (up ? n.scrollTop > 0 : n.scrollTop + n.clientHeight < n.scrollHeight - 1) return; } if (n === ov) break; }
      e.preventDefault(); }, { passive: false }); }
  return { monthBtn, put, h, s, append, clear, icon, money, prov, badge, btn, iconBtn, card, kpi, progress, note, formula, tabs, toast, modal, choose, confirmBox, alertBox, askPassword, input, form, table, lineChart, barChart, donut, gauge, legend, download, pickFile, pickFiles, hideTip };
})();
