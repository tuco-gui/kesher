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
  const withProtocol = /^https?:\/\//i.test(value) ? value : 'https://' + value;
  return withProtocol.replace(/\/+$/, '');
}

function inDateRange(value: string | null, fromDate: string | null, toDate: string | null): boolean {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  if (fromDate && date < new Date(fromDate + 'T00:00:00.000Z')) return false;
  if (toDate && date > new Date(toDate + 'T23:59:59.999Z')) return false;
  return true;
}

function mapReview(review: any, clientName = '') {
  const reviewedAt = review.reviewed_at || review.review_date || review.created_date || null;
  const responseText = review.response_text || review.generated_response || '';
  return {
    id: review.id,
    client_id: review.client_id,
    channel_id: review.channel_id,
    client_name: clientName,
    google_review_id: review.external_review_id || review.google_review_id,
    rating: Number(review.rating || 0),
    reviewer_name: review.reviewer_name || '',
    comment: review.comment || '',
    response_status: review.response_status || 'pending',
    generated_response: responseText,
    response_text: responseText,
    do_not_reply: review.do_not_reply === true,
    exclusion_reason: review.exclusion_reason || '',
    reviewed_at: reviewedAt,
    review_date: reviewedAt,
    created_date: reviewedAt,
  };
}

async function readSupabase(baseUrl: string, serviceKey: string, path: string) {
  const separator = path.includes('?') ? '&' : '?';
  const cacheBustedPath = path + separator + '_kesher_ts=' + Date.now();
  const response = await fetch(baseUrl + '/rest/v1/' + cacheBustedPath, {
    cache: 'no-store',
    headers: {
      apikey: serviceKey,
      Authorization: 'Bearer ' + serviceKey,
      'Accept-Profile': 'reviewflow',
      'Cache-Control': 'no-cache, no-store',
      Pragma: 'no-cache',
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
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { client_id, channel_id, from_date = null, to_date = null } = body;
    if (!client_id || !channel_id) {
      return Response.json({ error: 'client_id e channel_id são obrigatórios' }, { status: 400 });
    }

    const channel = await base44.asServiceRole.entities.Channel.get(channel_id);
    if (!channel || channel.client_id !== client_id) {
      return Response.json({ error: 'Canal não encontrado para este cliente' }, { status: 404 });
    }
    const client = await base44.asServiceRole.entities.Client.get(client_id);
    const allowed = user.role === 'admin'
      || client?.assigned_user_id === user.id
      || client?.owner_email === user.email;
    if (!allowed) return Response.json({ error: 'Sem permissão para este cliente' }, { status: 403 });

    const supabaseUrl = normalizeUrl(getSecret('SUPABASE_URL'));
    const serviceKey = getSecret('SUPABASE_SERVICE_ROLE_KEY');
    let reviews: any[] = [];
    let source = 'base44';

    if (supabaseUrl && serviceKey) {
      const mapping = await readSupabase(
        supabaseUrl,
        serviceKey,
        'channels?select=id&metadata->>base44_channel_id=eq.' + encodeURIComponent(channel_id) + '&limit=1',
      );
      const reviewflowChannelId = mapping.data?.[0]?.id;
      if (mapping.response.ok && reviewflowChannelId) {
        const result = await readSupabase(
          supabaseUrl,
          serviceKey,
          'reviews?select=*&channel_id=eq.' + encodeURIComponent(reviewflowChannelId) + '&order=reviewed_at.asc&limit=5000',
        );
        if (!result.response.ok) {
          return Response.json({ error: 'Falha ao ler avaliações históricas no Supabase', detail: result.raw.substring(0, 300) }, { status: 502 });
        }
        reviews = Array.isArray(result.data) ? result.data : [];
        source = reviews.length > 0 ? 'supabase' : 'base44_fallback';
      }
    }

    if (source === 'base44' || source === 'base44_fallback') {
      reviews = await base44.asServiceRole.entities.Review.filter({ channel_id }, '-created_date', 5000);
    }

    // As flags de bloqueio e a resposta manual são mantidas no Base44; sobreponha-as
    // por ID externo mesmo quando o conteúdo principal vier do Supabase.
    const localReviews = await base44.asServiceRole.entities.Review.filter({ channel_id }, '-created_date', 5000);
    const localByShortId = new Map();
    const isPosted = (s: string) => ['posted', 'respondida'].includes(s);
    for (const item of (localReviews || [])) {
      const key = String(item.google_review_id || '').split('/').pop();
      if (!key) continue;
      const existing = localByShortId.get(key);
      if (!existing || (isPosted(item.response_status) && !isPosted(existing.response_status))) {
        localByShortId.set(key, item);
      }
    }
    reviews = reviews.map((review: any) => {
      const key = String(review.external_review_id || review.google_review_id || review.id || '').split('/').pop();
      const local = localByShortId.get(key);
      if (!local) return review;
      return {
        ...review,
        do_not_reply: local.do_not_reply === true,
        exclusion_reason: local.exclusion_reason || '',
        generated_response: local.generated_response || review.response_text || review.generated_response || '',
        response_status: local.response_status || review.response_status || 'pending',
      };
    });

    const deduplicated = new Map();
    for (const review of reviews) {
      const rawId = review.external_review_id || review.google_review_id || review.id;
      const key = String(rawId || '').split('/').pop();
      const current = deduplicated.get(key);
      const priority = ['posted', 'respondida', 'generated', 'gerada'].includes(review.response_status) ? 2 : 1;
      const currentPriority = current && ['posted', 'respondida', 'generated', 'gerada'].includes(current.response_status) ? 2 : 1;
      if (!current || priority > currentPriority) deduplicated.set(key, review);
    }

    const mapped = Array.from(deduplicated.values())
      .map(review => mapReview(review, client?.name || ''))
      .filter(review => !from_date && !to_date ? true : inDateRange(review.reviewed_at, from_date, to_date));

    return Response.json({ source, client_id, channel_id, from_date, to_date, reviews: mapped, total: mapped.length });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}