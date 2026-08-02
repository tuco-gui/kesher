// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLegacyGraph, validateGraph } from './automationGraph.js';

function graphFor(templateId, automationType) {
  return createLegacyGraph({ automation_type: automationType, config: { template_id: templateId } });
}

test('prefills Instagram Direct support with incoming message and human fallback', () => {
  const graph = graphFor('instagram-dm', 'dm_welcome');
  assert.equal(graph.nodes.find((node) => node.type === 'trigger')?.data.trigger, 'message');
  assert.equal(graph.nodes.some((node) => node.type === 'message' && node.data.delivery === 'message'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'transfer_human'), true);
  assert.equal(validateGraph(graph).valid, true);
});

test('prefills Facebook comment automation with public reply and deduplication tag', () => {
  const graph = graphFor('facebook-comment', 'auto_reply_comment');
  assert.equal(graph.nodes.find((node) => node.type === 'trigger')?.data.trigger, 'comment_any');
  assert.equal(graph.nodes.some((node) => node.type === 'message' && node.data.delivery === 'public_reply'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'tag' && node.data.value === 'facebook_comentario_respondido'), true);
  assert.equal(validateGraph(graph).valid, true);
});

test('prefills Facebook keyword flow with condition and private response', () => {
  const graph = graphFor('facebook-keyword', 'keyword_trigger');
  assert.equal(graph.nodes.some((node) => node.type === 'condition'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'message' && node.data.delivery === 'private_reply'), true);
  assert.equal(validateGraph(graph).valid, true);
});

test('prefills Messenger support with incoming message, AI and human fallback', () => {
  const graph = graphFor('messenger-dm', 'dm_welcome');
  assert.equal(graph.nodes.find((node) => node.type === 'trigger')?.data.trigger, 'message');
  assert.equal(graph.nodes.some((node) => node.type === 'ai_response'), true);
  assert.equal(graph.nodes.some((node) => node.type === 'transfer_human'), true);
  assert.equal(validateGraph(graph).valid, true);
});
