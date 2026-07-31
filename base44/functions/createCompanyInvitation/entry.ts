import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const authUser = await base44.auth.me();
    if (!authUser) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const { email, client_id, permissions = {}, account_role = 'operator' } = await req.json();
    if (!email || !client_id) return Response.json({ error: 'email e client_id são obrigatórios' }, { status: 400 });
    if (!['operator', 'company_admin'].includes(account_role)) return Response.json({ error: 'Papel inválido' }, { status: 400 });

    const [client, rows] = await Promise.all([
      base44.asServiceRole.entities.Client.get(client_id),
      base44.asServiceRole.entities.User.filter({ email: String(authUser.email || '').toLowerCase() }, '-created_date', 20)
    ]);
    const current = (rows || []).find((row) => row.active !== false) || (rows || [])[0];
    const companyIds = Array.isArray(current?.company_ids) ? current.company_ids : [];
    const allowed = authUser.role === 'admin' ||
      String(client?.owner_email || '').toLowerCase() === String(authUser.email || '').toLowerCase() ||
      (current?.account_role === 'company_admin' && companyIds.includes(client_id));
    if (!allowed) return Response.json({ error: 'Sem permissão para convidar nesta empresa' }, { status: 403 });

    const normalizedEmail = String(email).trim().toLowerCase();
    const previous = await base44.asServiceRole.entities.UserInvitation.filter({ email: normalizedEmail, status: 'pending' }, '-created_date', 50);
    await Promise.all((previous || [])
      .filter((row) => Array.isArray(row.client_ids) && row.client_ids.includes(client_id))
      .map((row) => base44.asServiceRole.entities.UserInvitation.update(row.id, { status: 'revoked' })));

    const invitation = await base44.asServiceRole.entities.UserInvitation.create({
      email: normalizedEmail,
      role: 'user',
      account_role,
      client_ids: [client_id],
      permissions,
      status: 'pending',
      invited_by_id: current?.id || authUser.id || '',
    });
    return Response.json({ success: true, invitation });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}
