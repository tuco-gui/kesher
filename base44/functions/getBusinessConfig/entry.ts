import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { business_id, zernio_account_id } = body;

    if (!business_id && !zernio_account_id) {
      return Response.json({ error: 'business_id or zernio_account_id is required' }, { status: 400 });
    }

    let business;
    if (business_id) {
      business = await base44.asServiceRole.entities.BusinessProfile.get(business_id);
    } else {
      const results = await base44.asServiceRole.entities.BusinessProfile.filter({ zernio_account_id });
      business = results[0];
    }

    if (!business) return Response.json({ error: 'Business not found' }, { status: 404 });

    return Response.json({
      success: true,
      config: {
        id: business.id,
        name: business.name,
        status: business.status,
        google_location_id: business.google_location_id,
        zernio_account_id: business.zernio_account_id,
        evolution_api_url: business.evolution_api_url,
        evolution_instance_name: business.evolution_instance_name,
        positive_templates: business.positive_templates || [],
        negative_templates: business.negative_templates || [],
        last_used_positive_index: business.last_used_positive_index || 0,
        last_used_negative_index: business.last_used_negative_index || 0,
        notification_numbers: business.notification_numbers || [],
        notify_on_negative: business.notify_on_negative,
        response_tone: business.response_tone,
        language: business.language,
        owner_email: business.owner_email,
      },
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}