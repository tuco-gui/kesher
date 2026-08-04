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
  return withProtocol.replace(/\/+$/, '');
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

async function loadReviewflowContext(baseUrl: string, serviceKey: string, clientId: string, base44Channel: any) {
  const channelId = base44Channel.id;
  const organization = await supabaseRequest(baseUrl, serviceKey, 'organizations?select=id&slug=eq.figueira-marketing&limit=1');
  const organizationId = organization.data?.[0]?.id;
  if (!organization.response.ok || !organizationId) return { error: 'organization_not_found' };

  const client = await supabaseRequest(
    baseUrl,
    serviceKey,
    'clients?select=id,organization_id&' + filterParam('settings->>base44_client_id', clientId) + '&limit=1',
  );
  const clientRecord = client.data?.[0];
  if (!client.response.ok || !clientRecord) return { error: 'client_not_found' };

  const channel = await supabaseRequest(
    baseUrl,
    serviceKey,
    'channels?select=id&' + filterParam('metadata->>base44_channel_id', channelId) + '&limit=1',
  );
  let channelIdInReviewflow = channel.data?.[0]?.id;
  if (!channel.response.ok) return { error: 'channel_lookup_failed' };

  if (!channelIdInReviewflow) {
    const config = base44Channel.config || {};
    const createdChannel = await supabaseRequest(
      baseUrl,
      serviceKey,
      'channels',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          organization_id: organizationId,
          client_id: clientRecord.id,
          platform: base44Channel.channel_type === 'google_business' ? 'google_business' : base44Channel.channel_type,
          external_account_id: config.google_location_id || null,
          display_name: base44Channel.channel_name || 'Canal',
          status: base44Channel.status === 'ativo' ? 'connected' : 'pending',
          metadata: {
            source: 'base44',
            base44_channel_id: channelId,
            zernio_account_id: config.zernio_account_id || null,
            google_location_id: config.google_location_id || null,
          },
        }),
      },
    );
    if (!createdChannel.response.ok || !createdChannel.data?.[0]?.id) {
      return { error: 'channel_create_failed' };
    }
    channelIdInReviewflow = createdChannel.data[0].id;
  }

  return {
    organization_id: organizationId,
    client_id: clientRecord.id,
    channel_id: channelIdInReviewflow,
  };
}

async function syncOneReviewToReviewflow(baseUrl: string, serviceKey: string, context: any, item: any) {
  const externalId = item.id || item.reviewId;
  const rating = Number(item.rating || 0);
  const created = item.createTime || item.created || item.created_at || null;
  const reply = item.reviewReply || item.reply || null;
  const hasReply = Boolean(reply?.comment || reply?.text);
  const payload = {
    organization_id: context.organization_id,
    client_id: context.client_id,
    channel_id: context.channel_id,
    external_review_id: externalId,
    rating,
    reviewer_name: item.reviewer?.displayName || item.reviewer?.name || item.reviewer_name || null,
    comment: item.comment || item.text || null,
    sentiment: rating >= 4 ? 'positive' : rating === 3 ? 'neutral' : 'negative',
    response_status: hasReply ? 'posted' : 'pending',
    response_mode: null,
    response_text: reply?.comment || reply?.text || null,
    reviewed_at: created,
    published_at: reply?.updateTime || reply?.created || null,
    source_payload: item,
    updated_at: new Date().toISOString(),
  };

  const existing = await supabaseRequest(
    baseUrl,
    serviceKey,
    'reviews?select=id,response_status,response_text&' + filterParam('channel_id', context.channel_id) +
      '&' + filterParam('external_review_id', externalId) + '&limit=1',
  );
  if (!existing.response.ok) throw new Error('Falha ao consultar reviewflow.reviews');

  if (existing.data?.[0]?.id) {
    const prev = existing.data[0];
    const alreadyPosted = prev.response_status === 'posted';
    // Não rebaixa de 'posted' para 'pending' nem sobrescreve response_text já publicada.
    const mergedPayload = {
      ...payload,
      response_status: alreadyPosted || hasReply ? 'posted' : payload.response_status,
      response_text: payload.response_text || prev.response_text || null,
    };
    const updated = await supabaseRequest(
      baseUrl,
      serviceKey,
      'reviews?id=eq.' + encodeURIComponent(prev.id),
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(mergedPayload),
      },
    );
    if (!updated.response.ok) throw new Error('Falha ao atualizar reviewflow.reviews');
    return 'updated';
  }

  const createdResult = await supabaseRequest(
    baseUrl,
    serviceKey,
    'reviews',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(payload),
    },
  );
  if (!createdResult.response.ok) {
    throw new Error('Falha ao criar reviewflow.reviews: ' + createdResult.raw.substring(0, 1500));
  }
  return 'created';
}

function canonicalReviewId(rawId, accountId, locationId) {
  if (!rawId) return '';
  if (String(rawId).startsWith('accounts/')) return String(rawId);
  return 'accounts/' + accountId + '/locations/' + locationId + '/reviews/' + rawId;
}

function getReviewStatus(review) {
  return review.hasReply || review.reply?.text || review.reviewReply?.comment ? 'posted' : 'pending';
}

function normalizeReview(item, channel, client) {
  const reviewId = item.id || item.reviewId;
  const created = item.createTime || item.created || item.created_at || null;
  return {
    client_id: channel.client_id,
    channel_id: channel.id,
    client_name: client?.name || '',
    google_review_id: reviewId,
    rating: Number(item.rating || 0),
    reviewer_name: item.reviewer?.displayName || item.reviewer?.name || item.reviewer_name || '',
    comment: item.comment || item.text || '',
    generated_response: item.reviewReply?.comment || item.reply?.text || '',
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

    const supabaseUrl = normalizeUrl(getSecret('SUPABASE_URL'));
    const supabaseServiceKey = getSecret('SUPABASE_SERVICE_ROLE_KEY');
    let reviewflowContext = null;
    let reviewflowSync = { status: 'not_configured', created: 0, updated: 0, failed: 0, error: null };
    if (supabaseUrl && supabaseServiceKey) {
      reviewflowContext = await loadReviewflowContext(supabaseUrl, supabaseServiceKey, client_id, channel);
      if (reviewflowContext.error) {
        reviewflowSync = { status: 'skipped', created: 0, updated: 0, failed: 0, error: reviewflowContext.error };
        reviewflowContext = null;
      } else {
        reviewflowSync.status = 'synced';
      }
    }
    const allReviews = [];
    let cursor = '';
    let pages = 0;
    let reportedTotal = null;

    do {
      const params = new URLSearchParams({
        locationId,
        pageSize: '50',
      });
      if (cursor) params.set('pageToken', cursor);

      const response = await fetch(`${API_BASE}/v1/accounts/${encodeURIComponent(accountId)}/gmb-reviews?${params.toString()}`, { headers });
      const raw = await response.text();
      let data;
      try { data = raw ? JSON.parse(raw) : {}; } catch { data = {}; }

      if (!response.ok) {
        return Response.json({
          error: `Erro ao buscar avaliações na Zernio: HTTP ${response.status}`,
          detail: raw.substring(0, 500),
        }, { status: response.status });
      }

      const pageReviews = Array.isArray(data.reviews) ? data.reviews : [];
      allReviews.push(...pageReviews);
      if (Number.isFinite(Number(data.totalReviewCount))) reportedTotal = Number(data.totalReviewCount);

      cursor = data.nextPageToken || '';
      pages += 1;
    } while (cursor && pages < 50);

    if (body.dry_run) {
      const ids = allReviews.map(item => item.id || item.reviewId).filter(Boolean);
      const dates = allReviews.map(item => item.createTime || item.created || item.created_at).filter(Boolean).sort();
      return Response.json({
        ok: true,
        dry_run: true,
        fetched: allReviews.length,
        reported_total: reportedTotal,
        pages,
        unique_ids: new Set(ids).size,
        duplicate_ids: ids.length - new Set(ids).size,
        oldest_review: dates[0] || null,
        newest_review: dates[dates.length - 1] || null,
      });
    }

    let created = 0;
    let updated = 0;
    for (const item of allReviews) {
      const reviewId = canonicalReviewId(item.id || item.reviewId, accountId, locationId);
      const rating = Number(item.rating || 0);
      if (!reviewId || rating < 1 || rating > 5) continue;

      const normalizedItem = { ...item, id: reviewId };
      const payload = normalizeReview(normalizedItem, channel, client);
      const existing = await base44.asServiceRole.entities.Review.filter({
        channel_id,
        google_review_id: reviewId,
      });

      if (existing.length > 0) {
        const prev = existing[0];
        const alreadyPosted = prev.response_status === 'posted';
        const zernioHasReply = payload.response_status === 'posted';
        // Preserva dados de resposta já registrados pelo N8n/automação quando
        // a Zernio ainda não reflete a resposta publicada.
        const mergedPayload = {
          ...payload,
          response_status: alreadyPosted || zernioHasReply ? 'posted' : payload.response_status,
          generated_response: payload.generated_response || prev.generated_response || '',
          auto_responded: prev.auto_responded || payload.auto_responded || false,
          user_notified: prev.user_notified || false,
          needs_manual_review: prev.needs_manual_review || false,
        };
        await base44.asServiceRole.entities.Review.update(prev.id, mergedPayload);
        updated += 1;
      } else {
        await base44.asServiceRole.entities.Review.create(payload);
        created += 1;
      }

      if (reviewflowContext) {
        try {
          const result = await syncOneReviewToReviewflow(supabaseUrl, supabaseServiceKey, reviewflowContext, normalizedItem);
          reviewflowSync[result] += 1;
        } catch (syncError) {
          reviewflowSync.failed += 1;
          reviewflowSync.error = syncError instanceof Error ? syncError.message : String(syncError);
        }
      }
    }

    await base44.asServiceRole.entities.Channel.update(channel_id, {
      config: {
        ...config,
        zernio_integration_id: integration.id,
        last_reviews_sync_at: new Date().toISOString(),
        last_reviews_sync_count: allReviews.length,
        last_reviews_sync_error: reviewflowSync.failed > 0 ? reviewflowSync.error : null,
      },
    });

    return Response.json({
      ok: true,
      channel_id,
      fetched: allReviews.length,
      created,
      updated,
      pages,
      reported_total: reportedTotal,
      reviewflow_sync: reviewflowSync,
      warning: reviewflowSync.failed > 0
        ? 'A Zernio foi lida, mas uma ou mais avaliações não foram gravadas no Supabase.'
        : null,
    });
  } catch (error) {
    return Response.json({
      error: error instanceof Error ? error.message : String(error || 'Erro desconhecido'),
    }, { status: 500 });
  }
}