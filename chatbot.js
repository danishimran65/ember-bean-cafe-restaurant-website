/* Lightweight demo chat assistant. Scripted intent matching + a guided booking flow.
   In production this widget is connected to an LLM (OpenAI / Claude) and a CRM. */
(function () {
  function el(tag, attrs, html) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }
  function norm(s) { return (s || '').toLowerCase().replace(/[^a-z0-9\s@.+]/g, ' '); }

  window.DemoChat = function (cfg) {
    const c = Object.assign({
      name: 'Assistant', color: '#111', accent: '#fff', greeting: 'Hi! How can I help?',
      quick: [], faqs: [], flow: null, fallback: "I'm not sure about that yet. Want me to book something for you or connect you to the team?",
      inline: null, startOpen: false, subtitle: 'Typically replies instantly'
    }, cfg);

    const root = el('div', { class: 'dc-root' + (c.inline ? ' dc-inline' : '') });
    root.style.setProperty('--dc', c.color);
    root.style.setProperty('--dc-on', c.accent);
    root.innerHTML = `
      <button class="dc-fab" aria-label="Open chat">
        <svg viewBox="0 0 24 24" width="26" height="26"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2z"/></svg>
      </button>
      <div class="dc-panel" role="dialog" aria-label="${c.name} chat">
        <div class="dc-head">
          <div class="dc-avatar">${c.name.charAt(0)}</div>
          <div><div class="dc-title">${c.name}</div><div class="dc-sub"><span class="dc-dot"></span>${c.subtitle}</div></div>
          <button class="dc-close" aria-label="Close chat">&times;</button>
        </div>
        <div class="dc-body"></div>
        <div class="dc-quick"></div>
        <form class="dc-input"><input type="text" placeholder="Type a message..." aria-label="Message"/><button aria-label="Send">
          <svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="M3 20l18-8L3 4v6l12 2-12 2z"/></svg></button></form>
        <div class="dc-foot">Demo assistant &middot; built by Danish Imran</div>
      </div>`;
    (c.inline || document.body).appendChild(root);

    const body = root.querySelector('.dc-body');
    const quick = root.querySelector('.dc-quick');
    const form = root.querySelector('.dc-input');
    const input = form.querySelector('input');
    let flowState = null;

    function open() { root.classList.add('dc-open'); if (!c.inline) setTimeout(() => input.focus({ preventScroll: true }), 150); }
    function close() { root.classList.remove('dc-open'); }
    root.querySelector('.dc-fab').onclick = open;
    root.querySelector('.dc-close').onclick = close;

    function add(text, who) {
      const m = el('div', { class: 'dc-msg dc-' + who }, text);
      body.appendChild(m);
      body.scrollTop = body.scrollHeight;
      return m;
    }
    function bot(text, delay) {
      const t = el('div', { class: 'dc-msg dc-bot dc-typing' }, '<span></span><span></span><span></span>');
      body.appendChild(t); body.scrollTop = body.scrollHeight;
      return new Promise(r => setTimeout(() => { t.remove(); add(text, 'bot'); r(); }, delay || 650));
    }
    function setQuick(list) {
      quick.innerHTML = '';
      (list || []).forEach(q => {
        const b = el('button', { type: 'button' }, q);
        b.onclick = () => handle(q);
        quick.appendChild(b);
      });
    }

    function startFlow() {
      flowState = { step: 0, data: {} };
      setQuick([]);
      return bot(c.flow.intro).then(askStep);
    }
    function askStep() {
      const s = c.flow.steps[flowState.step];
      return bot(s.q, 500).then(() => setQuick(s.options || []));
    }
    function flowAnswer(text) {
      const s = c.flow.steps[flowState.step];
      if (s.validate && !s.validate(text)) return bot(s.error || 'Could you check that again?', 400);
      flowState.data[s.key] = text;
      flowState.step++;
      if (flowState.step < c.flow.steps.length) return askStep();
      const data = flowState.data; flowState = null;
      const lead = Object.assign({ time: new Date().toLocaleString(), source: c.name }, data);
      try {
        const all = JSON.parse(localStorage.getItem('dc_leads') || '[]');
        all.unshift(lead); localStorage.setItem('dc_leads', JSON.stringify(all.slice(0, 20)));
      } catch (e) {}
      window.dispatchEvent(new CustomEvent('dc-lead', { detail: lead }));
      return bot(c.flow.done(data), 900).then(() => setQuick(c.quick));
    }

    function handle(raw) {
      const text = (raw || '').trim();
      if (!text) return;
      add(text.replace(/</g, '&lt;'), 'user');
      input.value = '';
      if (flowState) {
        if (/^(cancel|stop|exit)$/i.test(text)) { flowState = null; return bot('No problem, booking cancelled. Anything else?').then(() => setQuick(c.quick)); }
        return flowAnswer(text);
      }
      const t = norm(text);
      if (c.flow && c.flow.trigger.some(k => t.includes(k))) return startFlow();
      let best = null, score = 0;
      c.faqs.forEach(f => {
        const s = f.keys.reduce((n, k) => n + (t.includes(k) ? k.length : 0), 0);
        if (s > score) { score = s; best = f; }
      });
      if (best) return bot(best.a).then(() => setQuick(best.next || c.quick));
      return bot(c.fallback).then(() => setQuick(c.quick));
    }
    form.onsubmit = e => { e.preventDefault(); handle(input.value); };

    let greeted = false;
    function greet() { if (greeted) return; greeted = true; bot(c.greeting, 300).then(() => setQuick(c.quick)); }
    root.querySelector('.dc-fab').addEventListener('click', greet);
    if (c.inline || c.startOpen) { open(); greet(); }
    return { open, close, ask: handle, book: () => { open(); greet(); setTimeout(() => handle(c.flow.cta || 'Book'), 900); } };
  };
})();
