import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

function idPart(value: string): string { return String(value || '').split('/').pop() || ''; }

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { review_id, confirm = false } = await req.json();
    if (!confirm) return Response.json({ error: 'Confirmação explícita obrigatória' }, { status: 400 });
    if (!review_id) return Response.json({ error: 'review_id é obrigatório' }, { status: 400 });

    const review = await base44.asServiceRole.entities.Review.get(review_id);
    if (!review) return Response.json({ error: 'Avaliação não encontrada' }, { status: 404 });

    const client = await base44.asServiceRole.entities.Client.get(review.client_id);
    const allowed = user.role === 'admin'
      || client?.assigned_user_id === user.id
      || client?.owner_email === user.email;
    if (!allowed) return Response.json({ error: 'Sem permissão para este cliente' }, { status: 403 });

    const channel = await base44.asServiceRole.entities.Channel.get(review.channel_id);
    if (!channel || channel.channel_type !== 'google_business') {
      return Response.json({ error: 'Canal Google não encontrado' }, { status: 404 });
    }

    const config = channel.config || {};
    const integrations = await base44.asServiceRole.entities.Integration.filter({
      client_id: review.client_id,
      integration_type: 'zernio',
    });
    const integration = config.zernio_integration_id
      ? integrations.find((item: any) => item.id === config.zernio_integration_id)
      : integrations[0];
    const apiToken = integration?.credentials?.api_token;
    const accountId = config.zernio_account_id;
    const reviewPart = idPart(review.google_review_id);
    if (!apiToken || !accountId || !reviewPart) {
      return Response.json({ error: 'Configuração Zernio incompleta' }, { status: 400 });
    }

    const upstream = await fetch(
      'https://zernio.com/api/v1/accounts/' + encodeURIComponent(accountId) +
      '/gmb-reviews/' + encodeURIComponent(reviewPart) + '/reply',
      { method: 'DELETE', headers: { Authorization: 'Bearer ' + apiToken, Accept: 'application/json' } },
    );
    const raw = await upstream.text();
    if (!upstream.ok && upstream.status !== 404) {
      return Response.json({ error: 'A Zernio recusou a remoção da resposta', upstream_status: upstream.status, detail: raw.substring(0, 500) }, { status: 502 });
    }

    const rows = await base44.asServiceRole.entities.Review.filter({
      client_id: review.client_id,
      channel_id: review.channel_id,
    });
    const affected = (rows || []).filter((item: any) => idPart(item.google_review_id) === reviewPart);
    for (const item of affected) {
      await base44.asServiceRole.entities.Review.update(item.id, {
        generated_response: '',
        response_status: 'pending',
        auto_responded: false,
        needs_manual_review: false,
      });
    }

    return Response.json({
      success: true,
      deleted_review_id: reviewPart,
      local_records_updated: affected.length,
      blocked_flag_preserved: affected.some((item: any) => item.do_not_reply === true),
      zernio_status: upstream.status,
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}
