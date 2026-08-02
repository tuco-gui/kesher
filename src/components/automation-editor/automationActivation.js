export function buildAutomationStateUpdate(automation = {}, activate = false) {
  const config = automation.config || {};
  if (activate && config.editor_mode === 'visual_draft' && config.visual_builder?.validation?.valid !== true) {
    throw new Error('Valide o fluxo visual antes de publicar e ativar.');
  }
  return {
    status: activate ? 'ativa' : 'pausada',
    config: {
      ...config,
      execution_enabled: activate,
      editor_mode: activate ? 'published' : (config.editor_mode || 'visual_draft'),
    },
  };
}

export function filterAutomationDiagnostics(inbox = {}, automationId = '') {
  const matches = (item) => String(item?.automation_id || '') === String(automationId);
  return {
    comments: (inbox.comments || []).filter(matches),
    messages: (inbox.messages || []).filter(matches),
    events: (inbox.events || []).filter(matches),
  };
}
