import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';

function getSecret(name: string): string {
  try { const value = secrets.get(name); return typeof secrets.get(name) === 'string' ? String(secrets.get(name)).trim() : ''; } catch { return ''; }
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
    if (!review_id && !client_id) return Response.json({ error: 'review_id ou client_id é obrigatório' }, { status: 400 });

    let review = review_id
      ? await base44.asServiceRole.entities.Review.get(review_id)
      : null;
    if (!review && client_id) {
      const rows = await base44.asServiceRole.entities.Review.filter({ client_id, reviewer_name: 'Carlos Alberto dos Reis' });
      review = rows.find((item: any) => Number(item.rating) === 3) || rows[0];
    }
    if (!review) return Response.json({ error: 'Avaliação não encontrada' }, { status: 404 });

    const resolvedChannelId = channel_id || review.channel_id;
    const channel = await base44.asServiceRole.entities.Channel.get(resolvedChannelId);
    if (!channel || channel.channel_type !== 'google_business') return Response.json({ error: 'Canal Google não encontrado' }, { status: 404 });

    const config = channel.config || {};
    const integrations = await base44.asServiceRole.entities.Integration.filter({ client_id: review.client_id, integration_type: 'zernio' });
    const integration = config.zernio_integration_id
      ? integrations.find((item: any) => item.id === config.zernio_integration_id)
      : integrations[0];
    const apiToken = integration?.credentials?.api_token;
    const accountId = config.zernio_account_id;
    const reviewPart = idPart(review.google_review_id);
    if (!apiToken || !accountId || !reviewPart) return Response.json({ error: 'Configuração Zernio incompleta' }, { status: 400 });

    const upstream = await fetch('https://zernio.com/api/v1/accounts/' + encodeURIComponent(accountId) + '/gmb-reviews/' + encodeURIComponent(reviewPart) + '/reply', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + apiToken, Accept: 'application/json' },
    });
    const raw = await upstream.text();
    if (!upstream.ok && upstream.status !== 404) {
      return Response.json({ error: 'A Zernio recusou a remoção da resposta', upstream_status: upstream.status, detail: raw.substring(0, 500) }, { status: 502 });
    }

    const rows = await base44.asServiceRole.entities.Review.filter({ client_id: review.client_id, channel_id: resolvedChannelId });
    const targetId = reviewPart;
    const affected = (rows || []).filter((item: any) => idPart(item.google_review_id) === targetId);
    for (const item of affected) {
      await base44.asServiceRole.entities.Review.update(item.id, {
        do_not_reply: true,
        exclusion_reason: 'Exclusão manual solicitada pelo administrador',
        generated_response: '',
        response_status: 'pending',
        auto_responded: false,
        needs_manual_review: true,
      });
    }

    return Response.json({
      success: true,
      excluded_review_id: targetId,
      zernio_status: upstream.status,
      local_records_updated: affected.length,
      message: 'Resposta removida da avaliação e avaliação bloqueada na automação.',
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}
