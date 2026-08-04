import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Public endpoint: leads from the website (Base44 site) land directly in the CRM.
export default async function(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { client_id, name, email = '', phone = '', notes = '', pipeline_id = '', tags = [] } = body;
    if (!client_id || !name) {
      return Response.json({ error: 'client_id e name são obrigatórios' }, { status: 400 });
    }
    const base44 = createClientFromRequest(req);

    let pipelineId = pipeline_id;
    let stage = '';
    if (!pipelineId) {
      const pipelines = await base44.asServiceRole.entities.Pipeline.filter({ client_id });
      const leads = (pipelines || []).find((p) => p.pipeline_type === 'leads') || (pipelines || [])[0];
      pipelineId = leads?.id || '';
      stage = leads?.stages?.[0]?.key || 'novo';
    } else {
      stage = 'novo';
    }

    const contact = await base44.asServiceRole.entities.Contact.create({
      client_id,
      client_name: '',
      name,
      email,
      phone,
      source: 'website',
      external_id: 'website-' + Date.now(),
      status: 'novo',
      pipeline_id: pipelineId,
      stage,
      tags: Array.isArray(tags) ? tags : [],
      interaction_count: 0,
      notes,
    });

    return Response.json({ success: true, contact_id: contact.id });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}