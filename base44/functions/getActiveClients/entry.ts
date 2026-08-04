import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

async function getAccessibleClients(base44, authUser) {
  const email = String(authUser?.email || '').trim().toLowerCase();
  const [userRows, clients] = await Promise.all([
    base44.asServiceRole.entities.User.filter({ email }, '-created_date', 50),
    base44.asServiceRole.entities.Client.list('-created_date', 500),
  ]);
  const rows = (userRows || []).filter((r) => r.active !== false);
  const companyIds = [...new Set(rows.flatMap((r) => (Array.isArray(r.company_ids) ? r.company_ids : [])))];
  const appUser = rows.find((r) => Array.isArray(r.company_ids) && r.company_ids.length > 0) || rows[0] || null;
  const agencyAdmin = authUser?.role === 'admin' && (!appUser?.account_role || appUser.account_role === 'agency_owner');
  return agencyAdmin
    ? (clients || [])
    : (clients || []).filter((c) =>
        companyIds.includes(c.id) ||
        c.assigned_user_id === appUser?.id ||
        String(c.owner_email || '').trim().toLowerCase() === email
      );
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const accessibleClients = await getAccessibleClients(base44, user);
    return Response.json({ clients: accessibleClients });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}