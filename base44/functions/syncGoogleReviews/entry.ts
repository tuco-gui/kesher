import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';

const API_BASE = 'https://zernio.com/api';

function getSecret(name: string): string {
  try {
    const value = secrets.get(name);
    return typeof value === 'string' ? value.trim() : '';
  } catch {
    return '';
  }
}

function normalizeUrl(value: string): string {
  if (!value) return '';
  const withProtocol = value.startsWith('http://') || value.startsWith('https://') ? value : 'https://' + value;
  return withProtocol.replace(/\\/+$/, '');
}

async function supabaseRequest(baseUrl: string, serviceKey: string, path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('apikey', serviceKey);
  headers.set('Authorization', 'Bearer ' + serviceKey);
  headers.set('Accept-Profile', 'reviewflow');
  if (options.method && options.method !== 'GET') headers.set('Content-Profile', 'reviewflow');
  const response = await fetch(baseUrl + '/rest/v1/' + path, { ...options, headers });
  const raw = await response.text();
  let data: any = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  return { response, data, raw };
}

function filterParam(name: string, value: string): string {
  return encodeURIComponent(name) + '=eq.' + encodeURIComponent(value);
}

function getReviewStatus(review) {
  return review.hasReply || review.reply?.text ? 'posted' : 'pending';
}

function normalizeReview(item, channel, client) {
  const reviewId = item.id || item.reviewId;
  const created = item.created || item.created_at || item.createTime || null;
  return {
    client_id: channel.client_id,
    channel_id: channel.id,
    client_name: client?.name || '',
    google_review_id: reviewId,
    rating: Number(item.rating || 0),
    reviewer_name: item.reviewer?.name || item.reviewer_name || '',
    comment: item.text || item.comment || '',
    generated_response: item.reply?.text || '',
    response_status: getReviewStatus(item),
    auto_responded: false,
    needs_manual_review: false,
    user_notified: false,
    review_date: created,
    zernio_account_id: item.accountId || '',
    google_location_id: item.locationId || '',
  };
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { channel_id, client_id, integration_id } = body;
    if (!channel_id || !client_id) {
      return Response.json({ error: 'channel_id e client_id são obrigatórios' }, { status: 400 });
    }

    const channel = await base44.asServiceRole.entities.Channel.get(channel_id);
    if (!channel || channel.client_id !== client_id) {
      return Response.json({ error: 'Canal não encontrado para este cliente' }, { status: 404 });
    }

    const config = channel.config || {};
    const resolvedIntegrationId = integration_id || config.zernio_integration_id;
    const integrations = await base44.asServiceRole.entities.Integration.filter({
      client_id,
      integration_type: 'zernio',
    });
    const integration = resolvedIntegrationId
      ? integrations.find((item) => item.id === resolvedIntegrationId)
      : integrations[0];

    if (!integration) return Response.json({ error: 'Integração Zernio não encontrada' }, { status: 404 });

    const apiToken = integration.credentials?.api_token;
    if (!apiToken) return Response.json({ error: 'Token da API Zernio não configurado' }, { status: 400 });

    const accountId = config.zernio_account_id;
    const locationId = config.google_location_id;
    if (!accountId || !locationId) {
      return Response.json({ error: 'Canal sem account_id ou location_id do Google' }, { status: 400 });
    }

    const client = await base44.asServiceRole.entities.Client.get(client_id);
    const headers = { Authorization: `Bearer ${apiToken}` };
    const allReviews = [];
    let cursor = '';
    let pages = 0;

    do {
      const params = new URLSearchParams({
        accountId,
        platform: 'googlebusiness',
        limit: '50',
        sortBy: 'date',
        sortOrder: 'desc',
      });
      if (cursor) params.set('cursor', cursor);

      const response = await fetch(`${API_BASE}/v1/inbox/reviews?${params.toString()}`, { headers });
      const raw = await response.text();
      let data;
      try { data = raw ? JSON.parse(raw) : {}; } catch { data = {}; }

      if (!response.ok) {
        return Response.json({
          error: `Erro ao buscar avaliações na Zernio: HTTP ${response.status}`,
          detail: raw.substring(0, 500),
        }, { status: response.status });
      }

      const pageReviews = Array.isArray(data.data) ? data.data : [];
      allReviews.push(...pageReviews.filter((item) => {
        const itemLocation = item.locationId || item.location_id;
        return item.platform === 'googlebusiness' && String(itemLocation) === String(locationId);
      }));

      cursor = data.pagination?.hasMore ? (data.pagination.nextCursor || '') : '';
      pages += 1;
    } while (cursor && pages < 50);

    let created = 0;
    let updated = 0;
    for (const item of allReviews) {
      const reviewId = item.id || item.reviewId;
      const rating = Number(item.rating || 0);
      if (!reviewId || rating < 1 || rating > 5) continue;

      const payload = normalizeReview({ ...item, id: reviewId }, channel, client);
      const existing = await base44.asServiceRole.entities.Review.filter({
        channel_id,
        google_review_id: reviewId,
      });

      if (existing.length > 0) {
        await base44.asServiceRole.entities.Review.update(existing[0].id, payload);
        updated += 1;
      } else {
        await base44.asServiceRole.entities.Review.create(payload);
        created += 1;
      }
    }

    await base44.asServiceRole.entities.Channel.update(channel_id, {
      config: {
        ...config,
        zernio_integration_id: integration.id,
        last_reviews_sync_at: new Date().toISOString(),
        last_reviews_sync_count: allReviews.length,
        last_reviews_sync_error: null,
      },
    });

    return Response.json({
      ok: true,
      channel_id,
      fetched: allReviews.length,
      created,
      updated,
      pages,
    });
  } catch (error) {
    return Response.json({
      error: error instanceof Error ? error.message : String(error || 'Erro desconhecido'),
    }, { status: 500 });
  }
}