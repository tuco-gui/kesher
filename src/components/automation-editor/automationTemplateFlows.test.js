// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLegacyGraph, validateGraph } from './automationGraph.js';

function graphFor(templateId, automationType = 'dm_welcome') {
  return createLegacyGraph({ automation_type: automationType, config: { template_id: templateId } });
}

test('prefills FAQ with direct trigger, AI response and human handoff', () => {
  const graph = graphFor('faq-ai');
  assert.equal(graph.nodes.some((node) => node.type === 'ai_response'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'transfer_human'), true);
  assert.equal(validateGraph(graph).valid, true);
});

test('prefills Story reply with story trigger and private response', () => {
  const graph = graphFor('story-reply');
  const trigger = graph.nodes.find((node) => node.type === 'trigger');
  const message = graph.nodes.find((node) => node.type === 'message');
  assert.equal(trigger.data.trigger, 'story_reply');
  assert.equal(message.data.delivery, 'private_reply');
  assert.equal(validateGraph(graph).valid, true);
});

test('prefills VIP list with keyword, CRM tag and confirmation', () => {
  const graph = graphFor('vip-dm', 'keyword_trigger');
  assert.equal(graph.nodes.some((node) => node.type === 'condition'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'tag' && node.data.value === 'lista_vip'), true);
  assert.equal(validateGraph(graph).valid, true);
});
