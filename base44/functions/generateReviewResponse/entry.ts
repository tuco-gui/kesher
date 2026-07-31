import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';

function automationAuthorized(req: Request): boolean {
  try {
    const expected = String(secrets.get('KESHER_N8N_AUTOMATION_KEY') || '').trim();
    const supplied = String(req.headers.get('x-kesher-automation-key') || '').trim();
    return Boolean(expected && supplied && expected === supplied);
  } catch { return false; }
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const caller = await base44.auth.me().catch(() => null);
    if (!caller && !automationAuthorized(req)) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (caller && caller.role !== 'admin' && !automationAuthorized(req)) return Response.json({ error: 'Apenas administradores podem gerar respostas' }, { status: 403 });
    const body = await req.json();
    const { client_id, business_id, channel_id, google_review_id, rating, reviewer_name, comment } = body;
    // Compatibilidade temporária com chamadas legadas que ainda enviam business_id.
    const resolvedClientId = client_id || business_id;

    if (!resolvedClientId || rating === undefined) {
      return Response.json({ error: 'client_id (ou business_id legado) e rating são obrigatórios' }, { status: 400 });
    }

    const client = await base44.asServiceRole.entities.Client.get(resolvedClientId);
    if (!client) return Response.json({ error: 'Client not found' }, { status: 404 });

    const intRating = parseInt(rating);
    const sentiment = intRating >= 4 ? 'positive' : intRating === 3 ? 'neutral' : 'negative';
    const isPositive = sentiment !== 'negative';

    // Find the auto_reply_review automation for this client
    const automations = await base44.asServiceRole.entities.Automation.filter({ client_id: resolvedClientId });
    const autoReplyAutomation = automations.find(a => a.automation_type === 'auto_reply_review');
    if (!autoReplyAutomation) {
      return Response.json({ error: 'No auto-reply automation configured for this client' }, { status: 400 });
    }

    const cfg = autoReplyAutomation.config || {};
    const templates = isPositive ? (cfg.positive_templates || []) : (cfg.negative_templates || []);
    if (!templates.length) {
      return Response.json({ error: 'No templates configured for ' + sentiment + ' reviews' }, { status: 400 });
    }

    const lastIndex = isPositive
      ? (cfg.last_used_positive_index || 0)
      : (cfg.last_used_negative_index || 0);
    const nextIndex = (lastIndex + 1) % templates.length;
    const template = templates[nextIndex];

    const responseText = template
      .replace(/\{nome_cliente\}/g, reviewer_name || '')
      .replace(/\{nome_negocio\}/g, client.name || '')
      .replace(/\{avaliacao\}/g, String(intRating));

    // Update the automation's template index
    const updateConfig = isPositive
      ? { ...cfg, last_used_positive_index: nextIndex }
      : { ...cfg, last_used_negative_index: nextIndex };
    await base44.asServiceRole.entities.Automation.update(autoReplyAutomation.id, { config: updateConfig });

    const reviewPayload = {
      client_id: resolvedClientId,
      channel_id: channel_id || '',
      client_name: client.name,
      google_review_id: google_review_id || '',
      rating: intRating,
      reviewer_name: reviewer_name || '',
      comment: comment || '',
      generated_response: responseText,
      response_status: 'generated',
      response_tone_used: cfg.response_tone || '',
      auto_responded: false,
      needs_manual_review: false,
      user_notified: false,
    };
    const existing = google_review_id && !String(google_review_id).startsWith('manual-')
      ? await base44.asServiceRole.entities.Review.filter({ channel_id, google_review_id })
      : [];
    const review = existing.length > 0
      ? await base44.asServiceRole.entities.Review.update(existing[0].id, reviewPayload)
      : await base44.asServiceRole.entities.Review.create(reviewPayload);

    return Response.json({
      success: true,
      response: responseText,
      template_used_index: nextIndex,
      new_last_used_index: nextIndex,
      sentiment,
      review_id: review.id,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}