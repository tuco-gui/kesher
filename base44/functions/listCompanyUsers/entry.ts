import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const authUser = await base44.auth.me();
    if (!authUser) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const clientId = String(body.client_id || '');
    if (!clientId) return Response.json({ error: 'client_id é obrigatório' }, { status: 400 });

    const [client, currentRows] = await Promise.all([
      base44.asServiceRole.entities.Client.get(clientId),
      base44.asServiceRole.entities.User.filter({ email: String(authUser.email || '').toLowerCase() }, '-created_date', 5)
    ]);
    const current = (currentRows || [])[0];
    const companyIds = Array.isArray(current?.company_ids) ? current.company_ids : [];
    const isOwner = String(client?.owner_email || '').toLowerCase() === String(authUser.email || '').toLowerCase();
    const isSuperAdmin = authUser.role === 'admin' && (!current?.account_role || current.account_role === 'agency_owner');
    const isCompanyAdmin = current?.account_role === 'company_admin' && companyIds.includes(clientId);
    if (!isSuperAdmin && !isOwner && !isCompanyAdmin) return Response.json({ error: 'Sem permissão para gerenciar esta empresa' }, { status: 403 });

    const [allUsers, invitations] = await Promise.all([
      base44.asServiceRole.entities.User.list('-created_date', 500),
      base44.asServiceRole.entities.UserInvitation.filter({ status: 'pending' }, '-created_date', 500)
    ]);
    const users = (allUsers || []).filter((u: any) =>
      (Array.isArray(u.company_ids) && u.company_ids.includes(clientId)) ||
      u.assigned_user_id === clientId ||
      client?.assigned_user_id === u.id ||
      String(u.email || '').toLowerCase() === String(client?.owner_email || '').toLowerCase()
    );
    const pending = (invitations || []).filter((inv: any) =>
      Array.isArray(inv.client_ids) && inv.client_ids.includes(clientId)
    );
    return Response.json({ success: true, client, users, invitations: pending, can_manage: true });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}