/** Majority proof, checked against completed production Worlds. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { EVOLUTION_LAYOUT, EVOLUTION_TOPOLOGY, compileEvolution, evolutionRunConfiguration } from '../../src/game/skills/index.js';
import { applyRunResult } from '../../src/interface/policies/run-result.js';
import { defaultHistory } from '../../src/platform/history.js';
import { defaultMeta } from '../../src/platform/storage.js';
import { RunController } from '../../src/simulation/simulator.js';

test('a World that never holds a majority earns no coherent-majority Trophy', () => {
  const { outcome, result } = complete(20993834);
  assert.ok(result.peakCoverage > .35 && result.peakCoverage < .5);
  for (const id of ['endurance-environment-two', 'endurance-coherent-reserve'])
    assert.equal(outcome.trophyIds.includes(id), false, id);
});

/** One World grown from one Level 1 cell of every archetype, settled as the game settles it. */
function complete(seed) {
  const cells = new Map(); for (let cell = 0; cell < EVOLUTION_TOPOLOGY.nodeCount; cell++) {
    const archetype = EVOLUTION_LAYOUT.archetypeByCell[cell]; if (!cells.has(archetype)) cells.set(archetype, cell); }
  const meta = { ...defaultMeta(), evolutionLevels: [...cells.values()].sort((a, b) => a - b).map((cell) => ({ cell, level: '1' })) };
  const run = new RunController({ seed, runId: 1, strainId: 'pioneer', worldOrdinal: '1', ...evolutionRunConfiguration(compileEvolution(meta)) });
  run.start(); while (run.state.status !== 'extinct') run.advance(64);
  const result = run.buildResult(); const outcome = applyRunResult(meta, defaultHistory(), result);
  assert.equal(outcome.applied, true, outcome.reason); return { result, outcome };
}
