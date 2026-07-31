import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const authUser = await base44.auth.me();
    if (!authUser) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const email = String(authUser.email || '').trim().toLowerCase();
    if (!email) return Response.json({ error: 'Usuário autenticado sem email' }, { status: 400 });

    const [invitations, existingRows] = await Promise.all([
      base44.asServiceRole.entities.UserInvitation.filter({ email }, '-created_date', 50),
      base44.asServiceRole.entities.User.filter({ email }, '-created_date', 50),
    ]);

    const allInvitations = invitations || [];
    const activeInvitations = allInvitations.filter((item: any) => item.status === 'pending' || item.status === 'accepted');
    const invitation = activeInvitations.find((item: any) => Array.isArray(item.client_ids) && item.client_ids.length > 0)
      || activeInvitations[0]
      || allInvitations[0]
      || null;

    const rows = existingRows || [];
    const activeRows = rows.filter((row: any) => row.active !== false);
    if (rows.length > 0 && activeRows.length === 0) {
      return Response.json({ error: 'Usuário desativado' }, { status: 403 });
    }

    const existingCompanyIds = activeRows.flatMap((row: any) => Array.isArray(row.company_ids) ? row.company_ids : []);
    const invitationCompanyIds = activeInvitations.flatMap((item: any) => Array.isArray(item.client_ids) ? item.client_ids : []);
    const companyIds = [...new Set([...existingCompanyIds, ...invitationCompanyIds])];

    const appUser = [...activeRows].sort((a: any, b: any) => {
      const aCount = Array.isArray(a.company_ids) ? a.company_ids.length : 0;
      const bCount = Array.isArray(b.company_ids) ? b.company_ids.length : 0;
      return bCount - aCount;
    })[0] || null;

    const invitedPermissions = activeInvitations.reduce((acc: any, item: any) => ({
      ...acc,
      ...(item.permissions && typeof item.permissions === 'object' ? item.permissions : {}),
    }), {});
    const existingPermissions = activeRows.reduce((acc: any, item: any) => ({
      ...acc,
      ...(item.permissions && typeof item.permissions === 'object' ? item.permissions : {}),
    }), {});

    const hasAgencyInvitation = activeInvitations.some((item: any) => item.account_role === 'agency_owner');
    const desiredRole = activeInvitations.some((item: any) => item.role === 'admin') || authUser.role === 'admin' ? 'admin' : 'user';
    const accountRole = hasAgencyInvitation || (authUser.role === 'admin' && companyIds.length === 0)
      ? 'agency_owner'
      : (activeInvitations.some((item: any) => item.account_role === 'company_admin') || activeRows.some((row: any) => row.account_role === 'company_admin') ? 'company_admin' : 'operator');

    const next = {
      role: desiredRole,
      account_role: appUser?.account_role === 'agency_owner' ? 'agency_owner' : accountRole,
      company_ids: companyIds,
      permissions: { ...existingPermissions, ...invitedPermissions },
      active: appUser?.active !== false,
    };

    const ensuredUser = appUser
      ? await base44.asServiceRole.entities.User.update(appUser.id, next)
      : await base44.asServiceRole.entities.User.create(next);

    const subscriptions = await base44.asServiceRole.entities.UserSubscription.filter({ user_id: ensuredUser.id }, '-created_date', 10);
    const isAgencyOwner = authUser.role === 'admin' && ensuredUser.account_role === 'agency_owner';
    const hasClientMembership = companyIds.length > 0;

    if (!subscriptions?.length) {
      const now = new Date();
      const trialEnds = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      await base44.asServiceRole.entities.UserSubscription.create({
        user_id: ensuredUser.id,
        email,
        plan: isAgencyOwner ? 'lifetime' : (hasClientMembership ? 'client_member' : 'trial'),
        status: 'active',
        trial_started_at: isAgencyOwner || hasClientMembership ? null : now.toISOString(),
        trial_ends_at: isAgencyOwner || hasClientMembership ? null : trialEnds.toISOString(),
        client_id: hasClientMembership ? companyIds[0] : '',
        whatsapp_number: '5511951783049',
      });
    } else if (isAgencyOwner) {
      await base44.asServiceRole.entities.UserSubscription.update(subscriptions[0].id, {
        plan: 'lifetime',
        status: 'active',
        trial_started_at: null,
        trial_ends_at: null,
      });
    }

    for (const clientId of companyIds) {
      await base44.asServiceRole.entities.Client.update(clientId, { assigned_user_id: ensuredUser.id });
    }
    for (const item of activeInvitations.filter((row: any) => row.status === 'pending')) {
      await base44.asServiceRole.entities.UserInvitation.update(item.id, {
        status: 'accepted',
        accepted_user_id: ensuredUser.id,
      });
    }

    return Response.json({
      success: true,
      user_id: ensuredUser.id,
      role: ensuredUser.role,
      account_role: ensuredUser.account_role,
      company_ids: ensuredUser.company_ids || [],
      permissions: ensuredUser.permissions || {},
      active: ensuredUser.active !== false,
      invitation_status: invitation ? 'accepted' : 'not_found',
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}
