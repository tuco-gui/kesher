const ALLOWED_NODE_TYPES = new Set([
  'trigger', 'condition', 'message', 'image', 'video', 'buttons', 'delay',
  'ai_response', 'tag', 'crm_update', 'webhook', 'http_request',
  'transfer_human', 'note', 'user_input', 'stop',
]);
const MAX_NODES = 30;
const MAX_EDGES = 40;
const MAX_TEXT_LENGTH = 1200;

function cleanText(value, maxLength = MAX_TEXT_LENGTH) {
  return String(value || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLength);
}

function nodeId(type, index) {
  return `${type}-${index + 1}`;
}

function edgeId(source, target, index) {
  return `edge-${index + 1}-${source}-${target}`;
}

function normalizePosition(position, index) {
  return {
    x: Number.isFinite(position?.x) ? position.x : 80 + (index % 3) * 280,
    y: Number.isFinite(position?.y) ? position.y : 80 + Math.floor(index / 3) * 180,
  };
}

function sanitizeNode(node, index) {
  if (!node?.id || !ALLOWED_NODE_TYPES.has(node.type)) return null;

  const data = node.data || {};
  const sanitizedData = {
    label: cleanText(data.label, 120) || 'Etapa sem título',
  };

  if (node.type === 'trigger') {
    const allowedTriggers = [
      'comment',
      'message',
      'comment_any',
      'comment_specific',
      'live_comment',
      'dm_keyword',
      'story_reply',
      'default_reply',
      'new_follower',
    ];
    sanitizedData.trigger = allowedTriggers.includes(data.trigger) ? data.trigger : 'comment_any';
    sanitizedData.content_id = cleanText(data.content_id, 200);
    sanitizedData.keywords = Array.isArray(data.keywords)
      ? data.keywords.map((keyword) => cleanText(keyword, 80)).filter(Boolean).slice(0, 20)
      : [];
  }

  if (node.type === 'condition') {
    sanitizedData.match = ['exact', 'contains', 'startsWith'].includes(data.match)
      ? data.match
      : 'contains';
    sanitizedData.keywords = Array.isArray(data.keywords)
      ? data.keywords.map((keyword) => cleanText(keyword, 80)).filter(Boolean).slice(0, 20)
      : [];
  }

  if (['message', 'ai_response'].includes(node.type)) {
    sanitizedData.mode = node.type === 'ai_response' || data.mode === 'ai' ? 'ai' : 'template';
    sanitizedData.text = cleanText(data.text);
    sanitizedData.tone = cleanText(data.tone, 40) || 'amigavel';
    sanitizedData.delivery = ['public_reply', 'private_reply', 'message'].includes(data.delivery)
      ? data.delivery
      : 'message';
  }

  if (['image', 'video'].includes(node.type)) {
    sanitizedData.url = cleanText(data.url, 1000);
    sanitizedData.caption = cleanText(data.caption, 500);
  }

  if (node.type === 'buttons') {
    sanitizedData.text = cleanText(data.text, 500);
    sanitizedData.options = Array.isArray(data.options)
      ? data.options.map((option) => cleanText(option, 80)).filter(Boolean).slice(0, 10)
      : [];
  }

  if (node.type === 'delay') {
    sanitizedData.seconds = Math.min(86400, Math.max(1, Number(data.seconds) || 5));
  }

  if (node.type === 'user_input') {
    sanitizedData.input_type = ['text', 'email', 'phone', 'number'].includes(data.input_type)
      ? data.input_type
      : 'text';
    sanitizedData.field = cleanText(data.field, 120);
    sanitizedData.consent_text = cleanText(data.consent_text, 500);
    sanitizedData.required = data.required !== false;
  }

  if (['tag', 'crm_update', 'transfer_human', 'note'].includes(node.type)) {
    sanitizedData.value = cleanText(data.value, 500);
  }

  if (['webhook', 'http_request'].includes(node.type)) {
    sanitizedData.url = cleanText(data.url, 1000);
    sanitizedData.method = ['GET', 'POST', 'PUT', 'PATCH'].includes(data.method) ? data.method : 'POST';
  }

  return {
    id: cleanText(node.id, 80),
    type: node.type,
    position: normalizePosition(node.position, index),
    data: sanitizedData,
  };
}

export function sanitizeGraph(graph = {}) {
  const nodes = (Array.isArray(graph.nodes) ? graph.nodes : [])
    .slice(0, MAX_NODES)
    .map(sanitizeNode)
    .filter(Boolean);

  const nodeIds = new Set(nodes.map((node) => node.id));
  const seenEdges = new Set();

  const edges = (Array.isArray(graph.edges) ? graph.edges : [])
    .slice(0, MAX_EDGES)
    .map((edge, index) => {
      const source = cleanText(edge?.source, 80);
      const target = cleanText(edge?.target, 80);
      if (!source || !target || source === target || !nodeIds.has(source) || !nodeIds.has(target)) return null;

      const key = `${source}:${target}:${cleanText(edge?.sourceHandle, 40)}`;
      if (seenEdges.has(key)) return null;
      seenEdges.add(key);

      return {
        id: cleanText(edge?.id, 120) || edgeId(source, target, index),
        source,
        target,
        sourceHandle: cleanText(edge?.sourceHandle, 40) || undefined,
        label: cleanText(edge?.label, 80) || undefined,
      };
    })
    .filter(Boolean);

  return {
    nodes,
    edges,
    viewport: {
      x: Number.isFinite(graph.viewport?.x) ? graph.viewport.x : 0,
      y: Number.isFinite(graph.viewport?.y) ? graph.viewport.y : 0,
      zoom: Number.isFinite(graph.viewport?.zoom) ? Math.min(2, Math.max(0.25, graph.viewport.zoom)) : 1,
    },
  };
}

function reachableNodeIds(nodes, edges, triggerId) {
  const reachable = new Set([triggerId]);
  let changed = true;

  while (changed) {
    changed = false;
    for (const edge of edges) {
      if (reachable.has(edge.source) && !reachable.has(edge.target)) {
        reachable.add(edge.target);
        changed = true;
      }
    }
  }

  return reachable;
}

export function validateGraph(graph = {}) {
  const sanitized = sanitizeGraph(graph);
  const errors = [];
  const triggers = sanitized.nodes.filter((node) => node.type === 'trigger');

  if (triggers.length !== 1) errors.push('O fluxo precisa ter exatamente um gatilho.');
  if (!sanitized.nodes.some((node) => node.type === 'stop')) errors.push('Adicione uma etapa de encerramento.');

  const incomingTargets = new Set(sanitized.edges.map((edge) => edge.target));
  if (triggers[0] && incomingTargets.has(triggers[0].id)) errors.push('O gatilho não pode receber conexões.');

  for (const node of sanitized.nodes) {
    if (node.type === 'condition' && !node.data.keywords?.length) {
      errors.push(`A condição “${node.data.label}” precisa de palavra-chave.`);
    }
    if (['message', 'ai_response'].includes(node.type) && node.data.mode !== 'ai' && !node.data.text) {
      errors.push(`A mensagem “${node.data.label}” precisa de texto ou modo IA.`);
    }
    if (['image', 'video', 'webhook', 'http_request'].includes(node.type) && !node.data.url) {
      errors.push(`A etapa “${node.data.label}” precisa de uma URL.`);
    }
    if (node.type === 'buttons' && !node.data.options?.length) {
      errors.push(`A etapa “${node.data.label}” precisa de ao menos uma opção.`);
    }
  }

  if (triggers[0]) {
    const reachable = reachableNodeIds(sanitized.nodes, sanitized.edges, triggers[0].id);
    const unreachable = sanitized.nodes.filter((node) => !reachable.has(node.id));
    if (unreachable.length) errors.push('Existem etapas desconectadas do gatilho.');
    if (!sanitized.nodes.some((node) => node.type === 'stop' && reachable.has(node.id))) {
      errors.push('O gatilho precisa possuir um caminho até o encerramento.');
    }
  }

  return { valid: errors.length === 0, errors, graph: sanitized };
}

export function createLegacyGraph(automation = {}) {
  const config = automation.config || {};
  if (config.visual_builder?.nodes?.length) return sanitizeGraph(config.visual_builder);

  if (config.template_id === 'lead-quiz') {
    const nodes = [
      { id: 'trigger-template', type: 'trigger', position: { x: 60, y: 180 }, data: { label: 'Mensagem recebida', trigger: 'message' } },
      { id: 'message-intro', type: 'message', position: { x: 350, y: 180 }, data: { label: 'Apresentação da enquete', mode: 'template', text: 'Olá! Posso fazer uma pergunta rápida para entender o que você precisa?', tone: 'amigavel', delivery: 'message' } },
      { id: 'condition-quiz', type: 'condition', position: { x: 650, y: 180 }, data: { label: 'Pergunta de qualificação', match: 'contains', keywords: ['opção 1', 'opção 2'] } },
      { id: 'message-result', type: 'message', position: { x: 950, y: 180 }, data: { label: 'Resposta conforme interesse', mode: 'template', text: 'Perfeito. Vou encaminhar a informação adequada para você.', tone: 'amigavel', delivery: 'message' } },
      { id: 'stop-template', type: 'stop', position: { x: 1250, y: 180 }, data: { label: 'Encerrar qualificação' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.8 } });
  }

  if (config.template_id === 'instagram-dm') {
    const nodes = [
      { id: 'trigger-instagram-dm', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Mensagem recebida no Instagram Direct', trigger: 'message' } },
      { id: 'message-instagram-dm', type: 'message', position: { x: 340, y: 180 }, data: { label: 'Enviar resposta inicial', mode: 'template', text: 'Recebemos sua mensagem. Vou ajudar voce por aqui.', tone: 'amigavel', delivery: 'message' } },
      { id: 'handoff-instagram-dm', type: 'transfer_human', position: { x: 640, y: 180 }, data: { label: 'Transferir quando necessario', value: 'atendimento_instagram' } },
      { id: 'stop-instagram-dm', type: 'stop', position: { x: 940, y: 180 }, data: { label: 'Encerrar atendimento no Direct' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.8 } });
  }

  if (config.template_id === 'facebook-comment') {
    const nodes = [
      { id: 'trigger-facebook-comment', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Comentario em publicacao do Facebook', trigger: 'comment_any', keywords: [] } },
      { id: 'message-facebook-comment', type: 'message', position: { x: 340, y: 180 }, data: { label: 'Responder comentario uma vez', mode: 'template', text: 'Obrigado pelo seu comentario!', tone: 'amigavel', delivery: 'public_reply' } },
      { id: 'tag-facebook-comment', type: 'tag', position: { x: 640, y: 180 }, data: { label: 'Marcar comentario respondido', value: 'facebook_comentario_respondido' } },
      { id: 'stop-facebook-comment', type: 'stop', position: { x: 940, y: 180 }, data: { label: 'Encerrar resposta no Facebook' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.8 } });
  }

  if (config.template_id === 'facebook-keyword') {
    const keywords = Array.isArray(config.keywords) && config.keywords.length ? config.keywords : ['quero', 'informacoes'];
    const nodes = [
      { id: 'trigger-facebook-keyword', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Comentario com palavra-chave no Facebook', trigger: 'comment_any', keywords } },
      { id: 'condition-facebook-keyword', type: 'condition', position: { x: 340, y: 180 }, data: { label: 'Validar palavra-chave', match: 'contains', keywords } },
      { id: 'message-facebook-public', type: 'message', position: { x: 640, y: 100 }, data: { label: 'Confirmar envio privado', mode: 'template', text: 'Enviei as informacoes em mensagem privada.', tone: 'amigavel', delivery: 'public_reply' } },
      { id: 'message-facebook-private', type: 'message', position: { x: 940, y: 180 }, data: { label: 'Responder em mensagem privada', mode: 'template', text: 'Aqui estao as informacoes que voce solicitou.', tone: 'amigavel', delivery: 'private_reply' } },
      { id: 'stop-facebook-keyword', type: 'stop', position: { x: 1240, y: 180 }, data: { label: 'Encerrar fluxo por palavra-chave' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.75 } });
  }

  if (config.template_id === 'messenger-dm') {
    const nodes = [
      { id: 'trigger-messenger-dm', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Mensagem recebida no Messenger', trigger: 'message' } },
      { id: 'ai-messenger-dm', type: 'ai_response', position: { x: 340, y: 180 }, data: { label: 'Responder no Messenger com IA', mode: 'ai', text: '', tone: 'amigavel', delivery: 'message' } },
      { id: 'handoff-messenger-dm', type: 'transfer_human', position: { x: 640, y: 180 }, data: { label: 'Transferir conversa para humano', value: 'atendimento_messenger' } },
      { id: 'stop-messenger-dm', type: 'stop', position: { x: 940, y: 180 }, data: { label: 'Encerrar atendimento no Messenger' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.8 } });
  }

  if (config.template_id === 'email-capture') {
    const nodes = [
      { id: 'trigger-email-template', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Mensagem recebida no Direct', trigger: 'message' } },
      { id: 'message-email-consent', type: 'message', position: { x: 340, y: 180 }, data: { label: 'Solicitar e-mail com consentimento', mode: 'template', text: 'Envie seu e-mail para receber as informacoes. Ao enviar, voce autoriza o uso neste atendimento.', tone: 'amigavel', delivery: 'message' } },
      { id: 'input-email-template', type: 'user_input', position: { x: 640, y: 180 }, data: { label: 'Capturar e-mail', input_type: 'email', field: 'email', consent_text: 'Autorizo o uso do e-mail neste atendimento.', required: true } },
      { id: 'crm-email-template', type: 'crm_update', position: { x: 940, y: 180 }, data: { label: 'Salvar e-mail no CRM', value: 'email' } },
      { id: 'tag-email-template', type: 'tag', position: { x: 1240, y: 180 }, data: { label: 'Marcar e-mail capturado', value: 'email_capturado' } },
      { id: 'stop-email-template', type: 'stop', position: { x: 1540, y: 180 }, data: { label: 'Encerrar captura de e-mail' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.7 } });
  }

  if (config.template_id === 'story-faq') {
    const nodes = [
      { id: 'trigger-story-faq', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Resposta ou reacao ao Story', trigger: 'story_reply', content_id: '' } },
      { id: 'ai-story-faq', type: 'ai_response', position: { x: 340, y: 180 }, data: { label: 'Responder duvida do Story com IA', mode: 'ai', text: '', tone: 'amigavel', delivery: 'private_reply' } },
      { id: 'handoff-story-faq', type: 'transfer_human', position: { x: 640, y: 180 }, data: { label: 'Transferir duvida nao resolvida', value: 'atendimento_humano' } },
      { id: 'stop-story-faq', type: 'stop', position: { x: 940, y: 180 }, data: { label: 'Encerrar FAQ do Story' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.8 } });
  }

  if (config.template_id === 'instagram-comment') {
    const nodes = [
      { id: 'trigger-instagram-comment', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Comentario em publicacao ou Reel', trigger: 'comment_any', keywords: [] } },
      { id: 'message-instagram-comment', type: 'message', position: { x: 340, y: 180 }, data: { label: 'Responder comentario uma vez', mode: 'template', text: 'Obrigado pelo comentario!', tone: 'amigavel', delivery: 'public_reply' } },
      { id: 'tag-instagram-comment', type: 'tag', position: { x: 640, y: 180 }, data: { label: 'Marcar comentario respondido', value: 'comentario_respondido' } },
      { id: 'stop-instagram-comment', type: 'stop', position: { x: 940, y: 180 }, data: { label: 'Encerrar resposta' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.8 } });
  }

  if (config.template_id === 'live-game') {
    const keywords = Array.isArray(config.keywords) && config.keywords.length ? config.keywords : ['quero', 'ganhei'];
    const nodes = [
      { id: 'trigger-live-game', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Comentario durante a Live', trigger: 'live_comment', keywords } },
      { id: 'condition-live-game', type: 'condition', position: { x: 340, y: 180 }, data: { label: 'Validar palavra-chave da dinamica', match: 'contains', keywords } },
      { id: 'message-live-public', type: 'message', position: { x: 640, y: 100 }, data: { label: 'Confirmar participacao uma vez', mode: 'template', text: 'Participacao registrada. Confira seu Direct.', tone: 'amigavel', delivery: 'public_reply' } },
      { id: 'message-live-private', type: 'message', position: { x: 940, y: 180 }, data: { label: 'Entregar recompensa no Direct', mode: 'template', text: 'Obrigado por participar da Live. Aqui estao as informacoes da dinamica.', tone: 'amigavel', delivery: 'private_reply' } },
      { id: 'tag-live-game', type: 'tag', position: { x: 1240, y: 180 }, data: { label: 'Marcar participante da Live', value: 'participante_live' } },
      { id: 'stop-live-game', type: 'stop', position: { x: 1540, y: 180 }, data: { label: 'Encerrar participacao' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.7 } });
  }

  if (config.template_id === 'affiliate-products') {
    const keywords = Array.isArray(config.keywords) && config.keywords.length ? config.keywords : ['link', 'produto', 'quero'];
    const nodes = [
      { id: 'trigger-affiliate', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Comentario em publicacao de produto', trigger: 'comment_any', keywords } },
      { id: 'condition-affiliate', type: 'condition', position: { x: 340, y: 180 }, data: { label: 'Identificar produto solicitado', match: 'contains', keywords } },
      { id: 'message-affiliate-public', type: 'message', position: { x: 640, y: 100 }, data: { label: 'Avisar envio no Direct', mode: 'template', text: 'Enviei o link solicitado no seu Direct.', tone: 'amigavel', delivery: 'public_reply' } },
      { id: 'message-affiliate-private', type: 'message', position: { x: 940, y: 180 }, data: { label: 'Enviar link do produto', mode: 'template', text: 'Aqui esta o link do produto solicitado. Verifique os detalhes antes da compra.', tone: 'amigavel', delivery: 'private_reply' } },
      { id: 'tag-affiliate', type: 'tag', position: { x: 1240, y: 180 }, data: { label: 'Registrar interesse no produto', value: 'interesse_afiliado' } },
      { id: 'stop-affiliate', type: 'stop', position: { x: 1540, y: 180 }, data: { label: 'Encerrar entrega do link' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.7 } });
  }

  if (config.template_id === 'ai-conversation') {
    const nodes = [
      { id: 'trigger-ai-conversation', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Mensagem recebida no Direct', trigger: 'message' } },
      { id: 'ai-conversation-answer', type: 'ai_response', position: { x: 340, y: 180 }, data: { label: 'Compreender intencao e responder', mode: 'ai', text: '', tone: 'amigavel', delivery: 'message' } },
      { id: 'crm-ai-conversation', type: 'crm_update', position: { x: 640, y: 180 }, data: { label: 'Registrar intencao no CRM', value: 'intencao_detectada' } },
      { id: 'handoff-ai-conversation', type: 'transfer_human', position: { x: 940, y: 180 }, data: { label: 'Encaminhar quando necessario', value: 'atendimento_humano' } },
      { id: 'stop-ai-conversation', type: 'stop', position: { x: 1240, y: 180 }, data: { label: 'Encerrar conversa orientada' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.75 } });
  }

  if (config.template_id === 'faq-ai') {
    const nodes = [
      { id: 'trigger-faq-template', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Mensagem recebida no Direct', trigger: 'message' } },
      { id: 'ai-faq-template', type: 'ai_response', position: { x: 340, y: 180 }, data: { label: 'Responder pergunta frequente com IA', mode: 'ai', text: '', tone: 'amigavel', delivery: 'message' } },
      { id: 'handoff-faq-template', type: 'transfer_human', position: { x: 640, y: 180 }, data: { label: 'Transferir quando a IA nao resolver', value: 'atendimento_humano' } },
      { id: 'stop-faq-template', type: 'stop', position: { x: 940, y: 180 }, data: { label: 'Encerrar atendimento' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.8 } });
  }

  if (config.template_id === 'story-reply') {
    const nodes = [
      { id: 'trigger-story-template', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Resposta ou reacao ao Story', trigger: 'story_reply', content_id: '' } },
      { id: 'message-story-template', type: 'message', position: { x: 340, y: 180 }, data: { label: 'Responder no Direct', mode: 'template', text: 'Obrigado por interagir com nosso Story. Como podemos ajudar?', tone: 'amigavel', delivery: 'private_reply' } },
      { id: 'stop-story-template', type: 'stop', position: { x: 640, y: 180 }, data: { label: 'Encerrar resposta ao Story' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.85 } });
  }

  if (config.template_id === 'vip-dm') {
    const keywords = Array.isArray(config.keywords) && config.keywords.length ? config.keywords : ['vip'];
    const nodes = [
      { id: 'trigger-vip-template', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Palavra-chave recebida no Direct', trigger: 'dm_keyword', keywords } },
      { id: 'condition-vip-template', type: 'condition', position: { x: 340, y: 180 }, data: { label: 'Confirmar palavra-chave VIP', match: 'contains', keywords } },
      { id: 'tag-vip-template', type: 'tag', position: { x: 640, y: 180 }, data: { label: 'Adicionar a lista VIP', value: 'lista_vip' } },
      { id: 'message-vip-template', type: 'message', position: { x: 940, y: 180 }, data: { label: 'Confirmar entrada na lista VIP', mode: 'template', text: 'Pronto! Voce entrou na lista VIP e recebera as proximas informacoes por aqui.', tone: 'amigavel', delivery: 'message' } },
      { id: 'stop-vip-template', type: 'stop', position: { x: 1240, y: 180 }, data: { label: 'Encerrar cadastro VIP' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.75 } });
  }

  if (config.template_id === 'phone-capture') {
    const nodes = [
      { id: 'trigger-phone-template', type: 'trigger', position: { x: 40, y: 180 }, data: { label: 'Mensagem recebida no Direct', trigger: 'message' } },
      { id: 'message-consent-template', type: 'message', position: { x: 340, y: 180 }, data: { label: 'Solicitar telefone com consentimento', mode: 'template', text: 'Para continuar, envie seu telefone. Ao enviar, voce autoriza nosso contato sobre este atendimento.', tone: 'amigavel', delivery: 'message' } },
      { id: 'input-phone-template', type: 'user_input', position: { x: 640, y: 180 }, data: { label: 'Capturar telefone', input_type: 'phone', field: 'phone', consent_text: 'Autorizo o contato relacionado a este atendimento.', required: true } },
      { id: 'crm-phone-template', type: 'crm_update', position: { x: 940, y: 180 }, data: { label: 'Salvar telefone no CRM', value: 'phone' } },
      { id: 'tag-phone-template', type: 'tag', position: { x: 1240, y: 180 }, data: { label: 'Marcar lead com telefone', value: 'telefone_capturado' } },
      { id: 'stop-phone-template', type: 'stop', position: { x: 1540, y: 180 }, data: { label: 'Encerrar captura' } },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({ id: edgeId(node.id, nodes[index + 1].id, index), source: node.id, target: nodes[index + 1].id }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.72 } });
  }

  if (['comment-dm', 'follower-gate'].includes(config.template_id)) {
    const keywords = Array.isArray(config.keywords) && config.keywords.length
      ? config.keywords
      : ['quero'];
    const followerGate = config.template_id === 'follower-gate';
    const nodes = [
      {
        id: 'trigger-comment-template',
        type: 'trigger',
        position: { x: 40, y: 180 },
        data: {
          label: 'Comentário em publicação ou Reel',
          trigger: 'comment_any',
          content_id: '',
          keywords,
        },
      },
      {
        id: 'condition-comment-template',
        type: 'condition',
        position: { x: 340, y: 180 },
        data: {
          label: followerGate ? 'Verificar palavra-chave e seguidor' : 'Verificar palavra-chave',
          match: 'contains',
          keywords,
        },
      },
      {
        id: 'message-public-template',
        type: 'message',
        position: { x: 640, y: 100 },
        data: {
          label: 'Responder comentário uma vez',
          mode: 'template',
          text: 'Te enviei as informações no Direct.',
          tone: 'amigavel',
          delivery: 'public_reply',
        },
      },
      {
        id: 'message-private-template',
        type: 'message',
        position: { x: 940, y: 180 },
        data: {
          label: followerGate ? 'Entregar o brinde no Direct' : 'Enviar informações no Direct',
          mode: 'template',
          text: followerGate
            ? 'Obrigado por acompanhar o perfil. Aqui está o conteúdo prometido.'
            : 'Olá! Aqui estão as informações que você pediu.',
          tone: 'amigavel',
          delivery: 'private_reply',
        },
      },
      ...(followerGate ? [{
        id: 'tag-follower-template',
        type: 'tag',
        position: { x: 1240, y: 100 },
        data: { label: 'Registrar conversão', value: 'seguidor_brinde_entregue' },
      }] : []),
      {
        id: 'stop-comment-template',
        type: 'stop',
        position: { x: followerGate ? 1540 : 1240, y: 180 },
        data: { label: 'Encerrar automação' },
      },
    ];
    const edges = nodes.slice(0, -1).map((node, index) => ({
      id: edgeId(node.id, nodes[index + 1].id, index),
      source: node.id,
      target: nodes[index + 1].id,
    }));
    return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 0.72 } });
  }

  const isMessageTrigger = automation.automation_type === 'dm_welcome'
    || (automation.automation_type === 'keyword_trigger' && config.trigger_event === 'message');
  const hasKeywords = automation.automation_type === 'keyword_trigger';
  const trigger = {
    id: nodeId('trigger', 0),
    type: 'trigger',
    position: { x: 80, y: 180 },
    data: {
      label: isMessageTrigger ? 'Mensagem recebida' : 'Comentário recebido',
      trigger: isMessageTrigger ? 'message' : 'comment',
    },
  };

  const nodes = /** @type {any[]} */ ([trigger]);
  const edges = /** @type {any[]} */ ([]);
  let previousId = trigger.id;

  if (hasKeywords) {
    const condition = {
      id: nodeId('condition', 0),
      type: 'condition',
      position: { x: 380, y: 180 },
      data: {
        label: 'Verificar palavra-chave',
        match: config.keyword_match || 'contains',
        keywords: config.keywords || [],
      },
    };
    nodes.push(condition);
    edges.push({ id: edgeId(previousId, condition.id, edges.length), source: previousId, target: condition.id });
    previousId = condition.id;
  }

  const message = {
    id: nodeId('message', 0),
    type: 'message',
    position: { x: hasKeywords ? 680 : 380, y: 180 },
    data: {
      label: config.mode === 'ia' ? 'Gerar resposta com IA' : 'Enviar resposta',
      mode: config.mode === 'ia' ? 'ai' : 'template',
      text: (config.message_templates || [])[0] || '',
      tone: config.response_tone || 'amigavel',
      delivery: automation.automation_type === 'keyword_trigger' && !isMessageTrigger
        ? 'private_reply'
        : automation.automation_type === 'auto_reply_comment'
          ? 'public_reply'
          : 'message',
    },
  };
  nodes.push(message);
  edges.push({ id: edgeId(previousId, message.id, edges.length), source: previousId, target: message.id });

  const stop = {
    id: nodeId('stop', 0),
    type: 'stop',
    position: { x: message.position.x + 300, y: 180 },
    data: { label: 'Encerrar fluxo' },
  };
  nodes.push(stop);
  edges.push({ id: edgeId(message.id, stop.id, edges.length), source: message.id, target: stop.id });

  return sanitizeGraph({ nodes, edges, viewport: { x: 0, y: 0, zoom: 1 } });
}

export function restoreVisualBuilderVersion(snapshot = {}) {
  return sanitizeGraph({
    nodes: snapshot.nodes,
    edges: snapshot.edges,
    viewport: snapshot.viewport,
  });
}

export function buildVisualDraftConfig(currentConfig = {}, graph = {}, metadata = {}) {
  const validation = validateGraph(graph);
  const currentBuilder = currentConfig.visual_builder;
  const existingVersions = Array.isArray(currentConfig.visual_builder_versions)
    ? currentConfig.visual_builder_versions
    : [];
  const currentVersionNumber = Number(currentBuilder?.version_number || 0);
  const sanitizedCurrentBuilder = currentBuilder?.nodes?.length
    ? sanitizeGraph(currentBuilder)
    : null;
  const previousSnapshot = sanitizedCurrentBuilder
    ? {
        schema_version: 1,
        version_number: currentVersionNumber || 1,
        nodes: sanitizedCurrentBuilder.nodes,
        edges: sanitizedCurrentBuilder.edges,
        viewport: sanitizedCurrentBuilder.viewport,
        validation: {
          valid: Boolean(currentBuilder.validation?.valid),
          errors: Array.isArray(currentBuilder.validation?.errors)
            ? [...currentBuilder.validation.errors].slice(0, 20)
            : [],
        },
        saved_at: currentBuilder.updated_at || new Date().toISOString(),
      }
    : null;

  const visualBuilderVersions = previousSnapshot
    ? [...existingVersions, previousSnapshot].slice(-5)
    : [...existingVersions].slice(-5);

  return {
    ...currentConfig,
    execution_enabled: false,
    editor_mode: 'visual_draft',
    visual_builder_versions: visualBuilderVersions,
    visual_builder: {
      schema_version: 1,
      version_number: currentVersionNumber + 1,
      ...(Number.isFinite(Number(metadata.restoredFromVersion))
        ? { restored_from_version: Number(metadata.restoredFromVersion) }
        : {}),
      ...validation.graph,
      updated_at: new Date().toISOString(),
      validation: {
        valid: validation.valid,
        errors: [...validation.errors],
      },
    },
  };
}


function conditionMatches(node, text) {
  const normalized = String(text || '').trim().toLowerCase();
  const keywords = Array.isArray(node.data?.keywords) ? node.data.keywords : [];
  const match = node.data?.match || 'contains';

  return keywords.some((keyword) => {
    const candidate = String(keyword || '').trim().toLowerCase();
    if (!candidate) return false;
    if (match === 'exact') return normalized === candidate;
    if (match === 'startsWith') return normalized.startsWith(candidate);
    return normalized.includes(candidate);
  });
}

export function simulateGraph(graph = {}, input = {}) {
  const validation = validateGraph(graph);
  if (!validation.valid) {
    return {
      matched: false,
      steps: [],
      preview: null,
      errors: [...validation.errors],
    };
  }

  const { nodes, edges } = validation.graph;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const trigger = nodes.find((node) => node.type === 'trigger');

  const triggerEventMap = {
    comment: 'comment',
    comment_any: 'comment',
    comment_specific: 'comment',
    live_comment: 'comment',
    message: 'message',
    dm_keyword: 'message',
    story_reply: 'message',
    default_reply: 'message',
    new_follower: 'message',
  };
  const expectedEventType = trigger ? triggerEventMap[trigger.data.trigger] : null;

  if (!trigger || expectedEventType !== input.eventType) {
    return { matched: false, steps: [], preview: null, errors: [] };
  }

  if (trigger.data.keywords?.length) {
    const normalizedText = String(input.text || '').toLowerCase();
    const keywordMatched = trigger.data.keywords.some((keyword) => normalizedText.includes(String(keyword).toLowerCase()));
    if (!keywordMatched) return { matched: false, steps: [trigger], preview: null, errors: [] };
  }

  const steps = [trigger];
  const visited = new Set([trigger.id]);
  let current = trigger;

  while (current && current.type !== 'stop' && steps.length <= MAX_NODES) {
    if (current.type === 'condition' && !conditionMatches(current, input.text)) {
      return { matched: false, steps, preview: null, errors: [] };
    }

    const nextEdge = edges.find((edge) => edge.source === current.id);
    if (!nextEdge || visited.has(nextEdge.target)) break;

    const nextNode = byId.get(nextEdge.target);
    if (!nextNode) break;
    visited.add(nextNode.id);
    steps.push(nextNode);
    current = nextNode;
  }

  const message = steps.find((step) => ['message', 'ai_response'].includes(step.type));
  const reachedStop = steps.some((step) => step.type === 'stop');

  return {
    matched: Boolean(message && reachedStop),
    steps,
    preview: message && reachedStop
      ? {
          mode: message.data.mode,
          text: message.data.mode === 'ai' ? null : message.data.text,
          tone: message.data.tone,
          delivery: message.data.delivery,
        }
      : null,
    errors: reachedStop ? [] : ['A simulação não alcançou o encerramento.'],
  };
}

export function createDraftNode(type, index = 0) {
  const defaults = {
    trigger: { label: 'Novo gatilho', trigger: 'comment_any', content_id: '', keywords: [] },
    condition: { label: 'Nova condição', match: 'contains', keywords: [] },
    message: { label: 'Nova mensagem', mode: 'template', text: '', tone: 'amigavel', delivery: 'message' },
    image: { label: 'Enviar imagem', url: '', caption: '' },
    video: { label: 'Enviar vídeo', url: '', caption: '' },
    buttons: { label: 'Pergunta com botões', text: '', options: [] },
    delay: { label: 'Aguardar', seconds: 5 },
    ai_response: { label: 'Gerar resposta com IA', mode: 'ai', text: '', tone: 'amigavel', delivery: 'message' },
    tag: { label: 'Aplicar tag', value: '' },
    crm_update: { label: 'Atualizar CRM', value: '' },
    webhook: { label: 'Enviar webhook', url: '', method: 'POST' },
    http_request: { label: 'Requisição HTTP', url: '', method: 'POST' },
    transfer_human: { label: 'Transferir para atendente', value: '' },
    note: { label: 'Nota interna', value: '' },
    user_input: { label: 'Capturar dado', input_type: 'text', field: '', consent_text: '', required: true },
    stop: { label: 'Encerrar fluxo' },
  };

  return sanitizeNode({
    id: `${type}-${Date.now()}-${index}`,
    type,
    position: { x: 120 + (index % 3) * 280, y: 120 + Math.floor(index / 3) * 180 },
    data: defaults[type],
  }, index);
}
