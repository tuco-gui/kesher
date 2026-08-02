// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLegacyGraph, validateGraph } from './automationGraph.js';

test('prefills email capture with consent, input and CRM persistence', () => {
  const graph = createLegacyGraph({ automation_type: 'dm_welcome', config: { template_id: 'email-capture' } });
  assert.equal(graph.nodes.some((node) => node.type === 'user_input' && node.data.input_type === 'email'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'crm_update' && node.data.value === 'email'), true);
  assert.equal(validateGraph(graph).valid, true);
});

test('prefills Story FAQ with Story trigger, AI answer and fallback', () => {
  const graph = createLegacyGraph({ automation_type: 'dm_welcome', config: { template_id: 'story-faq' } });
  assert.equal(graph.nodes.find((node) => node.type === 'trigger')?.data.trigger, 'story_reply');
  assert.equal(graph.nodes.some((node) => node.type === 'ai_response'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'transfer_human'), true);
  assert.equal(validateGraph(graph).valid, true);
});

test('prefills Instagram comment reply with public response and deduplication marker', () => {
  const graph = createLegacyGraph({ automation_type: 'auto_reply_comment', config: { template_id: 'instagram-comment' } });
  assert.equal(graph.nodes.find((node) => node.type === 'trigger')?.data.trigger, 'comment_any');
  assert.equal(graph.nodes.some((node) => node.type === 'message' && node.data.delivery === 'public_reply'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'tag' && node.data.value === 'comentario_respondido'), true);
  assert.equal(validateGraph(graph).valid, true);
});
