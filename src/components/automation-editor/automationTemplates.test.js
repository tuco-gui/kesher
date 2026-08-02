// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLegacyGraph, validateGraph } from './automationGraph.js';

test('prefills comment-to-DM template with public and private responses', () => {
  const graph = createLegacyGraph({
    automation_type: 'keyword_trigger',
    config: {
      template_id: 'comment-dm',
      keywords: ['quero', 'catálogo'],
    },
  });

  assert.equal(graph.nodes[0].data.trigger, 'comment_any');
  assert.equal(graph.nodes.filter((node) => node.type === 'message').length, 2);
  assert.equal(graph.nodes.some((node) => node.data.delivery === 'public_reply'), true);
  assert.equal(graph.nodes.some((node) => node.data.delivery === 'private_reply'), true);
  assert.equal(validateGraph(graph).valid, true);
});

test('prefills follower-gate template with validation, delivery and CRM tag', () => {
  const graph = createLegacyGraph({
    automation_type: 'keyword_trigger',
    config: {
      template_id: 'follower-gate',
      keywords: ['quero', 'brinde'],
    },
  });

  assert.equal(graph.nodes.some((node) => node.data.label.includes('seguidor')), true);
  assert.equal(graph.nodes.some((node) => node.type === 'tag'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'message' && node.data.delivery === 'private_reply'), true);
  assert.equal(validateGraph(graph).valid, true);
});
