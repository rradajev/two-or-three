/* Two or Three — read-only daily closing-price and purchase-matched S&P 500 comparison. */
(() => {
  'use strict';
  const url = 'https://raw.githubusercontent.com/rradajev/two-or-three/refs/heads/market-quotes/market-quotes.json';
  const seed = {"version":1,"quotes":[{"ticker":"BSP","currency":"USD","close":43.015,"date":"2026-12-28","source":"https://www.investing.com/equities/bending-spoons-s-p-a-historical-data","provider":"ChatGPT market-data feed (regular-session close)"},{"ticker":"CBRS","currency":"USD","close":124.55,"date":"2026-12-28","source":"https://stockanalysis.com/stocks/cbrs/history/","provider":"ChatGPT market-data feed (regular-session close)"},{"ticker":"CRM","currency":"USD","close":156.03,"date":"2026-12-28","source":"https://investor.salesforce.com/stock-info/","provider":"ChatGPT market-data feed (regular-session close)"}]};
  const benchmarkUrl = 'https://raw.githubusercontent.com/rradajev/two-or-three/refs/heads/market-quotes/benchmark-quotes.json';
  const benchmarkSeed = {"version":1,"index":"SPX","currency":"USD","closes":[{"date":"2026-08-12","close":7748.5,"source":"https://fred.stlouisfed.org/data/SP500"},{"date":"2026-08-26","close":7675.7,"source":"https://fred.stlouisfed.org/data/SP500"},{"date":"2026-09-01","close":7631.47,"source":"https://fred.stlouisfed.org/data/SP500"},{"date":"2026-09-14","close":7619.98,"source":"https://fred.stlouisfed.org/data/SP500"},{"date":"2026-09-15","close":7585.73,"source":"https://fred.stlouisfed.org/data/SP500"},{"date":"2026-12-24","close":7430.93,"source":"https://fred.stlouisfed.org/data/SP500"},{"date":"2026-12-28","close":7418.97,"source":"https://apnews.com/article/1ddfc7c05f6a6ae4723282764044f2be"}],"entryDates":[{"loggedDate":"2026-09-12","closeDate":"2026-09-14"},{"loggedDate":"2026-12-26","closeDate":"2026-12-28"}]};
  const root = document.getElementById('performanceSummary');
  const journal = document.getElementById('journalContent');
  if (!root || !journal) return;
  const refresh = document.getElementById('performanceRefresh');
  const output = document.getElementById('performanceOutput');
  const status = document.getElementById('performanceStatus');
  let trades = [], quotes = new Map(), benchmark = {closes:new Map(),entryDates:new Map()}, lastFetch = 0, pending = false, fallback = true, benchmarkFallback = true;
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
  function safeSource(raw) {
    try { const u = new URL(raw); return u.protocol === 'https:' && !u.username && !u.password ? u.href : null; } catch { return null; }
  }
  function parseBenchmark(data) {
    if (!data || data.version !== 1 || data.index !== 'SPX' || data.currency !== 'USD' || !Array.isArray(data.closes) || data.closes.length > 12000 || !Array.isArray(data.entryDates) || data.entryDates.length > 12000) throw Error('Invalid benchmark data');
    const closes = new Map(), entryDates = new Map();
    for (const row of data.closes) {
      if (!row || !dateValid(row.date) || !positive(row.close)) continue;
      const source = safeSource(row.source);
      if (source) closes.set(row.date,{date:row.date,close:row.close,source});
    }
    if (!closes.size) throw Error('No valid benchmark data');
    for (const row of data.entryDates) {
      if (!row || !dateValid(row.loggedDate) || !dateValid(row.closeDate) || row.closeDate <= row.loggedDate || !closes.has(row.closeDate) || closes.has(row.loggedDate)) continue;
      const gap = (Date.parse(row.closeDate)-Date.parse(row.loggedDate))/86400000;
      if (gap <= 7) entryDates.set(row.loggedDate,row.closeDate);
    }
    return {closes,entryDates};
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
  const points = n => (n<0?'−':n>0?'+':'')+Math.abs(n).toFixed(2)+' pp';
  const showDate = s => new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const old = s => Date.now()-new Date(s+'T00:00:00Z').getTime()>5*86400000;
  function measure(t) {
    const q = quotes.get(key(symbol(t),currency(t.currency)));
    const entry = number(t.price), units = number(t.size??t.shares);
    const action = String(t.action||'buy').toLowerCase();
    const isBuy = ['buy','add'].includes(action);
    if (!q) return {q:null,isBuy};
    const predates = dateValid(t.date)&&q.date<t.date;
    const change = !predates && positive(entry) ? (q.close/entry-1)*100 : null;
    const cost = positive(entry)&&positive(units) ? entry*units : null;
    const value = !predates && positive(units) ? q.close*units : null;
    const m = {q,isBuy,change,cost,value,pnl:cost!==null&&value!==null?value-cost:null,predates};
    if (isBuy && q.currency === 'USD' && dateValid(t.date) && change!==null) {
      const startDate = benchmark.closes.has(t.date) ? t.date : benchmark.entryDates.get(t.date);
      const start = benchmark.closes.get(startDate), end = benchmark.closes.get(q.date);
      if (start && end && end.date >= start.date) {
        const ratio = end.close/start.close;
        m.bench = {start,end,change:(ratio-1)*100,value:cost===null?null:cost*ratio};
      }
    }
    return m;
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
    let usdBuys=0, matchedCost=0, matchedValue=0, matchedIndexValue=0, matchedCount=0;
    const matchedEnds = new Set();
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
          if (m.q.provider && typeof m.q.provider === 'string') note.append(m.q.provider.slice(0,120)+' · ');
          const link = create('a','Quote history'); link.href=m.q.source; link.target='_blank'; link.rel='noopener noreferrer'; note.append(link);
          block.append(note);
          if (m.predates) block.append(create('p','Return unavailable until there is a closing price on or after the logged date.','perf-note'));
          if (m.isBuy && m.q.currency === 'USD') {
            if (m.bench) {
              const figures = create('div',undefined,'perf-figures');
              addFigure(figures,'S&P 500',percent(m.bench.change),tone(m.bench.change));
              addFigure(figures,'Vs S&P 500',points(m.change-m.bench.change),tone(m.change-m.bench.change));
              block.append(figures);
              const benchNote=create('p',undefined,'perf-note');
              benchNote.append('Index: '+showDate(m.bench.start.date)+' – '+showDate(m.bench.end.date)+(m.bench.start.date!==t.date?' (next trading session)':'')+' · ');
              const indexLink=create('a','Index close'); indexLink.href=m.bench.end.source; indexLink.target='_blank'; indexLink.rel='noopener noreferrer'; benchNote.append(indexLink);
              block.append(benchNote);
            } else block.append(create('p','S&P 500 comparison pending verified matching dates.','perf-note'));
          } else if (m.isBuy) block.append(create('p','S&P 500 comparison available for USD purchases only.','perf-note'));
        }
        (ticket.querySelector('.ticket-figures')||ticket.querySelector('.ticket-top')).after(block);
      }
      if (!m.isBuy) return;
      if (currency(t.currency)==='USD') usdBuys++;
      if (!m.q || m.cost===null || m.value===null) { missing++; return; }
      if (m.bench && m.bench.value!==null) {
        matchedCount++; matchedCost+=m.cost; matchedValue+=m.value; matchedIndexValue+=m.bench.value; matchedEnds.add(m.bench.end.date);
      }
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
      if (missing) output.append(create('p',missing+' purchase'+(missing===1?'':'s')+' excluded: missing valid quote on/after entry, units or entry price.','perf-note'));
      if (usdBuys) {
        const heading=create('h3','S&P 500 benchmark','perf-benchmark-heading');
        output.append(heading);
        if (matchedCount && matchedCost>0 && matchedEnds.size===1) {
          const actual=(matchedValue/matchedCost-1)*100, expected=(matchedIndexValue/matchedCost-1)*100;
          const row=create('div',undefined,'perf-figures perf-total');
          addFigure(row,'Same-cash-flow index value',money(matchedIndexValue,'USD'));
          addFigure(row,'Matched portfolio',percent(actual),tone(actual));
          addFigure(row,'S&P 500 return',percent(expected),tone(expected));
          addFigure(row,'Relative return',points(actual-expected),tone(actual-expected));
          output.append(row);
          output.append(create('p','Matched '+matchedCount+' of '+usdBuys+' USD purchases · '+money(matchedCost,'USD')+' original cost · as of '+showDate([...matchedEnds][0])+'.'+(matchedCount<usdBuys?' Comparison covers only the matched subset.':''),'perf-note'));
        } else output.append(create('p',matchedEnds.size>1?'Aggregate benchmark pending a common closing date; see individual ticket comparisons.':'Benchmark pending verified purchase-date and closing-date levels.','perf-note'));
        output.append(create('p','Hypothetical investment of the same cash amount at each index close on the logged date (next trading session for non-market days). Price return only; not intraday execution or an investable fund return.','perf-note'));
      }
    }
    const dates=[...dated].sort();
    status.textContent=(dates.length ? 'Closing prices: '+showDate(dates[0])+(dates.length>1?' – '+showDate(dates.at(-1)):'') : 'No matching quotes')+
      (pending?' · checking for updates…':fallback?' · fallback snapshot (refresh unavailable)':'')+
      (stale?' · older quote data':'')+(beforeTrade?' · some quotes predate logged entries':'')+
      (!pending && benchmarkFallback?' · benchmark snapshot fallback':'')+'.';
  }
  async function load() {
    if (pending) return;
    pending=true; refresh.disabled=true; render();
    try {
      const get = async (endpoint) => {
        const r=await fetch(endpoint,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)});
        if (!r.ok) throw Error('Quote file unavailable');
        return r.json();
      };
      const [marketResult,indexResult]=await Promise.allSettled([get(url).then(parse),get(benchmarkUrl).then(parseBenchmark)]);
      if (marketResult.status==='fulfilled') {
        const incoming=marketResult.value;
        for (const [k,q] of quotes) if(incoming.has(k)&&incoming.get(k).date<q.date) incoming.set(k,q);
        quotes=incoming; fallback=false;
      } else fallback=true;
      if (indexResult.status==='fulfilled') {
        const next=indexResult.value;
        // A cached/partially updated feed must not forget previously verified dates.
        benchmark={closes:new Map([...benchmark.closes,...next.closes]),entryDates:new Map([...benchmark.entryDates,...next.entryDates])};
        benchmarkFallback=false;
      } else benchmarkFallback=true;
    } catch { fallback=true; benchmarkFallback=true; }
    finally { pending=false; lastFetch=Date.now(); refresh.disabled=false; render(); }
  }
  quotes = parse(seed);
  benchmark=parseBenchmark(benchmarkSeed);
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
