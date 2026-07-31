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
    const invitedAccountRole = invitation?.account_role || (authUser.role === 'admin' ? 'agency_owner' : 'operator');
    const invitedCompanyIds = Array.isArray(invitation?.client_ids) ? invitation.client_ids : [];
    const invitedPermissions = invitation?.permissions || {};

    const existingRows = await base44.asServiceRole.entities.User.filter({ email }, '-created_date', 10);
    let appUser = (existingRows || [])[0];
    if (!appUser) {
      appUser = await base44.asServiceRole.entities.User.create({
        role: desiredRole === 'admin' ? 'admin' : 'user',
        account_role: invitedAccountRole,
        company_ids: invitedCompanyIds,
        permissions: invitedPermissions,
        active: true,
      });
    } else {
      const next = {
        account_role: appUser.account_role || invitedAccountRole,
        company_ids: invitedCompanyIds.length ? invitedCompanyIds : (appUser.company_ids || []),
        permissions: Object.keys(invitedPermissions).length ? invitedPermissions : (appUser.permissions || {}),
        active: appUser.active !== false,
      };
      if (desiredRole === 'admin') next.role = 'admin';
      appUser = await base44.asServiceRole.entities.User.update(appUser.id, next);
    }

    const subscriptions = await base44.asServiceRole.entities.UserSubscription.filter({ user_id: appUser.id }, '-created_date', 10);
    const isAgencyOwner = authUser.role === 'admin' && invitedAccountRole === 'agency_owner';
    if (!subscriptions?.length) {
      const now = new Date();
      const hasClientMembership = invitation && Array.isArray(invitation.client_ids) && invitation.client_ids.length > 0;
      const trialEnds = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      await base44.asServiceRole.entities.UserSubscription.create({
        user_id: appUser.id,
        email,
        plan: isAgencyOwner
          ? 'lifetime'
          : hasClientMembership ? 'client_member' : 'trial',
        status: 'active',
        trial_started_at: isAgencyOwner ? null : (hasClientMembership ? null : now.toISOString()),
        trial_ends_at: isAgencyOwner ? null : (hasClientMembership ? null : trialEnds.toISOString()),
        client_id: hasClientMembership ? invitation.client_ids[0] : '',
        whatsapp_number: '5511951783049',
      });
    } else if (isAgencyOwner && subscriptions[0].plan !== 'lifetime') {
      await base44.asServiceRole.entities.UserSubscription.update(subscriptions[0].id, {
        plan: 'lifetime',
        status: 'active',
        trial_started_at: null,
        trial_ends_at: null,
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

    return Response.json({ success: true, user_id: appUser.id, role: appUser.role, account_role: appUser.account_role || invitedAccountRole, company_ids: appUser.company_ids || invitedCompanyIds, permissions: appUser.permissions || invitedPermissions, active: appUser.active !== false, invitation_status: invitation ? 'accepted' : 'not_found' });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}
