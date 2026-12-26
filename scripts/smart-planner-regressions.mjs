import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { backupSchema } from '../lib/travel.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const discoveryBundle = await build({
 stdin: { contents: 'export { suggestions, toPlannerPlaces } from "./lib/discovery.ts";', resolveDir: root, loader: 'ts' },
 bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'silent',
});
const { suggestions, toPlannerPlaces } = await import('data:text/javascript;base64,' + Buffer.from(discoveryBundle.outputFiles[0].text).toString('base64'));

const places = toPlannerPlaces(suggestions);
assert.equal(places.length, 97);
assert.equal(new Set(places.map(p => p.city)).size, 12);
assert.equal(new Set(places.map(p => p.city + '|' + p.name)).size, 97);
assert.equal(places.filter(p => p.review).length, 12);
for (const p of places) {
 assert(['visit', 'food', 'coffee'].includes(p.type));
 assert(Number.isSafeInteger(p.cost) && p.cost >= 0 && Number.isSafeInteger(p.minutes) && p.minutes > 0);
 assert(p.address.length > 4 && p.sourceUrl.startsWith('https://'));
 if (p.review) assert(p.review.url.startsWith('https://') && p.review.summary && p.review.caveat);
}
const script = readFileSync(new URL('../docs/smart-planner.js', import.meta.url), 'utf8');
const source = readFileSync(new URL('../pages/smart-planner.js', import.meta.url), 'utf8');
assert.equal(script, source, 'Build artifact and authored planner must match');
const embeddedMatch = source.match(/^const DATA=(\[.*\]);$/m);
assert.ok(embeddedMatch, 'Smart Planner must contain synced DATA');
assert.deepEqual(JSON.parse(embeddedMatch[1]), places, 'Smart Planner DATA must match unified suggestions-data.json');
assert(!source.includes('if(!picked && (age==="family"||age==="senior"))'), 'Dead fallback branch must be removed');
assert(script.includes('mapsDirections(p)') && script.includes('tiktokSearch(p)') && script.includes('threadsSearch(p)'));
assert(script.includes('Asia/Ho_Chi_Minh'), 'today() must use Vietnam timezone');

function createMockEnv(fixedUtcIso) {
 const els = new Map(), captures = { blob: null }, docListeners = new Map();
 let activeEl = null;
 const element = id => {
  if (!els.has(id)) {
   const el = {
    id, value: '', textContent: '', innerHTML: '', style: {}, hidden: false, disabled: false, inert: false,
    attrs: new Map(), focusCount: 0, options: [],
    add(option) { this.options.push(option); if (!this.value) this.value = option.value; },
    append() {}, appendChild() {}, addEventListener() {},
    setAttribute(k, v) { this.attrs.set(k, v); },
    removeAttribute(k) { this.attrs.delete(k); },
    focus() { this.focusCount++; activeEl = this; },
    closest() { return null; },
    click() { this.onclick?.(); }, remove() {},
   };
   els.set(id, el);
  }
  return els.get(id);
 };
 const focusables = [element('mt-close'), element('mt-city'), element('mt-export-focus-last')];
 const wrapProxy = () => {
  const el = element('created-div-wrap');
  el.querySelectorAll = () => focusables;
  return el;
 };
 let divCount = 0;
 const dom = {
  get activeElement() { return activeEl; },
  documentElement: { classList: { toggle() {}, contains() { return false; } } },
  body: { append() {}, appendChild() {}, style: {} },
  getElementById: element,
  createElement: tag => {
   if (tag === 'div') {
    divCount++;
    if (divCount === 3) return wrapProxy();
   }
   return element('created-' + tag + '-' + divCount);
  },
  querySelectorAll: () => [],
  addEventListener(type, cb) { docListeners.set(type, cb); },
 };
 class OptionMock { constructor(text, value) { this.text = text; this.value = value; } }
 const urlMock = { createObjectURL(blob) { captures.blob = blob; return 'blob:mock'; }, revokeObjectURL() {} };
 const RealDate = Date;
 class FixedDate extends RealDate {
  constructor(...args) { super(...(args.length ? args : [fixedUtcIso])); }
  static now() { return RealDate.parse(fixedUtcIso); }
 }
 new Function('document', 'Option', 'URL', 'setTimeout', 'Date', script)(dom, OptionMock, urlMock, () => {}, fixedUtcIso ? FixedDate : RealDate);
 return { element, dom, captures, docListeners, focusables, getActive: () => activeEl, setActive: el => { activeEl = el; } };
}

// Verify Vietnam timezone rollover: 2026-12-01T18:30:00Z is 2026-12-02 01:30 in Asia/Ho_Chi_Minh -> +7 days = 2026-12-09
const tzEnv = createMockEnv('2026-12-01T18:30:00Z');
assert.equal(tzEnv.element('mt-start').value, '2026-12-09', 'today() must compute +7 days in Asia/Ho_Chi_Minh');

// Verify Tab focus trap, #root inert, and focus return to #mt-open
const a11y = createMockEnv('2026-12-01T05:00:00Z');
const rootEl = a11y.element('root');
const openBtn = a11y.element('mt-open');
const wrapEl = a11y.element('created-div-wrap');
assert.equal(wrapEl.hidden, true);
assert.equal(rootEl.inert, false);
openBtn.onclick();
assert.equal(wrapEl.hidden, false);
assert.equal(rootEl.inert, true, '#root must be inert while overlay is open');
assert.equal(rootEl.attrs.get('aria-hidden'), 'true');
assert.equal(a11y.getActive(), a11y.element('mt-close'), 'Opening modal focuses close button');
// Tab from last focusable wraps to first
a11y.setActive(a11y.focusables[2]);
let prevented = false;
a11y.docListeners.get('keydown')({ key: 'Tab', shiftKey: false, preventDefault() { prevented = true; } });
assert.equal(prevented, true);
assert.equal(a11y.getActive(), a11y.focusables[0], 'Tab wraps from last to first focusable');
// Shift+Tab from first wraps to last
prevented = false;
a11y.docListeners.get('keydown')({ key: 'Tab', shiftKey: true, preventDefault() { prevented = true; } });
assert.equal(prevented, true);
assert.equal(a11y.getActive(), a11y.focusables[2], 'Shift+Tab wraps from first to last focusable');
// Escape closes modal, clears inert, returns focus to #mt-open
a11y.docListeners.get('keydown')({ key: 'Escape' });
assert.equal(wrapEl.hidden, true);
assert.equal(rootEl.inert, false, '#root inert must be cleared on close');
assert.equal(rootEl.attrs.has('aria-hidden'), false);
assert.equal(a11y.getActive(), openBtn, 'Focus must return to #mt-open on close');

const env = createMockEnv();
const { element, captures } = env;
assert.equal(element('mt-city').options.length, 12);
assert(element('mt-cards').innerHTML.includes('google.com/maps/dir'));
assert(element('mt-cards').innerHTML.includes('tiktok.com/search'));
assert(element('mt-cards').innerHTML.includes('reddit.com/search'));
assert(element('mt-cards').innerHTML.includes('threads.com'));
function generate(city, days, people, budget, age = 'young', pace = 'balanced', date = '2026-12-04') {
 Object.assign(element('mt-city'), { value: city }); Object.assign(element('mt-days'), { value: String(days) });
 Object.assign(element('mt-people'), { value: String(people) }); Object.assign(element('mt-budget'), { value: String(budget) });
 Object.assign(element('mt-age'), { value: age }); Object.assign(element('mt-pace'), { value: pace }); Object.assign(element('mt-start'), { value: date });
 element('mt-result').innerHTML = ''; element('mt-result').textContent = '';
 element('mt-form').onsubmit({ preventDefault() {} });
 return element('mt-result').innerHTML || element('mt-result').textContent;
}

// Verify repeated-spot warning fires when same spot repeats across days (Hà Nội has 1 coffee -> 3 days repeats coffee!)
const hanoi3 = generate('Hà Nội', 3, 2, 4500000, 'young', 'balanced', '2026-12-04');
assert.match(hanoi3, /Một số địa điểm được lặp lại/, 'Must warn when a spot is repeated across days');
const hanoi1 = generate('Hà Nội', 1, 2, 4500000, 'young', 'balanced', '2026-12-04');
assert.doesNotMatch(hanoi1, /Một số địa điểm được lặp lại/, 'Must not falsely warn when no spot repeats');

let passed = 0;
for (const city of new Set(places.map(p => p.city))) {
 for (const [days, people, budget, age, pace] of [[1, 1, 150000, 'young', 'active'], [3, 2, 4500000, 'young', 'balanced'], [4, 4, 3000000, 'family', 'relaxed'], [10, 2, 3000000, 'senior', 'relaxed']]) {
  const html = generate(city, days, people, budget, age, pace);
  assert(html.includes('mt-plan-head'), city + ': no planner result');
  assert.equal((html.match(/class="mt-day"/g) || []).length, days);
  assert(!html.includes('NaN'), city + ': NaN schedule');
  element('mt-export').onclick();
  const text = await captures.blob.text(), backup = JSON.parse(text);
  const parsed = backupSchema.safeParse(backup);
  assert(parsed.success, city + ': ' + parsed.error?.issues[0]?.message);
  const trip = parsed.data.trips[0];
  assert.equal(trip.people, people);
  assert.equal(trip.budget, budget);
  assert.equal(trip.activities.length <= days * 4, true);
  assert.equal(trip.expenses.length, days * 2 - 1, 'One lodging charge per night, not per day');
  const cost = trip.activities.reduce((n, a) => n + a.cost * people, 0) + trip.expenses.reduce((n, e) => n + e.cost * people, 0);
  assert(cost <= budget, 'Planner should not exceed entered budget');
  for (const a of trip.activities) assert(a.startTime < a.endTime, 'Activity ends after it starts');
  passed++;
 }
}
assert.match(generate('Hà Nội', 3, 2, 4500000, 'young', 'balanced', '2026-02-30'), /Kiểm tra ngày hợp lệ/);
assert.match(generate('Hà Nội', 10, 2, 4500000, 'young', 'balanced', '2199-12-30'), /Kiểm tra ngày hợp lệ/);
assert.match(generate('Hà Nội', 3, 2, 4500000, 'young', 'balanced', '2200-01-01'), /Kiểm tra ngày hợp lệ/);

// Verify Dark Mode panels + mobile toast lift + WCAG AA contrast in CSS
const plannerCss = readFileSync(new URL('../pages/smart-planner.css', import.meta.url), 'utf8');
assert.equal(plannerCss, readFileSync(new URL('../docs/smart-planner.css', import.meta.url), 'utf8'));
for (const sel of ['.on-the-go', '.split-totals', '.settlement-suggestions', '.draft-banner', '.research-link', '.source-search-tools', '.day-note', '.warning', '.shift-choice']) {
 assert(plannerCss.includes('html.mt-dark ' + sel), 'Missing dark mode override for ' + sel);
}
assert(plannerCss.includes('calc(72px + env(safe-area-inset-bottom))') && plannerCss.includes('z-index:90'), 'Mobile toast must lift above #mt-tools');
const globalsCss = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
for (const failing of ['#748071', '#909a89', '#8a907a']) assert(!globalsCss.includes(failing), 'Failing low-contrast color still present: ' + failing);
const lum = hex => {
 const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
 return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
for (const bg of ['#ffffff', '#f7f8fa', '#f4f3ec', '#edf3ef']) {
 assert(contrast('#556154', bg) >= 4.5, `Secondary text #556154 on ${bg} must meet WCAG AA >= 4.5:1`);
}

console.log('PASS 97 unified places, 12 sourced summaries, ' + passed + ' exported trip cases, VN tz, repeat warnings, focus trap, dark mode & WCAG contrast.');
