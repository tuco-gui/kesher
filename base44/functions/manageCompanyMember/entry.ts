import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req), authUser = await base44.auth.me();
    if (!authUser?.email) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json();
    const { action, client_id, user_id, invitation_id, permissions, active, profile = {} } = body;
    const client = await base44.asServiceRole.entities.Client.get(client_id);
    const rows = await base44.asServiceRole.entities.User.filter({ email: String(authUser.email).trim().toLowerCase() }, '-created_date', 20);
    const current = (rows || []).find((row: any) => row.active !== false) || (rows || [])[0];
    const ids = Array.isArray(current?.company_ids) ? current.company_ids : [];
    const allowed = authUser.role === 'admin' || String(client?.owner_email || '').trim().toLowerCase() === String(authUser.email).trim().toLowerCase() || (current?.account_role === 'company_admin' && ids.includes(client_id));
    if (!allowed) return Response.json({ error: 'Sem permissão nesta empresa' }, { status: 403 });

    if (action === 'resend_invitation') {
      const inv = await base44.asServiceRole.entities.UserInvitation.get(invitation_id);
      if (!inv || !Array.isArray(inv.client_ids) || !inv.client_ids.includes(client_id)) return Response.json({ error: 'Convite não encontrado' }, { status: 404 });
      return Response.json({ success: true, email: inv.email, message: 'Convite validado para reenvio pelo módulo nativo' });
    }
    if (action === 'cancel_invitation') {
      await base44.asServiceRole.entities.UserInvitation.update(invitation_id, { status: 'revoked' });
      return Response.json({ success: true });
    }
    if (action === 'update_member') {
      const member = await base44.asServiceRole.entities.User.get(user_id);
      const companyIds = Array.isArray(member?.company_ids) ? member.company_ids : [];
      if (!companyIds.includes(client_id)) return Response.json({ error: 'Usuário não pertence a esta empresa' }, { status: 400 });
      const patch: any = {
        account_role: profile.account_role || body.account_role || member.account_role || 'operator',
        permissions: profile.permissions ?? permissions ?? member.permissions ?? {},
        active: profile.active ?? active ?? member.active !== false,
      };
      for (const key of ['phone', 'job_title', 'avatar_url']) {
        if (profile[key] !== undefined) patch[key] = profile[key];
      }
      const updated = await base44.asServiceRole.entities.User.update(user_id, patch);
      return Response.json({ success: true, user: updated });
    }
    return Response.json({ error: 'Ação inválida' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}