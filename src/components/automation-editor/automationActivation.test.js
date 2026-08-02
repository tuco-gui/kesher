// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAutomationStateUpdate, filterAutomationDiagnostics } from './automationActivation.js';

test('publishes and enables a valid visual automation', () => {
  const automation = {
    status: 'pausada',
    config: {
      editor_mode: 'visual_draft',
      execution_enabled: false,
      visual_builder: { validation: { valid: true }, nodes: [{ id: 'trigger' }] },
    },
  };
  const update = buildAutomationStateUpdate(automation, true);
  assert.equal(update.status, 'ativa');
  assert.equal(update.config.editor_mode, 'published');
  assert.equal(update.config.execution_enabled, true);
  assert.equal(automation.config.editor_mode, 'visual_draft');
});

test('refuses to publish an invalid visual automation', () => {
  assert.throws(() => buildAutomationStateUpdate({
    status: 'pausada',
    config: { editor_mode: 'visual_draft', visual_builder: { validation: { valid: false } } },
  }, true), /valide o fluxo/i);
});

test('pauses execution without destroying the published graph', () => {
  const update = buildAutomationStateUpdate({
    status: 'ativa',
    config: { editor_mode: 'published', execution_enabled: true },
  }, false);
  assert.equal(update.status, 'pausada');
  assert.equal(update.config.editor_mode, 'published');
  assert.equal(update.config.execution_enabled, false);
});

test('filters comments messages and events for one automation', () => {
  const result = filterAutomationDiagnostics({
    comments: [{ id: 'c1', automation_id: 'a1' }, { id: 'c2', automation_id: 'a2' }],
    messages: [{ id: 'm1', automation_id: 'a1' }],
    events: [{ id: 'e1', automation_id: 'a1' }, { id: 'e2', automation_id: '' }],
  }, 'a1');
  assert.deepEqual(result.comments.map((item) => item.id), ['c1']);
  assert.deepEqual(result.messages.map((item) => item.id), ['m1']);
  assert.deepEqual(result.events.map((item) => item.id), ['e1']);
});
