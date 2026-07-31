import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { client_id, integration_id } = body;
    if (!client_id) return Response.json({ error: 'client_id is required' }, { status: 400 });

    const integrations = await base44.asServiceRole.entities.Integration.filter({ client_id, integration_type: 'zernio' });
    const zernio = integration_id
      ? integrations.find((integration) => integration.id === integration_id)
      : integrations[0];
    if (!zernio) return Response.json({ error: 'Nenhuma integração Zernio encontrada' }, { status: 404 });

    const creds = zernio.credentials || {};
    const apiToken = creds.api_token;
    const accountId = creds.account_id;
    if (!apiToken) return Response.json({ error: 'Token da API Zernio não configurado na integração' }, { status: 400 });

    const apiBase = 'https://zernio.com/api';
    const authHeaders = { Authorization: `Bearer ${apiToken}` };
    let accounts = [];

    if (accountId) {
      accounts = [{ id: accountId }];
    } else {
      const accountsResponse = await fetch(`${apiBase}/v1/accounts`, { headers: authHeaders });
      const accountsRaw = await accountsResponse.text();
      let accountsData;
      try { accountsData = accountsRaw ? JSON.parse(accountsRaw) : null; } catch { accountsData = null; }

      if (!accountsResponse.ok) {
        return Response.json({
          error: `Erro ao buscar contas Zernio: HTTP ${accountsResponse.status}`,
          detail: accountsRaw.substring(0, 300),
        }, { status: accountsResponse.status });
      }

      accounts = Array.isArray(accountsData)
        ? accountsData
        : (accountsData?.accounts || accountsData?.data || accountsData?.items || []);
    }

    const locations = [];
    for (const account of accounts) {
      const resolvedAccountId = account.id || account._id || account.account_id || account.accountId;
      if (!resolvedAccountId) continue;

      const locationsResponse = await fetch(
        `${apiBase}/v1/accounts/${encodeURIComponent(resolvedAccountId)}/gmb-locations?limit=500`,
        { headers: authHeaders },
      );
      const locationsRaw = await locationsResponse.text();
      let locationsData;
      try { locationsData = locationsRaw ? JSON.parse(locationsRaw) : null; } catch { locationsData = null; }

      if (!locationsResponse.ok) {
        return Response.json({
          error: `Erro ao buscar locations da conta ${resolvedAccountId}: HTTP ${locationsResponse.status}`,
          detail: locationsRaw.substring(0, 300),
        }, { status: locationsResponse.status });
      }

      const raw = Array.isArray(locationsData)
        ? locationsData
        : (locationsData?.locations || locationsData?.data || locationsData?.items || []);

      for (const loc of raw) {
        const locationId = loc.id || loc.location_id || loc.place_id;
        if (!locationId) continue;
        locations.push({
          account_id: resolvedAccountId,
          account_name: account.name || account.account_name || account.display_name || '',
          display_name: loc.name || loc.display_name || loc.location_name || '',
          location_id: locationId,
          location_name: loc.name || loc.location_name || '',
          address: loc.address || loc.formatted_address || '',
        });
      }
    }

    return Response.json({ locations, account_count: accounts.length });
  } catch (error) {
    return Response.json({
      error: error instanceof Error ? error.message : String(error || 'Erro desconhecido'),
    }, { status: 500 });
  }
}