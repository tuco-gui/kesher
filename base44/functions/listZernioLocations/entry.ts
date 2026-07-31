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

    let resp;
    if (accountId) {
      resp = await fetch(`https://api.zernio.com.br/v1/accounts/${accountId}/locations`, {
        headers: { Authorization: `Bearer ${apiToken}` },
      });
    } else {
      resp = await fetch('https://api.zernio.com.br/v1/locations', {
        headers: { Authorization: `Bearer ${apiToken}` },
      });
    }

    if (!resp.ok) {
      const detail = await resp.text();
      return Response.json({
        error: `Erro ao buscar locations: HTTP ${resp.status}`,
        detail: detail.substring(0, 300),
      }, { status: resp.status });
    }

    const data = await resp.json();
    const raw = Array.isArray(data) ? data : (data.locations || data.data || data.items || []);

    const locations = raw.map(loc => ({
      account_id: accountId || loc.account_id || loc.accountId || '',
      display_name: loc.display_name || loc.name || loc.location_name || '',
      location_id: loc.location_id || loc.id || loc.place_id || '',
      location_name: loc.location_name || loc.name || '',
      address: loc.address || loc.formatted_address || '',
    })).filter(l => l.location_id);

    return Response.json({ locations });
  } catch (error) {
    return Response.json({
      error: error instanceof Error ? error.message : String(error || 'Erro desconhecido'),
    }, { status: 500 });
  }
}