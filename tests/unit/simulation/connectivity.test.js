import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeConnectivity } from '../../../src/simulation/connectivity.js';

// Exhaust every component, independent of the live-count bound.
function fullTraversal({ topo, alive, edgeActive, aliveCount }) {
  const visited = new Set();
  let largest = 0;
  for (let start = 0; start < topo.nodeCount; start++) {
    if (!alive[start] || visited.has(start)) continue;
    const queue = [start];
    visited.add(start);
    for (const node of queue) {
      for (let i = topo.nodeStart[node]; i < topo.nodeStart[node + 1]; i++) {
        const next = topo.nodeNeighbors[i];
        if (!edgeActive[topo.nodeEdges[i]] || !alive[next] || visited.has(next)) continue;
        visited.add(next);
        queue.push(next);
      }
    }
    largest = Math.max(largest, queue.length);
  }
  return [largest, aliveCount ? largest / aliveCount : 0];
}

function chains(lengths) {
  const nodeStart = [0], nodeEdges = [], nodeNeighbors = [];
  let edge = 0;
  for (const length of lengths) {
    for (let i = 0; i < length; i++) {
      const node = nodeStart.length - 1;
      if (i > 0) { nodeNeighbors.push(node - 1); nodeEdges.push(edge - 1); }
      if (i + 1 < length) { nodeNeighbors.push(node + 1); nodeEdges.push(edge++); }
      nodeStart.push(nodeEdges.length);
    }
  }
  const nodeCount = nodeStart.length - 1;
  return { topo: { nodeCount, nodeStart, nodeEdges, nodeNeighbors },
    alive: new Uint8Array(nodeCount).fill(1), aliveCount: nodeCount, edgeActive: new Uint8Array(edge).fill(1),
    bfsVisited: new Uint8Array(nodeCount), bfsQueue: new Uint32Array(nodeCount) };
}

function check(state, expectedReads) {
  const expected = fullTraversal(state);
  let reads = 0;
  if (expectedReads !== undefined) {
    state.topo.nodeEdges = new Proxy(state.topo.nodeEdges, {
      get(edges, index) { reads++; return edges[index]; },
    });
  }
  analyzeConnectivity(state);
  assert.deepEqual([state.largestComponent, state.connectedShare], expected);
  if (expectedReads !== undefined) assert.equal(reads, expectedReads);
}

test('connectivity skips only components that cannot improve the largest size', () => {
  check(chains([500, 500]), 998);
  check(chains([700, 300]), 1398);
  check(chains([300, 700]), 1996);
  check(chains([1000]), 1998);
});

test('connectivity handles inactive edges, isolated survivors and reused scratch buffers', () => {
  const state = chains([100]);
  state.edgeActive.fill(0);
  check(state);
  state.edgeActive.fill(1);
  state.edgeActive[19] = 0;
  state.edgeActive[39] = 0;
  check(state);
  state.alive.fill(0);
  state.alive[99] = 1;
  state.aliveCount = 1;
  check(state);
  state.alive[99] = 0;
  state.aliveCount = 0;
  check(state);
});
