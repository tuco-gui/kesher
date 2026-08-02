// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDraftNode,
  sanitizeGraph,
  validateGraph,
} from './automationGraph.js';

const EXTENDED_TYPES = [
  'image',
  'video',
  'buttons',
  'delay',
  'ai_response',
  'tag',
  'crm_update',
  'webhook',
  'http_request',
  'transfer_human',
  'note',
];

test('creates and preserves the extended FlowNexus-inspired node catalog', () => {
  const nodes = EXTENDED_TYPES.map((type, index) => createDraftNode(type, index));

  assert.equal(nodes.every(Boolean), true);
  assert.deepEqual(nodes.map((node) => node.type), EXTENDED_TYPES);

  const sanitized = sanitizeGraph({ nodes, edges: [] });
  assert.deepEqual(sanitized.nodes.map((node) => node.type), EXTENDED_TYPES);
});

test('sanitizes provider-specific fields without mutating input', () => {
  const input = {
    nodes: [
      { id: 'image-1', type: 'image', position: { x: 1, y: 2 }, data: { label: 'Imagem', url: 'https://cdn.example/image.png', caption: '<b>Oferta</b>' } },
      { id: 'buttons-1', type: 'buttons', position: { x: 3, y: 4 }, data: { label: 'Escolha', text: 'Selecione', options: ['Comprar', '', 'Falar com atendente'] } },
      { id: 'delay-1', type: 'delay', position: { x: 5, y: 6 }, data: { label: 'Aguardar', seconds: 999999 } },
      { id: 'webhook-1', type: 'webhook', position: { x: 7, y: 8 }, data: { label: 'Webhook', method: 'DELETE', url: 'https://hooks.example/test' } },
    ],
    edges: [],
  };

  const sanitized = sanitizeGraph(input);

  assert.equal(input.nodes[0].data.caption, '<b>Oferta</b>');
  assert.equal(sanitized.nodes[0].data.caption, 'bOferta/b');
  assert.deepEqual(sanitized.nodes[1].data.options, ['Comprar', 'Falar com atendente']);
  assert.equal(sanitized.nodes[2].data.seconds, 86400);
  assert.equal(sanitized.nodes[3].data.method, 'POST');
});

test('validates required extended-node configuration', () => {
  const graph = {
    nodes: [
      { id: 'trigger-1', type: 'trigger', position: { x: 0, y: 0 }, data: { label: 'Mensagem', trigger: 'message' } },
      { id: 'buttons-1', type: 'buttons', position: { x: 200, y: 0 }, data: { label: 'Escolha', options: [] } },
      { id: 'stop-1', type: 'stop', position: { x: 400, y: 0 }, data: { label: 'Fim' } },
    ],
    edges: [
      { id: 'e1', source: 'trigger-1', target: 'buttons-1' },
      { id: 'e2', source: 'buttons-1', target: 'stop-1' },
    ],
  };

  const validation = validateGraph(graph);
  assert.equal(validation.valid, false);
  assert.equal(validation.errors.some((error) => error.includes('ao menos uma opção')), true);
});
