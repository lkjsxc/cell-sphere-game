import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runTransport } from '../../../src/simulation/transport.js';

test('regrowth reinforces a reconnected edge immediately and pruning waits until age 41', () => {
  const state = {
    topo: { edgeCount: 5, nodeCount: 4, edgeA: [0, 1, 0, 1, 2], edgeB: [1, 2, 2, 3, 3] },
    fields: {}, traits: { regrow: 1.1, anastomosis: 0, conductance: 1, reinforce: 1 },
    alive: new Uint8Array([1, 1, 1, 0]), energy: new Float32Array([-2, -2, -2, 0]),
    pressure: new Float32Array(4), nextEnergy: new Float32Array(4),
    edgeAge: new Uint16Array([80, 21, 39, 40, 40]), edgeActive: new Uint8Array([0, 0, 1, 0, 1]),
    conductance: new Float32Array([.088, .04, .05, .08, .05]),
    edgePeak: new Float32Array([.088, .1, .05, .08, .05]),
    flux: new Float32Array([-.25, .5, 1, 1, 1]),
  };
  runTransport(state);

  // Only the first regrowing edge crosses the threshold. It keeps its stored flux.
  assert.deepEqual([...state.edgeActive], [1, 0, 1, 0, 0]);
  assert.deepEqual([...state.edgeAge], [1, 21, 40, 40, 41]);
  assert.deepEqual([...state.flux], [-.25, .5, 0, 0, 0]);
  assert.deepEqual(state.conductance, new Float32Array([.111, .044, .0465, 0, .046662]));
  assert.deepEqual(state.edgePeak, new Float32Array([.111, .1, .05, .08, .05]));
  assert.deepEqual([...state.energy.slice(0, 3)], [-1, -1, -1]);
  assert.ok(state.energy[3] < 0, 'the pruned edge still transported energy');
});

test('energy uses full precision flux while reinforcement uses stored Float32 flux', () => {
  const state = {
    topo: { edgeCount: 1, nodeCount: 2, edgeA: [0], edgeB: [1] },
    fields: { routeCost: new Float32Array([1.1, .82]) },
    traits: { regrow: 1, anastomosis: 0, conductance: 1.35, reinforce: 1.3, redundantLoops: 1 },
    luminous: { enabled: true, transportScale: .22 },
    environmentCoefficients: { transportStressScale: 1.25 },
    alive: new Uint8Array([1, 1]), energy: new Float32Array([-.6, 7.63]),
    pressure: new Float32Array(2), nextEnergy: new Float32Array(2),
    edgeAge: new Uint16Array([65535]), edgeActive: new Uint8Array([1]),
    conductance: new Float32Array([.13]), edgePeak: new Float32Array([.2]), flux: new Float32Array(1),
  };
  runTransport(state);

  // Switching flux precision changes each of these results by one Float32 step.
  assert.equal(state.energy[0], -0.43480077385902405);
  assert.equal(state.conductance[0], 0.15250179171562195);
  assert.equal(state.edgeAge[0], 65535);
  assert.equal(state.edgePeak[0], Math.fround(.2));
});
