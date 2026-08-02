// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createLegacyGraph,
  sanitizeGraph,
  validateGraph,
  buildVisualDraftConfig,
  restoreVisualBuilderVersion,
  simulateGraph,
} from './automationGraph.js';

test('converts a keyword automation into a safe paused draft graph', () => {
  const graph = createLegacyGraph({
    automation_type: 'keyword_trigger',
    config: {
      keywords: ['preço', 'orçamento'],
      message_templates: ['Vou enviar os detalhes no Direct.'],
    },
  });

  assert.equal(graph.nodes.filter((node) => node.type === 'trigger').length, 1);
  assert.equal(graph.nodes.some((node) => node.type === 'condition'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'message'), true);
  assert.equal(validateGraph(graph).valid, true);
});

test('sanitizes oversized and unsupported graph data without mutating input', () => {
  const input = {
    nodes: [
      { id: 'trigger-1', type: 'trigger', position: { x: 0, y: 0 }, data: { label: '<script>alert(1)</script>' } },
      { id: 'http-1', type: 'http', position: { x: 10, y: 10 }, data: { url: 'https://example.com' } },
    ],
    edges: [{ id: 'e1', source: 'trigger-1', target: 'http-1' }],
  };

  const sanitized = sanitizeGraph(input);

  assert.equal(input.nodes.length, 2);
  assert.equal(sanitized.nodes.length, 1);
  assert.equal(sanitized.nodes[0].data.label.includes('<'), false);
  assert.equal(sanitized.edges.length, 0);
});

test('preserves legacy config and disables execution when saving visual draft', () => {
  const legacyConfig = {
    mode: 'ia',
    response_tone: 'amigavel',
    keywords: ['catálogo'],
  };
  const graph = createLegacyGraph({ automation_type: 'keyword_trigger', config: legacyConfig });
  const nextConfig = buildVisualDraftConfig(legacyConfig, graph);

  assert.deepEqual(legacyConfig, {
    mode: 'ia',
    response_tone: 'amigavel',
    keywords: ['catálogo'],
  });
  assert.equal(nextConfig.mode, 'ia');
  assert.equal(nextConfig.execution_enabled, false);
  assert.equal(nextConfig.editor_mode, 'visual_draft');
  assert.equal(nextConfig.visual_builder.schema_version, 1);
});

test('creates bounded immutable visual draft history', () => {
  const firstGraph = createLegacyGraph({
    automation_type: 'dm_welcome',
    config: { message_templates: ['Primeira resposta'] },
  });
  const firstConfig = buildVisualDraftConfig({ mode: 'manual' }, firstGraph);
  const changedGraph = {
    ...firstGraph,
    nodes: firstGraph.nodes.map((node) => node.type === 'message'
      ? { ...node, data: { ...node.data, text: 'Segunda resposta' } }
      : node),
  };
  const secondConfig = buildVisualDraftConfig(firstConfig, changedGraph);

  assert.equal(firstConfig.visual_builder.version_number, 1);
  assert.equal(secondConfig.visual_builder.version_number, 2);
  assert.equal(secondConfig.visual_builder_versions.length, 1);
  assert.equal(secondConfig.visual_builder_versions[0].nodes.find((node) => node.type === 'message').data.text, 'Primeira resposta');
  assert.equal(firstConfig.visual_builder_versions.length, 0);
});

test('restores a sanitized snapshot without mutating history', () => {
  const snapshot = {
    version_number: 3,
    nodes: [
      { id: 'trigger-1', type: 'trigger', position: { x: 0, y: 0 }, data: { label: 'Comentário', trigger: 'comment' } },
      { id: 'unsafe-1', type: 'http', position: { x: 10, y: 10 }, data: { url: 'https://example.com' } },
    ],
    edges: [{ id: 'e1', source: 'trigger-1', target: 'unsafe-1' }],
  };

  const restored = restoreVisualBuilderVersion(snapshot);

  assert.equal(restored.nodes.length, 1);
  assert.equal(restored.edges.length, 0);
  assert.equal(snapshot.nodes.length, 2);
});

test('records restored lineage when an old snapshot is saved as a new version', () => {
  const firstGraph = createLegacyGraph({
    automation_type: 'dm_welcome',
    config: { message_templates: ['Versão 1'] },
  });
  const firstConfig = buildVisualDraftConfig({}, firstGraph);
  const secondGraph = {
    ...firstGraph,
    nodes: firstGraph.nodes.map((node) => node.type === 'message'
      ? { ...node, data: { ...node.data, text: 'Versão 2' } }
      : node),
  };
  const secondConfig = buildVisualDraftConfig(firstConfig, secondGraph);
  const restoredGraph = restoreVisualBuilderVersion(secondConfig.visual_builder_versions[0]);
  const thirdConfig = buildVisualDraftConfig(secondConfig, restoredGraph, { restoredFromVersion: 1 });

  assert.equal(thirdConfig.visual_builder.version_number, 3);
  assert.equal(thirdConfig.visual_builder.restored_from_version, 1);
  assert.equal(thirdConfig.visual_builder.nodes.find((node) => node.type === 'message').data.text, 'Versão 1');
  assert.equal(thirdConfig.visual_builder_versions.at(-1).version_number, 2);
  assert.equal(secondConfig.visual_builder.restored_from_version, undefined);
});

test('creates a prefilled qualification flow from a gallery template', () => {
  const graph = createLegacyGraph({
    automation_type: 'dm_welcome',
    config: { template_id: 'lead-quiz' },
  });

  assert.equal(graph.nodes.length >= 5, true);
  assert.equal(graph.nodes.some((node) => node.type === 'condition'), true);
  assert.equal(graph.nodes.some((node) => node.data.label === 'Pergunta de qualificação'), true);
  assert.equal(validateGraph(graph).valid, true);
});

test('simulates keyword flow locally without producing external actions', () => {
  const graph = createLegacyGraph({
    automation_type: 'keyword_trigger',
    config: {
      keywords: ['catálogo'],
      message_templates: ['Vou enviar no Direct.'],
    },
  });

  const matched = simulateGraph(graph, { eventType: 'comment', text: 'Quero o catálogo' });
  const unmatched = simulateGraph(graph, { eventType: 'comment', text: 'Bom dia' });

  assert.equal(matched.matched, true);
  assert.equal(matched.steps.some((step) => step.type === 'message'), true);
  assert.equal(matched.preview.delivery, 'private_reply');
  assert.equal(unmatched.matched, false);
  assert.equal(unmatched.preview, null);
});

test('rejects graphs with orphan nodes or no stop path', () => {
  const validation = validateGraph({
    nodes: [
      { id: 'trigger-1', type: 'trigger', position: { x: 0, y: 0 }, data: { label: 'Comentário recebido' } },
      { id: 'message-1', type: 'message', position: { x: 200, y: 0 }, data: { label: 'Resposta', text: 'Olá' } },
      { id: 'orphan-1', type: 'condition', position: { x: 400, y: 0 }, data: { label: 'Órfão', keywords: ['x'] } },
    ],
    edges: [{ id: 'e1', source: 'trigger-1', target: 'message-1' }],
  });

  assert.equal(validation.valid, false);
  assert.equal(validation.errors.length > 0, true);
});
