// Shared authorization helper: returns the clients an authenticated user may access.
// Mirrors the access logic in getAccessibleWorkspace so every backend function that
// operates on a client_id or lists clients enforces the same trust boundary.

export async function getAccessibleClients(base44: any, authUser: any) {
  const email = String(authUser?.email || '').trim().toLowerCase();

  const [userRows, clients] = await Promise.all([
    base44.asServiceRole.entities.User.filter({ email }, '-created_date', 50),
    base44.asServiceRole.entities.Client.list('-created_date', 500),
  ]);

  const rows = (userRows || []).filter((row: any) => row.active !== false);
  const companyIds = [
    ...new Set(rows.flatMap((row: any) => (Array.isArray(row.company_ids) ? row.company_ids : []))),
  ];
  const appUser =
    rows.find((row: any) => Array.isArray(row.company_ids) && row.company_ids.length > 0) || rows[0] || null;
  const agencyAdmin =
    authUser?.role === 'admin' && (!appUser?.account_role || appUser.account_role === 'agency_owner');

  const accessibleClients = agencyAdmin
    ? clients || []
    : (clients || []).filter(
        (client: any) =>
          companyIds.includes(client.id) ||
          client.assigned_user_id === appUser?.id ||
          String(client.owner_email || '').trim().toLowerCase() === email
      );

  return { agencyAdmin, accessibleClients, appUser, companyIds };
}

export async function canAccessClient(base44: any, authUser: any, clientId: string) {
  const { accessibleClients } = await getAccessibleClients(base44, authUser);
  return accessibleClients.some((client: any) => client.id === clientId);
}