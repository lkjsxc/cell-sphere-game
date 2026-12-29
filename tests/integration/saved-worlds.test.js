/** Finished Worlds across a reload and a second tab, on the production driver, session, and stores. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTopology } from '../../src/world/icosphere.js';
import { loadMeta } from '../../src/platform/storage.js';
import { loadHistory } from '../../src/platform/history.js';
import { createRecentRuns } from '../../src/platform/recent-runs.js';
import { createAppState } from '../../src/interface/app-state.js';
import { createRunDriver } from '../../src/interface/run-driver.js';
import { handleRunMessage } from '../../src/interface/app-message.js';
import { createHistoryPlayback } from '../../src/interface/history-playback.js';
import { createContinuation } from '../../src/interface/policies/continuation.js';
import { createWorldReplacementState, finishAbandoned, finishRun, requestWorldReplacement } from '../../src/interface/policies/run-session.js';

function memoryStorage() { const values = new Map(); return { getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => { values.set(key, String(value)); }, removeItem: (key) => { values.delete(key); } }; }
/** Only the IndexedDB calls recent-runs makes, each settled in a later microtask. */
function memoryIndexedDb() {
  const rows = new Map(); const later = (target, name) => { queueMicrotask(() => target[name]?.()); return target; };
  const store = { put: (row) => { rows.set(row.id, structuredClone(row)); }, delete: (id) => { rows.delete(id); }, clear: () => rows.clear(),
    get: (id) => later({ result: structuredClone(rows.get(id)) }, 'onsuccess'),
    getAll: () => later({ result: structuredClone([...rows.values()]) }, 'onsuccess') };
  return { open: () => later({ result: { transaction: () => later({ objectStore: () => store }, 'oncomplete') } }, 'onsuccess') };
}
function elements() { return new Proxy({}, { get(target, name) { return target[name] ??= { textContent: '', dataset: {},
  classList: { toggle() {}, add() {}, remove() {} }, setAttribute() {}, removeAttribute() {}, replaceChildren() {}, append() {} }; } }); }
const quiet = () => new Proxy({}, { get: () => () => {} });

function openTab() {
  const flow = createAppState(); const topo = createTopology(4); const meta = loadMeta();
  const app = { flow, get phase() { return flow.phase; }, get scene() { return flow.scene; }, meta, archive: loadHistory(),
    resultKeys: new Set(meta.resultKeys), settings: { autoContinue: false }, speed: 1, el: elements(), topo, topo4: topo,
    camera: {}, worldSessionSequence: 0, presentationGeneration: 0, worldReplacement: createWorldReplacementState(),
    requestId: 0, requestGeneration: 0, continuation: createContinuation(), currentHistory: [],
    presentationAudit: { blankFrames: 0 }, renderer: quiet(), surfaces: quiet(), inspector: quiet(), historyUi: quiet(),
    metricUi: quiet(), newWorld: quiet(), settingsUi: quiet(), memoryUi: quiet(), trophyUi: quiet(), timeDial: quiet(),
    pause: quiet(), trophyNotifications: quiet(), makeRenderer() {}, resize() {}, focusCamera() {}, closeActiveOverlay() {},
    metricModel() {}, updateContinuation() {}, openResult() {}, selectScene(scene) { flow.select(scene); },
    mergeHistory() {}, finishRun: (result, visual) => finishRun(app, result, visual), finishAbandoned: (summary) => finishAbandoned(app, summary) };
  app.driver = createRunDriver({ worker: false }, (message) => handleRunMessage(app, message));
  app.historyPlayback = createHistoryPlayback(app); return app;
}
function grow(app) { assert.equal(requestWorldReplacement(app, 'title-grow'), true); assert.equal(app.phase, 'running'); }
function finish(app) { for (let slice = 1; app.phase === 'running' && slice < 2_000; slice++) app.driver.frame(1_600, slice * 1_600);
  assert.equal(app.phase, 'result'); }
async function browser(run) {
  const names = ['document', 'location', 'localStorage', 'indexedDB']; const before = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  const values = [{ createElement: () => ({}) }, { search: '' }, memoryStorage(), memoryIndexedDb()];
  names.forEach((name, index) => Object.defineProperty(globalThis, name, { value: values[index], configurable: true, writable: true }));
  try { await run(); } finally { names.forEach((name, index) => { delete globalThis[name];
    if (before[index]) Object.defineProperty(globalThis, name, before[index]); }); }
}

test('a finished World keeps its visual checkpoints after a reload', () => browser(async () => {
  const app = openTab(); grow(app); finish(app);
  await new Promise((resolve) => setTimeout(resolve, 50));
  const saved = loadHistory().worlds.at(-1); assert.ok(saved);
  const record = await createRecentRuns().get(saved.id);
  assert.ok(record, 'visual checkpoints were stored'); assert.equal(record.seed, saved.seed);
}));

test('an older tab that starts a World keeps the Worlds another tab finished', () => browser(() => {
  const older = openTab(); const newer = openTab();
  grow(newer); finish(newer); const earned = loadMeta();
  assert.equal(earned.runs, '1'); assert.notEqual(earned.totalEchoes, '0');
  grow(older); assert.equal(loadMeta().runs, '1'); assert.equal(loadMeta().totalEchoes, earned.totalEchoes);
  finish(older); assert.equal(loadMeta().runs, '2');
  assert.deepEqual(loadHistory().worlds.map((world) => world.worldOrdinal), ['1', '2']);
}));

test('an older tab that finishes a World does not write over newer Worlds', () => browser(() => {
  const older = openTab(); grow(older); const newer = openTab();
  grow(newer); finish(newer); grow(newer); finish(newer); const earned = loadMeta(); const worlds = loadHistory().worlds.length;
  finish(older); assert.deepEqual(loadMeta(), earned); assert.equal(loadHistory().worlds.length, worlds);
  grow(older); assert.equal(older.meta.runs, earned.runs); assert.equal(loadMeta().totalEchoes, earned.totalEchoes);
}));

test('Worlds only started in another tab do not cost this tab its result', () => browser(() => {
  const older = openTab(); grow(older); const newer = openTab(); grow(newer); grow(newer);
  finish(older); assert.equal(loadMeta().runs, '1'); assert.equal(loadMeta().worldSeedIndex, '3');
}));

test('a single new World in another tab keeps its seed when this one finishes', () => browser(() => {
  const older = openTab(); grow(older); const newer = openTab(); grow(newer);
  finish(older); assert.equal(loadMeta().runs, '1'); assert.equal(loadMeta().worldSeedIndex, '2');
}));
