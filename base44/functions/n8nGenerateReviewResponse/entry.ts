import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';

function getSecret(name: string): string {
  try { const value = secrets.get(name); return typeof value === 'string' ? value.trim() : ''; }
  catch { return ''; }
}

function authorized(req: Request): boolean {
  const expected = getSecret('KESHER_N8N_AUTOMATION_KEY');
  const supplied = req.headers.get('x-kesher-automation-key') || '';
  return Boolean(expected && supplied && expected === supplied);
}

function replaceTokens(template: string, values: Record<string, string>) {
  return template
    .replace(/\{nome_cliente\}/g, values.reviewer_name || '')
    .replace(/\{nome_negocio\}/g, values.business_name || '')
    .replace(/\{avaliacao\}/g, values.rating || '');
}

export default async function(req: Request) {
  try {
    if (!authorized(req)) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const {
      business_id,
      zernio_account_id,
      channel_id,
      google_review_id,
      rating,
      reviewer_name = '',
      comment = '',
    } = body;

    if ((!business_id && !zernio_account_id) || !google_review_id || rating === undefined) {
      return Response.json({ error: 'business_id/zernio_account_id, google_review_id e rating são obrigatórios' }, { status: 400 });
    }

    const intRating = Number(rating);
    if (!Number.isInteger(intRating) || intRating < 1 || intRating > 5) {
      return Response.json({ error: 'A nota deve estar entre 1 e 5' }, { status: 400 });
    }

    const profiles = business_id
      ? [await base44.asServiceRole.entities.BusinessProfile.get(business_id)]
      : await base44.asServiceRole.entities.BusinessProfile.filter({ zernio_account_id });
    const business = profiles.find(Boolean);
    if (!business) return Response.json({ error: 'BusinessProfile não encontrado' }, { status: 404 });
    if (business.status && business.status !== 'ativo') {
      return Response.json({ error: 'Automação pausada para este negócio' }, { status: 409 });
    }

    const existing = await base44.asServiceRole.entities.Review.filter({ google_review_id });
    const current = existing[0];
    if (current?.response_status === 'posted') {
      return Response.json({ success: false, skipped: true, reason: 'already_posted', message: 'Esta avaliação já possui resposta publicada', review_id: current.id }, { status: 200 });
    }
    if (current?.generated_response && current.response_status === 'generated') {
      return Response.json({
        success: true,
        reused: true,
        response: current.generated_response,
        sentiment: intRating <= 3 ? 'negative' : 'positive',
        review_id: current.id,
      });
    }

    const templates = intRating <= 3 ? (business.negative_templates || []) : (business.positive_templates || []);
    if (!templates.length) {
      return Response.json({ error: 'Nenhuma mensagem configurada para esta faixa de avaliação' }, { status: 409 });
    }

    const indexField = intRating <= 3 ? 'last_used_negative_index' : 'last_used_positive_index';
    const currentIndex = Number(business[indexField] || 0) % templates.length;
    const responseText = replaceTokens(String(templates[currentIndex]), {
      reviewer_name: String(reviewer_name || 'cliente'),
      business_name: String(business.name || ''),
      rating: String(intRating),
    });

    const nextIndex = (currentIndex + 1) % templates.length;
    await base44.asServiceRole.entities.BusinessProfile.update(business.id, { [indexField]: nextIndex });

    const payload = {
      client_id: current?.client_id || business.id,
      channel_id: channel_id || current?.channel_id || '',
      client_name: business.name,
      google_review_id,
      rating: intRating,
      reviewer_name: reviewer_name || '',
      comment: comment || '',
      generated_response: responseText,
      response_status: 'generated',
      response_tone_used: business.response_tone || 'profissional',
      auto_responded: false,
      needs_manual_review: false,
      user_notified: false,
    };

    const review = current
      ? await base44.asServiceRole.entities.Review.update(current.id, payload)
      : await base44.asServiceRole.entities.Review.create(payload);

    return Response.json({
      success: true,
      reused: false,
      response: responseText,
      sentiment: intRating <= 3 ? 'negative' : 'positive',
      review_id: review.id,
      template_index: currentIndex,
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}
