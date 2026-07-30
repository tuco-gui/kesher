import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { business_id, google_review_id, rating, reviewer_name, comment } = body;

    if (!business_id || rating === undefined) {
      return Response.json({ error: 'business_id and rating are required' }, { status: 400 });
    }

    const business = await base44.asServiceRole.entities.BusinessProfile.get(business_id);
    if (!business) return Response.json({ error: 'Business not found' }, { status: 404 });

    const intRating = parseInt(rating);
    const sentiment = intRating >= 4 ? 'positive' : intRating === 3 ? 'neutral' : 'negative';
    const isPositive = sentiment !== 'negative';

    const templates = isPositive ? (business.positive_templates || []) : (business.negative_templates || []);
    if (!templates.length) {
      return Response.json({ error: 'No templates configured for ' + sentiment + ' reviews' }, { status: 400 });
    }

    const lastIndex = isPositive
      ? (business.last_used_positive_index || 0)
      : (business.last_used_negative_index || 0);
    const nextIndex = (lastIndex + 1) % templates.length;
    const template = templates[nextIndex];

    const responseText = template
      .replace(/\{nome_cliente\}/g, reviewer_name || '')
      .replace(/\{nome_negocio\}/g, business.name || '')
      .replace(/\{avaliacao\}/g, String(intRating));

    const updateField = isPositive
      ? { last_used_positive_index: nextIndex }
      : { last_used_negative_index: nextIndex };
    await base44.asServiceRole.entities.BusinessProfile.update(business_id, updateField);

    const review = await base44.asServiceRole.entities.Review.create({
      business_id,
      business_name: business.name,
      google_review_id: google_review_id || '',
      rating: intRating,
      reviewer_name: reviewer_name || '',
      comment: comment || '',
      generated_response: responseText,
      response_status: 'generated',
      response_tone_used: business.response_tone || '',
      auto_responded: true,
      needs_manual_review: false,
      user_notified: false,
    });

    return Response.json({
      success: true,
      response: responseText,
      template_used_index: nextIndex,
      new_last_used_index: nextIndex,
      sentiment,
      review_id: review.id,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}