const test = require('node:test');
const assert = require('node:assert');
const P = require('./plan.js');
const line = o => P.newLine({ channel: 'Meta', objective: 'Leads', start: '2027-01-01', end: '2027-01-10', budget: '1000', buy: 'CPM', price: '10', ctr: '2', rate: '10', ...o });

test('forecasts from CPM', () => {
  const f = P.forecast(line());
  assert.deepEqual([f.days, f.daily, f.impressions, f.clicks, f.results, f.cpc, f.cpr], [10, 100, 100000, 2000, 200, 0.5, 5]);
});
test('forecasts from CPC, with or without a click rate', () => {
  const f = P.forecast(line({ buy: 'CPC', price: '2' }));
  assert.deepEqual([f.impressions, f.clicks, f.results], [25000, 500, 50]);
  assert.equal(P.forecast(line({ buy: 'CPC', price: '2', ctr: '' })).impressions, null);
});
test('missing numbers give no forecast, never Infinity or NaN', () => {
  const f = P.forecast(P.newLine());
  assert.deepEqual(Object.values(f), [0, null, null, null, null, null, null]);
  assert.equal(P.forecast(line({ objective: 'Traffic' })).results, null);
});
test('weekly spend adds up to the budget exactly, across a daylight-saving change', () => {
  const plan = P.newPlan({ start: '2027-03-01', end: '2027-04-30' });
  const l = line({ start: '2027-03-04', end: '2027-04-17', budget: '1000.01' });
  const total = P.weeks(plan).reduce((t, w) => t + Math.round(P.spend(l, w) * 100), 0);
  assert.equal(total, 100001);
});
test('daily budget never overspends', () => {
  const f = P.forecast(line({ budget: '100', end: '2027-01-03' }));
  assert.equal(f.daily, 33.33);
});
test('weeks cover the plan once, and huge ranges are refused', () => {
  assert.deepEqual(P.weeks({ start: '2027-01-01', end: '2027-01-10' }), [['2027-01-01', '2027-01-07'], ['2027-01-08', '2027-01-10']]);
  assert.deepEqual(P.weeks({ start: '0001-01-01', end: '9999-01-01' }), []);
});
test('names and tracked links', () => {
  const p = P.newPlan({ client: 'Café & Co', url: 'https://example.com/?a=1' });
  const l = line({ market: 'AU' });
  assert.equal(P.campaignName(p, l), 'CAFE-CO_AU_META_LEADS_JAN27');
  assert.equal(P.trackedUrl(p, l), 'https://example.com/?a=1&utm_source=meta&utm_medium=paid_social&utm_campaign=cafe-co_au_meta_leads_jan27');
  assert.equal(P.trackedUrl({ ...p, url: 'javascript:alert(1)' }, l), '');
});
test('flags overspend, dates outside the plan and duplicate names', () => {
  const c = P.checks(P.newPlan({ budget: '1500', start: '2027-01-01', end: '2027-01-05', lines: [line(), line()] })).join(' ');
  for (const s of ['more than the total', 'outside the plan dates', 'same campaign name']) assert(c.includes(s), s);
});
test('CSV cells cannot run as formulas', () => {
  const csv = P.toCsv(P.newPlan({ lines: [line({ label: '=HYPERLINK("x")' })] }));
  assert(csv.includes(`"'=HYPERLINK(""x"")"`));
});
test('opens plans and briefs, refuses anything else', () => {
  assert.deepEqual(P.open({ kind: 'media-plan', data: JSON.parse(JSON.stringify(P.EXAMPLE)) }), P.EXAMPLE);
  const p = P.open({ kind: 'campaign-brief', data: { company: 'A', goal: 'Sell online', budget: '900', currency: 'PHP', channels: ['TikTok', 'TV or radio'], launch: '2027-02-01' } });
  assert.deepEqual([p.client, p.budget, p.currency, p.lines.length, p.lines[0].channel, p.lines[0].objective, p.lines[0].start], ['A', '900', 'PHP', 1, 'TikTok', 'Sales', '2027-02-01']);
  for (const bad of [null, {}, { kind: 'x', data: {} }]) assert.throws(() => P.open(bad));
});
test('the example plan has no warnings and spends its budget', () => {
  assert.deepEqual(P.checks(P.EXAMPLE), []);
  const t = P.totals(P.EXAMPLE);
  assert.deepEqual([t.planned, t.left, t.fee, t.cost], [12000, 0, 1200, 13200]);
});
