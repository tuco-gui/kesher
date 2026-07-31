import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { type, zernio_api_token, evolution_api_key, phone_number } = body;

    if (type === 'zernio') {
      if (!zernio_api_token) return Response.json({ success: false, error: 'Token não informado' }, { status: 400 });
      try {
        const resp = await fetch('https://zernio.com/api/v1/accounts', {
          headers: { Authorization: `Bearer ${zernio_api_token}` },
        });
        const detail = await resp.text();
        return Response.json({
          success: resp.ok,
          status: resp.status,
          message: resp.ok ? 'Conexão bem-sucedida! Token válido.' : `Falha na conexão: HTTP ${resp.status}`,
          detail: resp.ok ? undefined : detail.substring(0, 300),
        });
      } catch (e) {
        return Response.json({ success: false, error: e.message });
      }
    }

    if (type === 'evolution') {
      if (!evolution_api_key) return Response.json({ success: false, error: 'API key não informada' }, { status: 400 });

      const businesses = await base44.asServiceRole.entities.BusinessProfile.list(null, 200);
      const biz = businesses.find(b => b.evolution_api_url && b.evolution_instance_name);
      if (!biz) return Response.json({ success: false, error: 'Nenhum negócio com Evolution API configurada' });

      const apiUrl = (biz.evolution_api_url || '').replace(/\/+$/, '');
      const instance = biz.evolution_instance_name;

      if (phone_number) {
        const cleanNumber = String(phone_number).replace(/\D/g, '');
        const url = `${apiUrl}/message/sendText/${instance}`;
        const resp = await fetch(url, {
          method: 'POST',
          headers: { apikey: evolution_api_key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ number: cleanNumber, text: '✅ Teste Evolution API - Review Auto-Reply Manager' }),
        });
        return Response.json({
          success: resp.ok,
          status: resp.status,
          message: resp.ok ? `Mensagem de teste enviada para ${cleanNumber}` : `Falha: HTTP ${resp.status}`,
        });
      } else {
        const url = `${apiUrl}/instance/fetchInstances`;
        const resp = await fetch(url, { headers: { apikey: evolution_api_key } });
        return Response.json({
          success: resp.ok,
          status: resp.status,
          message: resp.ok ? 'API key válida!' : `Falha: HTTP ${resp.status}`,
        });
      }
    }

    return Response.json({ error: 'Tipo inválido' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}