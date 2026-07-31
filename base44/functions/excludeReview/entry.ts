import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';

function getSecret(name: string): string {
  try { const value = secrets.get(name); return typeof value === 'string' ? value.trim() : ''; } catch { return ''; }
}
function idPart(value: string): string { return String(value || '').split('/').pop() || ''; }

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    const automationKey = req.headers.get('x-kesher-automation-key') || '';
    const expected = getSecret('KESHER_N8N_AUTOMATION_KEY');
    if ((!user || user.role !== 'admin') && (!expected || automationKey !== expected)) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { review_id, client_id, channel_id, confirm = false } = body;
    if (!confirm) return Response.json({ error: 'Confirmação explícita obrigatória' }, { status: 400 });

    let review = review_id ? await base44.asServiceRole.entities.Review.get(review_id) : null;
    if (!review && client_id) {
      const rows = await base44.asServiceRole.entities.Review.filter({ client_id, reviewer_name: 'Carlos Alberto dos Reis' });
      review = rows.find((item: any) => Number(item.rating) === 3) || rows[0];
    }
    if (!review) return Response.json({ error: 'Avaliação não encontrada' }, { status: 404 });

    const resolvedChannelId = channel_id || review.channel_id;
    const rows = await base44.asServiceRole.entities.Review.filter({ client_id: review.client_id, channel_id: resolvedChannelId });
    const targetId = idPart(review.google_review_id);
    const affected = (rows || []).filter((item: any) => idPart(item.google_review_id) === targetId);

    for (const item of affected) {
      await base44.asServiceRole.entities.Review.update(item.id, {
        do_not_reply: true,
        exclusion_reason: 'Bloqueio manual solicitado pelo administrador',
        needs_manual_review: true,
      });
    }

    const automations = await base44.asServiceRole.entities.Automation.filter({
      client_id: review.client_id,
      automation_type: 'review_reply',
    });
    const automation = (automations || []).find((item: any) =>
      item.channel_id === resolvedChannelId || !item.channel_id
    );
    if (automation) {
      const config = automation.config || {};
      const excluded = Array.isArray(config.excluded_review_ids) ? config.excluded_review_ids : [];
      const nextExcluded = Array.from(new Set([...excluded, targetId]));
      await base44.asServiceRole.entities.Automation.update(automation.id, {
        config: { ...config, excluded_review_ids: nextExcluded },
      });
    }

    return Response.json({
      success: true,
      blocked_review_id: targetId,
      local_records_updated: affected.length,
      response_preserved: true,
      message: 'Avaliação bloqueada na automação. A resposta existente foi preservada.',
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}
