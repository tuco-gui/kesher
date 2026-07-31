import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const authUser = await base44.auth.me();
    if (!authUser || authUser.role !== 'admin') return Response.json({ error: 'Apenas o superadministrador pode executar esta ação' }, { status: 403 });
    const { action, user_id, invitation_id, profile = {} } = await req.json();
    if (action === 'resend_invitation') {
      const invitation = await base44.asServiceRole.entities.UserInvitation.get(invitation_id);
      if (!invitation || invitation.status !== 'pending') return Response.json({ error: 'Convite não está pendente' }, { status: 400 });
      await base44.asServiceRole.users.inviteUser(invitation.email, 'user');
      return Response.json({ success: true, message: 'Convite reenviado' });
    }
    if (action === 'cancel_invitation') {
      await base44.asServiceRole.entities.UserInvitation.update(invitation_id, { status: 'revoked' });
      return Response.json({ success: true });
    }
    if (action === 'update_profile') {
      const allowed = { company_ids: profile.company_ids || [], account_role: profile.account_role || 'operator', permissions: profile.permissions || {}, phone: profile.phone || '', job_title: profile.job_title || '', avatar_url: profile.avatar_url || '', active: profile.active !== false };
      const updated = await base44.asServiceRole.entities.User.update(user_id, allowed);
      return Response.json({ success: true, user: updated });
    }
    return Response.json({ error: 'Ação inválida' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}