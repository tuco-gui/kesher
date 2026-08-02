// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDraftNode,
  sanitizeGraph,
  simulateGraph,
} from './automationGraph.js';

const TRIGGERS = [
  'comment_any',
  'comment_specific',
  'live_comment',
  'dm_keyword',
  'story_reply',
  'default_reply',
  'new_follower',
];

test('preserves the ManyChat-inspired trigger catalog', () => {
  for (const trigger of TRIGGERS) {
    const node = createDraftNode('trigger', 0);
    const graph = sanitizeGraph({
      nodes: [{ ...node, data: { ...node.data, trigger } }],
      edges: [],
    });
    assert.equal(graph.nodes[0].data.trigger, trigger);
  }
});

test('stores trigger targeting and keywords safely', () => {
  const trigger = createDraftNode('trigger', 0);
  const graph = sanitizeGraph({
    nodes: [{
      ...trigger,
      data: {
        ...trigger.data,
        trigger: 'comment_specific',
        content_id: '<post-123>',
        keywords: ['quero', '', '<catálogo>'],
      },
    }],
    edges: [],
  });

  assert.equal(graph.nodes[0].data.content_id, 'post-123');
  assert.deepEqual(graph.nodes[0].data.keywords, ['quero', 'catálogo']);
});

test('maps ManyChat triggers to supported local simulation events', () => {
  const trigger = createDraftNode('trigger', 0);
  const message = { id: 'message-1', type: 'message', position: { x: 200, y: 0 }, data: { label: 'Resposta', mode: 'template', text: 'Olá', delivery: 'message' } };
  const stop = { id: 'stop-1', type: 'stop', position: { x: 400, y: 0 }, data: { label: 'Fim' } };
  const edges = [
    { id: 'e1', source: trigger.id, target: message.id },
    { id: 'e2', source: message.id, target: stop.id },
  ];

  const graph = {
    nodes: [{ ...trigger, data: { ...trigger.data, trigger: 'story_reply' } }, message, stop],
    edges,
  };

  assert.equal(simulateGraph(graph, { eventType: 'message', text: 'Olá' }).matched, true);
  assert.equal(simulateGraph(graph, { eventType: 'comment', text: 'Olá' }).matched, false);
});
