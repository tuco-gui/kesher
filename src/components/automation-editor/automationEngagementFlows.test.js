// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLegacyGraph, validateGraph } from './automationGraph.js';

function graphFor(templateId, automationType = 'keyword_trigger') {
  return createLegacyGraph({ automation_type: automationType, config: { template_id: templateId } });
}

test('prefills Live game with live-comment trigger, keyword condition and private reward', () => {
  const graph = graphFor('live-game');
  const trigger = graph.nodes.find((node) => node.type === 'trigger');
  const privateMessage = graph.nodes.find((node) => node.type === 'message' && node.data.delivery === 'private_reply');
  assert.equal(trigger.data.trigger, 'live_comment');
  assert.equal(graph.nodes.some((node) => node.type === 'condition'), true);
  assert.equal(Boolean(privateMessage), true);
  assert.equal(validateGraph(graph).valid, true);
});

test('prefills affiliate products with comment trigger and product-link branches', () => {
  const graph = graphFor('affiliate-products');
  const trigger = graph.nodes.find((node) => node.type === 'trigger');
  assert.equal(trigger.data.trigger, 'comment_any');
  assert.equal(graph.nodes.some((node) => node.type === 'condition'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'message' && node.data.delivery === 'private_reply'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'tag' && node.data.value === 'interesse_afiliado'), true);
  assert.equal(validateGraph(graph).valid, true);
});

test('prefills AI conversation with AI answer, CRM update and human fallback', () => {
  const graph = graphFor('ai-conversation', 'dm_welcome');
  assert.equal(graph.nodes.some((node) => node.type === 'ai_response'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'crm_update'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'transfer_human'), true);
  assert.equal(validateGraph(graph).valid, true);
});
