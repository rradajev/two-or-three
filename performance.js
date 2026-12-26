/* Two or Three — read-only daily closing-price comparison. */
(() => {
  'use strict';
  const url = 'https://raw.githubusercontent.com/rradajev/two-or-three/refs/heads/market-quotes/market-quotes.json';
  const seed = {"version":1,"quotes":[{"ticker":"BSP","currency":"USD","close":41.3,"date":"2026-12-24","source":"https://www.investing.com/equities/bending-spoons-s-p-a-historical-data"},{"ticker":"CBRS","currency":"USD","close":131.31,"date":"2026-12-24","source":"https://stockanalysis.com/stocks/cbrs/history/"},{"ticker":"CRM","currency":"USD","close":156.67,"date":"2026-12-24","source":"https://investor.salesforce.com/stock-info/"}]};
  const root = document.getElementById('performanceSummary');
  const journal = document.getElementById('journalContent');
  if (!root || !journal) return;
  const refresh = document.getElementById('performanceRefresh');
  const output = document.getElementById('performanceOutput');
  const status = document.getElementById('performanceStatus');
  let trades = [], quotes = new Map(), lastFetch = 0, pending = false, fallback = true;
  const positive = n => typeof n === 'number' && Number.isFinite(n) && n > 0;
  const number = v => (typeof v === 'number' || (typeof v === 'string' && v.trim())) ? Number(v) : NaN;
  const currency = v => String(v || '').trim().toUpperCase();
  const symbol = t => String(t.ticker || t.symbol || '').trim().toUpperCase();
  const key = (t,c) => t+'|'+c;
  function dateValid(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s+'T00:00:00Z');
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === s &&
      d.getTime() <= Date.now()+86400000;
  }
  function parse(data) {
    if (!data || data.version !== 1 || !Array.isArray(data.quotes) || data.quotes.length > 2000) throw Error('Invalid close data');
    const parsed = new Map();
    for (const row of data.quotes) {
      if (!row || typeof row.ticker !== 'string' || !/^[A-Z0-9][A-Z0-9.:-]{0,31}$/.test(row.ticker) ||
          typeof row.currency !== 'string' || !/^[A-Z]{3}$/.test(row.currency) || !positive(row.close) || !dateValid(row.date)) continue;
      let source;
      try { source = new URL(row.source); if (source.protocol !== 'https:' || source.username || source.password) continue; } catch { continue; }
      const k = key(row.ticker,row.currency);
      if (!parsed.has(k) || parsed.get(k).date < row.date) parsed.set(k,{...row,source:source.href});
    }
    if (data.quotes.length && !parsed.size) throw Error('No valid close data');
    return parsed;
  }
  function create(tag,text,cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  const money = (n,c) => c+' '+n.toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
  const signedMoney = (n,c) => (n<0?'−':n>0?'+':'')+money(Math.abs(n),c);
  const percent = n => (n<0?'−':n>0?'+':'')+Math.abs(n).toFixed(2)+'%';
  const tone = n => n<0?'perf-loss':n>0?'perf-gain':'';
  const showDate = s => new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const old = s => Date.now()-new Date(s+'T00:00:00Z').getTime()>5*86400000;
  function measure(t) {
    const q = quotes.get(key(symbol(t),currency(t.currency)));
    const entry = number(t.price), units = number(t.size??t.shares);
    const action = String(t.action||'buy').toLowerCase();
    const isBuy = ['buy','add'].includes(action);
    if (!q) return {q:null,isBuy};
    const change = positive(entry) ? (q.close/entry-1)*100 : null;
    const cost = positive(entry)&&positive(units) ? entry*units : null;
    const value = positive(units) ? q.close*units : null;
    return {q,isBuy,change,cost,value,pnl:cost!==null&&value!==null?value-cost:null,predates:dateValid(t.date)&&q.date<t.date};
  }
  function addFigure(parent,label,value,cls) {
    const node = create('div');
    node.append(create('span',label,'label'),create('span',value,cls));
    parent.append(node);
  }
  function render() {
    root.hidden = !trades.length;
    if (!trades.length) return;
    output.replaceChildren();
    const tickets = [...journal.querySelectorAll('.ticket')];
    const totals = new Map();
    let missing = 0, dated = new Set(), stale = false, beforeTrade = false, anySale = false;
    trades.forEach((t,i) => {
      const m = measure(t), ticket = tickets[i];
      if (!m.isBuy) anySale = true;
      if (m.q) { dated.add(m.q.date); stale ||= old(m.q.date); beforeTrade ||= m.predates; }
      if (ticket) {
        ticket.querySelector('.ticket-performance')?.remove();
        const block = create('div',undefined,'ticket-performance');
        if (!m.q) {
          block.append(create('p','Latest closing price unavailable in '+(currency(t.currency)||'the logged currency')+'.','perf-note'));
        } else {
          const figures = create('div',undefined,'perf-figures');
          addFigure(figures,'Latest close',money(m.q.close,m.q.currency));
          if (m.change!==null) addFigure(figures,'Since '+(m.isBuy?'entry':'sale'),percent(m.change),tone(m.change));
          if (m.isBuy && m.pnl!==null) addFigure(figures,'Indicative P/L',signedMoney(m.pnl,m.q.currency),tone(m.pnl));
          block.append(figures);
          const note = create('p',undefined,'perf-note');
          note.append('Close: '+showDate(m.q.date)+(old(m.q.date)?' · older quote':'')+(m.predates?' · before logged date':'')+' · ');
          const link = create('a','Source'); link.href=m.q.source; link.target='_blank'; link.rel='noopener noreferrer'; note.append(link);
          block.append(note);
        }
        (ticket.querySelector('.ticket-figures')||ticket.querySelector('.ticket-top')).after(block);
      }
      if (!m.isBuy) return;
      if (!m.q || m.cost===null || m.value===null) { missing++; return; }
      const c=m.q.currency;
      if (!totals.has(c)) totals.set(c,{cost:0,value:0,count:0});
      const group=totals.get(c); group.cost+=m.cost; group.value+=m.value; group.count++;
    });
    if (anySale) {
      output.append(create('p','Sale or trim entries detected. Ticket-level comparisons remain available; aggregate holdings P/L is hidden because the journal does not identify which lots were sold.','perf-note'));
    } else if (!totals.size) {
      output.append(create('p','No comparable purchase and closing-price data available yet.','perf-note'));
    } else {
      for (const [c,g] of totals) {
        const row=create('div',undefined,'perf-figures perf-total');
        addFigure(row,'Logged cost',money(g.cost,c));
        addFigure(row,'Indicative value',money(g.value,c));
        addFigure(row,'Gain / loss',signedMoney(g.value-g.cost,c)+' ('+percent((g.value/g.cost-1)*100)+')',tone(g.value-g.cost));
        output.append(row);
      }
      if (missing) output.append(create('p',missing+' purchase'+(missing===1?'':'s')+' excluded: missing quote, units or entry price.','perf-note'));
    }
    const dates=[...dated].sort();
    status.textContent=(dates.length ? 'Closing prices: '+showDate(dates[0])+(dates.length>1?' – '+showDate(dates.at(-1)):'') : 'No matching quotes')+
      (pending?' · checking for updates…':fallback?' · fallback snapshot (refresh unavailable)':'')+
      (stale?' · older quote data':'')+(beforeTrade?' · some quotes predate logged entries':'')+'.';
  }
  async function load() {
    if (pending) return;
    pending=true; refresh.disabled=true; render();
    try {
      const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)});
      if (!r.ok) throw Error('Quote file unavailable');
      const incoming=parse(await r.json());
      // Never revert a known close to an older one; a missing symbol stays visibly unavailable.
      for (const [k,q] of quotes) if(incoming.has(k)&&incoming.get(k).date<q.date) incoming.set(k,q);
      quotes=incoming; fallback=false;
    } catch { fallback=true; }
    finally { pending=false; lastFetch=Date.now(); refresh.disabled=false; render(); }
  }
  quotes = parse(seed);
  refresh.addEventListener('click',load);
  window.addEventListener('two-three:journal-rendered',e=>{
    trades=Array.isArray(e.detail)?e.detail.slice():[];
    render();
    if(trades.length && Date.now()-lastFetch>300000) load();
  });
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden && trades.length && Date.now()-lastFetch>900000) load();
  });
})();
