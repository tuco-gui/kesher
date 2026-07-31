import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';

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

async function read(baseUrl: string, key: string, path: string) {
  const response = await fetch(baseUrl + '/rest/v1/' + path, {
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Accept-Profile': 'reviewflow',
    },
  });
  const raw = await response.text();
  let data: any = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  return { response, data, raw };
}

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const baseUrl = normalizeUrl(getSecret('SUPABASE_URL'));
    const key = getSecret('SUPABASE_SERVICE_ROLE_KEY');
    if (!baseUrl || !key) {
      return Response.json({
        success: false,
        code: 'SUPABASE_SECRETS_MISSING',
        message: 'Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nos secrets do Base44.',
      }, { status: 503 });
    }

    const channels = await base44.asServiceRole.entities.Channel.list();
    const reviewflowChannels = await read(
      baseUrl,
      key,
      'channels?select=id,client_id,platform,display_name,metadata&limit=5000',
    );
    if (!reviewflowChannels.response.ok) {
      return Response.json({
        success: false,
        code: 'REVIEWFLOW_CHANNELS_READ_ERROR',
        message: 'Não foi possível ler os canais do schema reviewflow.',
        upstream_status: reviewflowChannels.response.status,
        detail: reviewflowChannels.raw.substring(0, 300),
      }, { status: 502 });
    }

    const reviewflowReviews = await read(
      baseUrl,
      key,
      'reviews?select=id,channel_id,external_review_id,rating,response_status,reviewed_at,published_at&limit=5000',
    );
    if (!reviewflowReviews.response.ok) {
      return Response.json({
        success: false,
        code: 'REVIEWFLOW_REVIEWS_READ_ERROR',
        message: 'Não foi possível ler reviewflow.reviews.',
        upstream_status: reviewflowReviews.response.status,
        detail: reviewflowReviews.raw.substring(0, 300),
      }, { status: 502 });
    }

    const groups = new Map<string, any>();
    for (const review of Array.isArray(reviewflowReviews.data) ? reviewflowReviews.data : []) {
      const keyName = String(review.channel_id || '') + '|' + String(review.external_review_id || '');
      const current = groups.get(keyName) || {
        channel_id: review.channel_id,
        external_review_id: review.external_review_id,
        count: 0,
        ids: [],
        statuses: [],
      };
      current.count += 1;
      current.ids.push(review.id);
      if (review.response_status && !current.statuses.includes(review.response_status)) {
        current.statuses.push(review.response_status);
      }
      groups.set(keyName, current);
    }

    const duplicates = Array.from(groups.values())
      .filter(group => group.count > 1)
      .sort((a, b) => b.count - a.count);

    const mappedChannels = (Array.isArray(reviewflowChannels.data) ? reviewflowChannels.data : []).map(channel => ({
      id: channel.id,
      display_name: channel.display_name,
      platform: channel.platform,
      base44_channel_id: channel.metadata?.base44_channel_id || null,
      review_count: (Array.isArray(reviewflowReviews.data) ? reviewflowReviews.data : [])
        .filter(review => review.channel_id === channel.id).length,
    }));

    return Response.json({
      success: true,
      schema: 'reviewflow',
      base44_channels: (channels || []).map(channel => ({
        id: channel.id,
        client_id: channel.client_id,
        name: channel.channel_name,
        type: channel.channel_type,
      })),
      reviewflow_channels: mappedChannels,
      total_review_rows: Array.isArray(reviewflowReviews.data) ? reviewflowReviews.data.length : 0,
      unique_review_keys: groups.size,
      duplicate_group_count: duplicates.length,
      duplicate_row_count: duplicates.reduce((sum, group) => sum + group.count - 1, 0),
      duplicates,
      unique_constraint: {
        required: 'channel_id + external_review_id',
        status: 'not_verified_by_rest',
        next_action: 'Executar a migração SQL após a conferência dos duplicados.',
      },
      message: 'Diagnóstico concluído sem apagar ou alterar registros.',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || 'Erro desconhecido');
    return Response.json({
      success: false,
      code: 'REVIEWFLOW_INTEGRITY_ERROR',
      message: message.substring(0, 300),
    }, { status: 500 });
  }
}