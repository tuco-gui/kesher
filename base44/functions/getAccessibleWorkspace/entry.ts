import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const authUser = await base44.auth.me();
    if (!authUser?.email) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const email = String(authUser.email).trim().toLowerCase();
    const [userRows, clients, channels, businesses] = await Promise.all([
      base44.asServiceRole.entities.User.filter({ email }, '-created_date', 50),
      base44.asServiceRole.entities.Client.list('-created_date', 500),
      base44.asServiceRole.entities.Channel.list('-created_date', 1000),
      base44.asServiceRole.entities.BusinessProfile.list('-created_date', 500),
    ]);

    const rows = userRows || [];
    const activeRows = rows.filter((row) => row.active !== false);
    if (rows.length > 0 && activeRows.length === 0) {
      return Response.json({ error: 'Usuário desativado' }, { status: 403 });
    }

    const companyIds = [...new Set(activeRows.flatMap((row) => Array.isArray(row.company_ids) ? row.company_ids : []))];
    const appUser = activeRows.find((row) => Array.isArray(row.company_ids) && row.company_ids.length > 0) || activeRows[0] || null;
    const agencyAdmin = authUser.role === 'admin' && (!appUser?.account_role || appUser.account_role === 'agency_owner');

    const accessibleClients = agencyAdmin
      ? (clients || [])
      : (clients || []).filter((client) =>
          companyIds.includes(client.id) ||
          client.assigned_user_id === appUser?.id ||
          String(client.owner_email || '').trim().toLowerCase() === email
        );
    const accessibleClientIds = new Set(accessibleClients.map((client) => client.id));

    const accessibleChannels = (channels || []).filter((channel) => accessibleClientIds.has(channel.client_id));
    const accessibleBusinesses = agencyAdmin
      ? (businesses || [])
      : (businesses || []).filter((business) =>
          accessibleClientIds.has(business.client_id) ||
          companyIds.includes(business.client_id) ||
          business.assigned_user_id === appUser?.id ||
          String(business.owner_email || '').trim().toLowerCase() === email
        );

    return Response.json({
      success: true,
      agency_admin: agencyAdmin,
      company_ids: [...accessibleClientIds],
      clients: accessibleClients,
      channels: accessibleChannels,
      businesses: accessibleBusinesses,
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}
