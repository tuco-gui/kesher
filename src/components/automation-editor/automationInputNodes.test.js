// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDraftNode,
  createLegacyGraph,
  sanitizeGraph,
  validateGraph,
} from './automationGraph.js';

test('creates a user-input block for lead data capture', () => {
  const node = createDraftNode('user_input', 0);
  assert.equal(node.type, 'user_input');
  assert.equal(node.data.input_type, 'text');
  assert.equal(node.data.required, true);
});

test('sanitizes input type, destination field and consent text', () => {
  const node = createDraftNode('user_input', 0);
  const graph = sanitizeGraph({
    nodes: [{
      ...node,
      data: {
        ...node.data,
        input_type: 'invalid',
        field: '<phone>',
        consent_text: '<Aceito receber contato>',
        required: false,
      },
    }],
    edges: [],
  });

  assert.equal(graph.nodes[0].data.input_type, 'text');
  assert.equal(graph.nodes[0].data.field, 'phone');
  assert.equal(graph.nodes[0].data.consent_text, 'Aceito receber contato');
  assert.equal(graph.nodes[0].data.required, false);
});

test('prefills phone capture with consent, user input and CRM update', () => {
  const graph = createLegacyGraph({
    automation_type: 'dm_welcome',
    config: { template_id: 'phone-capture' },
  });

  assert.equal(graph.nodes.some((node) => node.type === 'user_input' && node.data.input_type === 'phone'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'crm_update'), true);
  assert.equal(validateGraph(graph).valid, true);
});
