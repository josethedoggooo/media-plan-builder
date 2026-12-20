// The maths, the checks and the exports. No DOM here, so it can be tested in Node.
(function (root) {
  const DAY = 864e5;
  const CURRENCIES = ['USD', 'AUD', 'PHP', 'EUR', 'GBP', 'CAD', 'NZD', 'SGD', 'INR', 'JPY'];
  const CHANNELS = { // name: [code in campaign names, utm_source, utm_medium]
    'Meta': ['META', 'meta', 'paid_social'], 'Google Search': ['GSEARCH', 'google', 'cpc'], 'YouTube': ['YT', 'youtube', 'paid_video'],
    'TikTok': ['TIKTOK', 'tiktok', 'paid_social'], 'LinkedIn': ['LINKEDIN', 'linkedin', 'paid_social'], 'Display': ['DISPLAY', 'display', 'display'], 'Other': ['OTHER', 'other', 'paid'],
  };
  const OBJECTIVES = ['Awareness', 'Traffic', 'Leads', 'Sales'];
  const PLAN = { client: 'text', campaign: 'text', currency: CURRENCIES, budget: 'number', fee: 'number', start: 'date', end: 'date', url: 'text' };
  const LINE = { channel: Object.keys(CHANNELS), market: 'text', label: 'text', objective: OBJECTIVES, start: 'date', end: 'date', budget: 'number', buy: ['CPM', 'CPC'], price: 'number', ctr: 'number', rate: 'number' };
  const MAX_LINES = 100;

  const date = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)) ? v : '';
  const value = (v, type) => Array.isArray(type) ? (type.includes(v) ? v : type[0])
    : type === 'date' ? date(v)
    : type === 'number' ? (typeof v === 'string' && v.trim() && Number(v) >= 0 && isFinite(v) ? v : '')
    : typeof v === 'string' ? v.slice(0, 500) : '';
  const shape = (o, spec) => Object.fromEntries(Object.entries(spec).map(([k, t]) => [k, value(o && o[k], t)]));
  const newLine = (o = {}) => shape(o, LINE);
  const newPlan = (o = {}) => ({ ...shape(o, PLAN), lines: (Array.isArray(o.lines) ? o.lines : []).slice(0, MAX_LINES).map(newLine) });

  // Opens a saved plan, or starts one from a Campaign Brief Builder file.
  function open(file) {
    const d = file && file.data;
    if (!d || typeof d !== 'object') throw new Error('Not a plan or brief file.');
    if (file.kind === 'media-plan') return newPlan(d);
    if (file.kind !== 'campaign-brief') throw new Error('Not a plan or brief file.');
    const objective = { 'Make more people aware of us': 'Awareness', 'Launch something new': 'Awareness', 'Sell online': 'Sales' }[d.goal] || 'Leads';
    const channels = (Array.isArray(d.channels) ? d.channels : []).filter(c => c in CHANNELS);
    return newPlan({ client: d.company, campaign: d.campaign, currency: d.currency, budget: d.budget, start: d.launch, end: d.end, url: d.website,
      lines: channels.map(channel => ({ channel, objective, start: d.launch, end: d.end, buy: channel === 'Google Search' ? 'CPC' : 'CPM' })) });
  }

  const num = v => Number(v) || 0;
  const days = (a, b) => a && b && b >= a ? Math.round((Date.parse(b) - Date.parse(a)) / DAY) + 1 : 0;
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const cents = v => Math.round(num(v) * 100);

  // Expected delivery of one line. null means "not enough numbers to say".
  function forecast(l) {
    const budget = num(l.budget), price = num(l.price), ctr = num(l.ctr) / 100, rate = num(l.rate) / 100, n = days(l.start, l.end);
    const impressions = !budget || !price ? null : l.buy === 'CPM' ? budget / price * 1000 : ctr ? budget / price / ctr : null;
    const clicks = !budget || !price ? null : l.buy === 'CPC' ? budget / price : ctr ? impressions * ctr : null;
    const results = ['Leads', 'Sales'].includes(l.objective) && clicks && rate ? clicks * rate : null;
    // Rounded down, so running the daily budget for the whole flight never overspends.
    return { days: n, daily: n ? Math.floor(cents(l.budget) / n) / 100 : null, impressions, clicks, results, cpc: clicks ? budget / clicks : null, cpr: results ? budget / results : null };
  }

  // Seven-day blocks from the first day. Blank if the dates are missing or the flight is over two years.
  function weeks(p) {
    const n = days(p.start, p.end);
    if (!n || n > 731) return [];
    return Array.from({ length: Math.ceil(n / 7) }, (_, i) => {
      const a = Date.parse(p.start) + i * 7 * DAY;
      return [iso(a), iso(Math.min(a + 6 * DAY, Date.parse(p.end)))];
    });
  }
  // Spend inside [a, b]. Cumulative rounding, so the weeks always add up to the line budget.
  function spend(l, [a, b]) {
    const n = days(l.start, l.end);
    if (!n) return 0;
    const upTo = d => Math.round(cents(l.budget) * Math.min(n, Math.max(0, (Date.parse(d) - Date.parse(l.start)) / DAY + 1)) / n);
    return (upTo(b) - upTo(iso(Date.parse(a) - DAY))) / 100;
  }

  const code = s => s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  function campaignName(p, l) {
    const m = l.start && new Date(l.start).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase() + l.start.slice(2, 4);
    return [p.client, l.market, CHANNELS[l.channel][0], l.objective, l.label, m].map(s => code(s || '')).filter(Boolean).join('_');
  }
  function trackedUrl(p, l) {
    let u;
    try { u = new URL(p.url); } catch { return ''; }
    if (!/^https?:$/.test(u.protocol)) return '';
    const [, source, medium] = CHANNELS[l.channel];
    u.searchParams.set('utm_source', source); u.searchParams.set('utm_medium', medium); u.searchParams.set('utm_campaign', campaignName(p, l).toLowerCase());
    return u.href;
  }

  function totals(p) {
    const sum = f => p.lines.reduce((t, l) => t + (f(l) || 0), 0);
    const planned = sum(l => cents(l.budget)) / 100, of = o => sum(l => l.objective === o && forecast(l).results);
    const fee = Math.round(planned * num(p.fee)) / 100;
    return { planned, left: (cents(p.budget) - cents(planned)) / 100, fee, cost: planned + fee, impressions: sum(l => forecast(l).impressions), clicks: sum(l => forecast(l).clicks), leads: of('Leads'), sales: of('Sales') };
  }

  function checks(p) {
    const out = [], t = totals(p), names = p.lines.map(l => campaignName(p, l));
    if (!num(p.budget)) out.push('Set a total media budget.');
    else if (t.left < 0) out.push('The lines add up to more than the total media budget.');
    if (!p.start || !p.end) out.push('Set the plan start and end dates.');
    else if (p.end < p.start) out.push('The plan ends before it starts.');
    else if (!weeks(p).length) out.push('The plan is longer than two years, so there is no weekly view.');
    if (p.url && p.lines.length && !trackedUrl(p, p.lines[0])) out.push('The landing page must be a full address starting with https://.');
    p.lines.forEach((l, i) => {
      const say = s => out.push(`Line ${i + 1} (${l.channel}): ${s}`), f = forecast(l);
      if (!num(l.budget)) say('add a budget.');
      if (!l.start || !l.end) say('add start and end dates.');
      else if (!f.days) say('it ends before it starts.');
      else if (p.start && p.end && (l.start < p.start || l.end > p.end)) say('it runs outside the plan dates, so the weekly view misses some spend.');
      if (num(l.ctr) > 100 || num(l.rate) > 100) say('a rate is over 100%.');
      if (!num(l.price)) say(`add an expected ${l.buy} to see a forecast.`);
      else if (f.clicks === null && num(l.budget)) say('add a click rate to estimate clicks.');
      else if (f.clicks && f.results === null && ['Leads', 'Sales'].includes(l.objective)) say(`add the share of clicks that become ${l.objective.toLowerCase()}.`);
      if (names.indexOf(names[i]) !== i) say('it has the same campaign name as an earlier line. Add a label.');
    });
    return out;
  }

  // Quotes every cell, and stops spreadsheets from running text that looks like a formula.
  const cell = v => typeof v === 'number' ? String(v) : `"${String(v ?? '').replace(/^(?=[=+\-@\t\r])/, "'").replace(/"/g, '""')}"`;
  function toCsv(p) {
    const w = weeks(p), r = (n, d = 0) => n === null ? '' : Number(n.toFixed(d));
    const head = ['Campaign name', 'Channel', 'Market', 'Label', 'Objective', 'Start', 'End', 'Days', `Budget (${p.currency})`, 'Daily budget', 'Buying', 'Expected price', 'CTR %', 'Result rate %',
      'Impressions', 'Clicks', 'CPC', 'Results', 'Cost per result', 'Tracked URL', ...w.map(x => 'Week of ' + x[0])];
    const rows = p.lines.map(l => { const f = forecast(l);
      return [campaignName(p, l), l.channel, l.market, l.label, l.objective, l.start, l.end, f.days, num(l.budget), r(f.daily, 2), l.buy, num(l.price), num(l.ctr), num(l.rate),
        r(f.impressions), r(f.clicks), r(f.cpc, 2), r(f.results, 1), r(f.cpr, 2), trackedUrl(p, l), ...w.map(x => spend(l, x))]; });
    return '\ufeff' + [head, ...rows].map(x => x.map(cell).join(',')).join('\r\n') + '\r\n';
  }

  const EXAMPLE = newPlan({ client: 'Northside Coffee', campaign: 'Office subscriptions (made-up numbers)', currency: 'AUD', budget: '12000', fee: '10', start: '2027-03-01', end: '2027-04-25', url: 'https://example.com/offices', lines: [
    { channel: 'Meta', market: 'AU', label: 'Video', objective: 'Awareness', start: '2027-03-01', end: '2027-03-21', budget: '3000', buy: 'CPM', price: '15', ctr: '1' },
    { channel: 'Meta', market: 'AU', label: 'Form', objective: 'Leads', start: '2027-03-15', end: '2027-04-25', budget: '5000', buy: 'CPM', price: '20', ctr: '1.2', rate: '5' },
    { channel: 'Google Search', market: 'AU', objective: 'Leads', start: '2027-03-01', end: '2027-04-25', budget: '4000', buy: 'CPC', price: '4', ctr: '5', rate: '6' },
  ] });

  const api = { CHANNELS, OBJECTIVES, CURRENCIES, MAX_LINES, EXAMPLE, newLine, newPlan, open, forecast, weeks, spend, campaignName, trackedUrl, totals, checks, toCsv };
  if (typeof module !== 'undefined') module.exports = api; else root.Plan = api;
})(this);
