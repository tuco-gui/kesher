import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';

function getSecret(name: string): string {
  try { const value = secrets.get(name); return typeof value === 'string' ? value.trim() : ''; }
  catch { return ''; }
}
function normalizeUrl(value: string): string {
  if (!value) return '';
  const withProtocol = /^https?:\/\//i.test(value) ? value : 'https://' + value;
  return withProtocol.replace(/\/+$/, '');
}
function reviewIdPart(value: string): string {
  return String(value || '').split('/').pop() || '';
}
async function updateSupabase(channelId: string, externalId: string, comment: string) {
  const baseUrl = normalizeUrl(getSecret('SUPABASE_URL'));
  const serviceKey = getSecret('SUPABASE_SERVICE_ROLE_KEY');
  if (!baseUrl || !serviceKey) return { status: 'not_configured' };
  const headers = {
    apikey: serviceKey,
    Authorization: 'Bearer ' + serviceKey,
    'Accept-Profile': 'reviewflow',
    'Content-Profile': 'reviewflow',
  };
  const mapping = await fetch(
    baseUrl + '/rest/v1/channels?select=id&metadata->>base44_channel_id=eq.' + encodeURIComponent(channelId) + '&limit=1',
    { headers },
  );
  const mappingRows = await mapping.json().catch(() => []);
  const reviewflowChannelId = mappingRows?.[0]?.id;
  if (!mapping.ok || !reviewflowChannelId) return { status: 'mapping_missing' };
  // O Supabase armazena o external_review_id no formato bruto (curto) da Zernio,
  // enquanto o Base44 pode ter o ID canônico. Usa o último segmento para casar.
  const shortExternalId = String(externalId || '').split('/').pop() || externalId;
  const reviewRes = await fetch(
    baseUrl + '/rest/v1/reviews?select=id&channel_id=eq.' + encodeURIComponent(reviewflowChannelId) +
      '&external_review_id=eq.' + encodeURIComponent(shortExternalId) + '&limit=1',
    { headers },
  );
  const reviewRows = await reviewRes.json().catch(() => []);
  const reviewflowReviewId = reviewRows?.[0]?.id;
  if (!reviewRes.ok || !reviewflowReviewId) return { status: 'review_missing' };
  const now = new Date().toISOString();
  const update = await fetch(baseUrl + '/rest/v1/reviews?id=eq.' + encodeURIComponent(reviewflowReviewId), {
    method: 'PATCH',
    headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({
      response_status: 'posted',
      response_mode: 'automatic',
      response_text: comment,
      published_at: now,
      updated_at: now,
    }),
  });
  return update.ok ? { status: 'updated', id: reviewflowReviewId } : { status: 'update_failed', detail: (await update.text()).substring(0, 300) };
}

export default async function(req: Request) {
  try {
    const expected = getSecret('KESHER_N8N_AUTOMATION_KEY');
    const supplied = req.headers.get('x-kesher-automation-key') || '';
    if (!expected || !supplied || expected !== supplied) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { review_id, comment, confirm_publish } = body;
    if (!review_id || !comment?.trim()) return Response.json({ error: 'review_id e comment são obrigatórios' }, { status: 400 });
    if (confirm_publish !== true) return Response.json({ error: 'Publicação bloqueada sem confirmação explícita' }, { status: 400 });

    const review = await base44.asServiceRole.entities.Review.get(review_id);
    if (!review) return Response.json({ error: 'Avaliação não encontrada' }, { status: 404 });
    if (review.response_status === 'posted') return Response.json({ error: 'Avaliação já publicada' }, { status: 409 });
    if (!review.channel_id) return Response.json({ error: 'Avaliação sem canal vinculado' }, { status: 400 });

    const channel = await base44.asServiceRole.entities.Channel.get(review.channel_id);
    if (!channel || channel.channel_type !== 'google_business') return Response.json({ error: 'Canal Google não encontrado' }, { status: 404 });

    const config = channel.config || {};
    const integrations = await base44.asServiceRole.entities.Integration.filter({ client_id: review.client_id, integration_type: 'zernio' });
    const integration = config.zernio_integration_id
      ? integrations.find(item => item.id === config.zernio_integration_id)
      : integrations[0];
    const apiToken = integration?.credentials?.api_token;
    const accountId = config.zernio_account_id;
    const reviewPart = reviewIdPart(review.google_review_id);
    if (!apiToken || !accountId || !reviewPart) return Response.json({ error: 'Configuração Zernio incompleta' }, { status: 400 });

    const upstream = await fetch('https://zernio.com/api/v1/accounts/' + encodeURIComponent(accountId) + '/gmb-reviews/' + encodeURIComponent(reviewPart) + '/reply', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiToken, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ comment: comment.trim() }),
    });
    const raw = await upstream.text();
    if (!upstream.ok) {
      await base44.asServiceRole.entities.Review.update(review.id, { response_status: 'failed' });
      return Response.json({ error: 'A Zernio recusou a publicação', upstream_status: upstream.status, detail: raw.substring(0, 500) }, { status: upstream.status });
    }

    const updated = await base44.asServiceRole.entities.Review.update(review.id, {
      generated_response: comment.trim(),
      response_status: 'posted',
      auto_responded: true,
      needs_manual_review: false,
    });
    const supabase = await updateSupabase(channel.id, review.google_review_id, comment.trim());
    return Response.json({ success: true, review_id: review.id, zernio_review_id: reviewPart, review: updated, supabase });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}