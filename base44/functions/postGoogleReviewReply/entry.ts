import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

function reviewIdPart(value: string): string {
  return String(value || '').split('/').pop() || '';
}

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { review_id, comment, confirm_publish } = body;
    if (!review_id || !comment?.trim()) {
      return Response.json({ error: 'review_id e comment são obrigatórios' }, { status: 400 });
    }
    if (confirm_publish !== true) {
      return Response.json({ error: 'Publicação bloqueada: confirme explicitamente a publicação de uma única avaliação.' }, { status: 400 });
    }

    const review = await base44.asServiceRole.entities.Review.get(review_id);
    if (!review) return Response.json({ error: 'Avaliação não encontrada' }, { status: 404 });
    if (!review.channel_id) return Response.json({ error: 'Avaliação sem canal vinculado' }, { status: 400 });
    if (review.response_status === 'posted') {
      return Response.json({ error: 'Esta avaliação já possui uma resposta publicada.' }, { status: 409 });
    }

    const channel = await base44.asServiceRole.entities.Channel.get(review.channel_id);
    if (!channel || channel.client_id !== review.client_id || channel.channel_type !== 'google_business') {
      return Response.json({ error: 'Canal Google não encontrado para esta avaliação' }, { status: 404 });
    }

    const config = channel.config || {};
    const integrations = await base44.asServiceRole.entities.Integration.filter({
      client_id: review.client_id,
      integration_type: 'zernio',
    });
    const integrationId = config.zernio_integration_id;
    const integration = integrationId
      ? integrations.find(item => item.id === integrationId)
      : integrations[0];
    const apiToken = integration?.credentials?.api_token;
    const accountId = config.zernio_account_id;
    const reviewPart = reviewIdPart(review.google_review_id);

    if (!apiToken || !accountId || !reviewPart) {
      return Response.json({ error: 'Configuração Zernio incompleta para publicar esta avaliação.' }, { status: 400 });
    }

    const response = await fetch(
      'https://zernio.com/api/v1/accounts/' + encodeURIComponent(accountId) +
      '/gmb-reviews/' + encodeURIComponent(reviewPart) + '/reply',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + apiToken,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ comment: comment.trim() }),
      },
    );
    const raw = await response.text();
    let data: any = null;
    try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }

    if (!response.ok) {
      await base44.asServiceRole.entities.Review.update(review.id, { response_status: 'failed' });
      return Response.json({
        error: 'A Zernio recusou a publicação.',
        upstream_status: response.status,
        detail: raw.substring(0, 500),
      }, { status: response.status });
    }

    const updated = await base44.asServiceRole.entities.Review.update(review.id, {
      generated_response: comment.trim(),
      response_status: 'posted',
      auto_responded: true,
      needs_manual_review: false,
    });

    return Response.json({
      success: true,
      review_id: review.id,
      zernio_review_id: reviewPart,
      response: data,
      review: updated,
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}
