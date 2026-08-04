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

function canonicalReviewId(rawId: string, accountId: string, locationId: string): string {
  if (!rawId) return '';
  if (String(rawId).startsWith('accounts/')) return String(rawId);
  return 'accounts/' + accountId + '/locations/' + locationId + '/reviews/' + rawId;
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

    const allChannels = await base44.asServiceRole.entities.Channel.list();
    const resolvedChannel = (allChannels || []).find((item) => item.id === channel_id) ||
      (allChannels || []).find((item) =>
        String(item?.config?.zernio_account_id || '') === String(zernio_account_id || '') &&
        String(item?.config?.google_location_id || '') === String(business.google_location_id || '')
      );
    const resolvedChannelId = resolvedChannel?.id || channel_id || '';
    let automationCandidates = business.client_id
      ? await base44.asServiceRole.entities.Automation.filter({ client_id: business.client_id })
      : resolvedChannelId
        ? await base44.asServiceRole.entities.Automation.filter({ channel_id: resolvedChannelId })
        : [];
    if (!automationCandidates?.length) {
      automationCandidates = await base44.asServiceRole.entities.Automation.list();
    }
    const activeAutomation = (automationCandidates || []).find((item) =>
      item?.status === 'ativa' && item.automation_type === 'auto_reply_review' &&
      (!resolvedChannelId || item.channel_id === resolvedChannelId)
    ) || (automationCandidates || []).find((item) => item?.status === 'ativa' && item.automation_type === 'auto_reply_review');
    const replyConfig = activeAutomation?.config || {};

    // Canonicaliza o google_review_id para o mesmo formato usado pelo syncGoogleReviews,
    // evitando registros duplicados com IDs diferentes (canônico vs bruto).
    const effectiveAccountId = zernio_account_id || business.zernio_account_id || '';
    const canonicalId = canonicalReviewId(google_review_id, effectiveAccountId, business.google_location_id || '');
    const existingByCanonical = await base44.asServiceRole.entities.Review.filter({ google_review_id: canonicalId });
    const existingByRaw = await base44.asServiceRole.entities.Review.filter({ google_review_id });
    const current = existingByCanonical[0] || existingByRaw[0];
    const effectiveReviewId = canonicalId || google_review_id;
    const excludedIds = Array.isArray(replyConfig.excluded_review_ids) ? replyConfig.excluded_review_ids : [];
    const shortReviewId = String(google_review_id || '').split('/').pop() || '';
    if (current?.do_not_reply === true || excludedIds.includes(google_review_id) || excludedIds.includes(shortReviewId)) {
      return Response.json({ success: false, skipped: true, reason: 'manual_exclusion', message: 'Esta avaliação está marcada como Não responder', review_id: current?.id || null }, { status: 200 });
    }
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

    if (replyConfig.mode === 'ia') {
      const aiResult = await base44.integrations.Core.InvokeLLM({
        prompt: [
          'Gere uma resposta curta, humana e profissional em português do Brasil para uma avaliação do Google Meu Negócio.',
          'Não mencione inteligência artificial, automação ou que a resposta foi gerada por sistema.',
          'Para notas 1, 2 ou 3, demonstre empatia, lamente a experiência e convide o cliente a entrar em contato.',
          'Para notas 4 ou 5, agradeça de forma natural e convide o cliente a voltar.',
          'Se não houver comentário, agradeça apenas pela avaliação e pela nota.',
          'Negócio: ' + String(business.name || ''),
          'Avaliador: ' + String(reviewer_name || 'cliente'),
          'Nota: ' + String(intRating),
          'Comentário: ' + String(comment || '(sem comentário)'),
        ].join('\\n'),
        response_json_schema: {
          type: 'object',
          properties: { response: { type: 'string' } },
          required: ['response'],
        },
      });
      const responseText = typeof aiResult === 'string'
        ? aiResult
        : String(aiResult?.response || aiResult?.text || aiResult?.content || '').trim();
      if (!responseText) return Response.json({ error: 'A IA não retornou uma resposta válida' }, { status: 502 });

      const payload = {
        client_id: resolvedChannel?.client_id || current?.client_id || business.id,
        channel_id: resolvedChannelId || current?.channel_id || '',
        client_name: business.name,
        google_review_id: effectiveReviewId,
        rating: intRating,
        reviewer_name: reviewer_name || '',
        comment: comment || '',
        generated_response: responseText,
        response_status: 'generated',
        response_tone_used: replyConfig.response_tone || 'amigavel',
        auto_responded: false,
        needs_manual_review: false,
        user_notified: false,
      };
      const review = current
        ? await base44.asServiceRole.entities.Review.update(current.id, payload)
        : await base44.asServiceRole.entities.Review.create(payload);
      return Response.json({ success: true, reused: false, mode: 'ia', response: responseText, sentiment: intRating <= 3 ? 'negative' : 'positive', review_id: review.id });
    }

    if ((replyConfig.mode || 'manual') !== 'manual') {
      return Response.json({ error: 'Modo de resposta não suportado: ' + String(replyConfig.mode) }, { status: 409 });
    }

    const templates = intRating <= 3 ? (replyConfig.negative_templates || []) : (replyConfig.positive_templates || []);
    const indexField = intRating <= 3 ? 'last_used_negative_index' : 'last_used_positive_index';
    if (!templates.length) {
      return Response.json({ error: 'Nenhum template manual configurado para esta faixa de avaliação' }, { status: 409 });
    }

    const currentIndex = Number(replyConfig[indexField] || 0) % templates.length;
    const responseText = replaceTokens(String(templates[currentIndex]), {
      reviewer_name: String(reviewer_name || 'cliente'),
      business_name: String(business.name || ''),
      rating: String(intRating),
    });

    const nextIndex = (currentIndex + 1) % templates.length;
    if (activeAutomation?.id) {
      await base44.asServiceRole.entities.Automation.update(activeAutomation.id, {
        config: { ...replyConfig, [indexField]: nextIndex },
      });
    }

    const payload = {
      client_id: resolvedChannel?.client_id || current?.client_id || business.id,
      channel_id: resolvedChannelId || current?.channel_id || '',
      client_name: business.name,
      google_review_id: effectiveReviewId,
      rating: intRating,
      reviewer_name: reviewer_name || '',
      comment: comment || '',
      generated_response: responseText,
      response_status: 'generated',
      response_tone_used: replyConfig.response_tone || business.response_tone || 'profissional',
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