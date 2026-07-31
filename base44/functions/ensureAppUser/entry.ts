import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const authUser = await base44.auth.me();
    if (!authUser) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const email = String(authUser.email || '').trim().toLowerCase();
    if (!email) return Response.json({ error: 'Usuário autenticado sem email' }, { status: 400 });

    const invitations = await base44.asServiceRole.entities.UserInvitation.filter({ email }, '-created_date', 10);
    const invitation = (invitations || []).find((item: any) => item.status === 'pending') || (invitations || [])[0];
    const desiredRole = invitation?.role || authUser.role || 'user';

    const existingRows = await base44.asServiceRole.entities.User.filter({ email }, '-created_date', 10);
    let appUser = (existingRows || [])[0];
    if (!appUser) {
      appUser = await base44.asServiceRole.entities.User.create({ role: desiredRole === 'admin' ? 'admin' : 'user' });
    } else if (desiredRole === 'admin' && appUser.role !== 'admin') {
      appUser = await base44.asServiceRole.entities.User.update(appUser.id, { role: 'admin' });
    }

    const subscriptions = await base44.asServiceRole.entities.UserSubscription.filter({ user_id: appUser.id }, '-created_date', 10);
    if (!subscriptions?.length) {
      const now = new Date();
      const hasClientMembership = invitation && Array.isArray(invitation.client_ids) && invitation.client_ids.length > 0;
      const trialEnds = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      await base44.asServiceRole.entities.UserSubscription.create({
        user_id: appUser.id,
        email,
        plan: hasClientMembership ? 'client_member' : 'trial',
        status: 'active',
        trial_started_at: hasClientMembership ? null : now.toISOString(),
        trial_ends_at: hasClientMembership ? null : trialEnds.toISOString(),
        client_id: hasClientMembership ? invitation.client_ids[0] : '',
        whatsapp_number: '5511951783049',
      });
    }

    if (invitation && Array.isArray(invitation.client_ids)) {
      for (const clientId of invitation.client_ids) {
        await base44.asServiceRole.entities.Client.update(clientId, { assigned_user_id: appUser.id });
      }
      if (invitation.status !== 'accepted') {
        await base44.asServiceRole.entities.UserInvitation.update(invitation.id, {
          status: 'accepted',
          accepted_user_id: appUser.id,
        });
      }
    }

    return Response.json({ success: true, user_id: appUser.id, role: appUser.role, invitation_status: invitation ? 'accepted' : 'not_found' });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}
