import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { getAccessibleClients } from '../../shared/clientAccess';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { accessibleClients } = await getAccessibleClients(base44, user);
    return Response.json({ clients: accessibleClients });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}