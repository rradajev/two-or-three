/* Two or Three — local draft importer; never publishes or reads credentials. */
(() => {
  'use strict';
  function init() {
    const byId = id => document.getElementById(id);
    const toggle = byId('addToggle'), form = byId('addForm');
    const cancel = byId('cancelTrade'), logout = byId('adminLogout');
    const keys = ['date','ticker','action','size','price','currency','thesis','exit'];
    const fields = Object.fromEntries(keys.map(k => [k, byId('f-'+k)]));
    if (!toggle || !form || !cancel || !logout || !byId('saveTrade') ||
        Object.values(fields).some(f => !f) || byId('tradeImportButton')) return;
    const button = document.createElement('button');
    button.id = 'tradeImportButton';
    button.type = 'button';
    button.className = 'admin-btn admin-only';
    button.textContent = 'Import ChatGPT draft';
    button.style.marginTop = '24px';
    button.style.marginLeft = '8px';
    button.setAttribute('aria-expanded','false');
    button.setAttribute('aria-controls','tradeImportPanel');
    const panel = document.createElement('div');
    panel.id = 'tradeImportPanel';
    panel.className = 'add-form';
    panel.innerHTML = '<h3>Import a trade draft</h3><p>Paste JSON from ChatGPT based on a confirmed execution. Review the populated ticket before saving. Nothing is published automatically.</p><label for="tradeImportJson">Trade draft (JSON)</label><textarea id="tradeImportJson" rows="7" autocomplete="off" spellcheck="false"></textarea><p id="tradeImportMessage" role="status" aria-live="polite"></p><div class="form-actions"><button type="button" class="btn-primary" id="tradeImportReview">Fill ticket for review</button><button type="button" class="btn-ghost" id="tradeImportCancel">Cancel</button></div>';
    toggle.after(button,panel);
    const input = byId('tradeImportJson'), message = byId('tradeImportMessage');
    const isAdmin = () => toggle.classList.contains('authenticated');
    function close() {
      panel.classList.remove('open');
      button.setAttribute('aria-expanded','false');
      input.value = ''; message.textContent = '';
    }
    function sync() {
      button.classList.toggle('authenticated',isAdmin());
      if (!isAdmin()) close();
    }
    new MutationObserver(sync).observe(toggle,{attributes:true,attributeFilter:['class']});
    logout.addEventListener('click',close);
    sync();
    button.addEventListener('click',() => {
      if (!isAdmin()) return;
      if (panel.classList.contains('open')) return close();
      panel.classList.add('open');
      button.setAttribute('aria-expanded','true');
      input.focus();
    });
    byId('tradeImportCancel').addEventListener('click',close);
    function validate(raw) {
      if (raw.length > 24000) throw Error('Draft is too long.');
      let data;
      try { data = JSON.parse(raw); } catch { throw Error('Paste valid JSON without code fences.'); }
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Expected one JSON object.');
      if (Object.keys(data).some(k => !keys.concat('status').includes(k))) throw Error('Unexpected draft fields.');
      if (data.status !== 'executed') throw Error('Only confirmed executed trades can be imported.');
      function str(k,max,required=true) {
        const v = data[k] ?? '';
        if (typeof v !== 'string' || v.length > max || (required && !v.trim())) throw Error('Invalid '+k+'.');
        return v.trim();
      }
      function num(k) {
        const v = data[k];
        if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw Error(k+' must be a positive number.');
        return String(v);
      }
      const date = str('date',10), parsed = new Date(date+'T00:00:00Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10)!==date) throw Error('Invalid trade date.');
      const ticker = str('ticker',32).toUpperCase(), currency = str('currency',3).toUpperCase(), action = str('action',5).toLowerCase();
      if (!/^[A-Z0-9][A-Z0-9.:-]{0,31}$/.test(ticker)) throw Error('Invalid ticker.');
      if (!/^[A-Z]{3}$/.test(currency)) throw Error('Invalid currency.');
      if (!['buy','add','trim','sell'].includes(action)) throw Error('Invalid action.');
      return {date,ticker,currency,action,size:num('size'),price:num('price'),thesis:str('thesis',8000,false),exit:str('exit',8000,false)};
    }
    byId('tradeImportReview').addEventListener('click',() => {
      if (!isAdmin()) return;
      try {
        const draft = validate(input.value);
        if (byId('saveTrade').disabled) throw Error('Wait for the current save to finish.');
        if (!window.confirm('Confirm this order was executed, not just previewed. Fill a new ticket for review?')) return;
        if (form.classList.contains('open') && keys.some(k => fields[k].value) &&
            !window.confirm('Replace the unsaved form contents? Existing published tickets will not change.')) return;
        if (form.classList.contains('open')) cancel.click();
        if (form.classList.contains('open')) throw Error('Could not close existing form.');
        toggle.click();
        if (!form.classList.contains('open')) throw Error('Could not open a new ticket.');
        Object.entries(draft).forEach(([k,v]) => { fields[k].value = v; });
        close();
        fields.ticker.focus();
        form.scrollIntoView({block:'start'});
      } catch (e) { message.textContent = e.message; }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
