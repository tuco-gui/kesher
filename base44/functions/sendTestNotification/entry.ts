import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { business_id } = body;
    if (!business_id) return Response.json({ error: 'business_id is required' }, { status: 400 });

    const business = await base44.entities.BusinessProfile.get(business_id);
    if (!business) return Response.json({ error: 'Business not found' }, { status: 404 });

    const numbers = (business.notification_numbers || []).filter(n => n && n.trim());
    if (!numbers.length) {
      return Response.json({
        success: false,
        error: 'Nenhum número de notificação configurado',
        sent_count: 0,
        results: [],
      });
    }

    const apiUrl = (business.evolution_api_url || '').replace(/\/+$/, '');
    let parsedUrl;
    try { parsedUrl = new URL(apiUrl); } catch { parsedUrl = null; }
    const allowedHosts = new Set(['evo.figueiramarketing.com.br', 'evolution.figueiramarketing.com.br']);
    if (!parsedUrl || parsedUrl.protocol !== 'https:' || !allowedHosts.has(parsedUrl.hostname.toLowerCase())) {
      return Response.json({ error: 'URL da Evolution não autorizada' }, { status: 400 });
    }
    const instance = business.evolution_instance_name;
    if (!apiUrl || !instance) {
      return Response.json({
        success: false,
        error: 'Evolution API URL e nome da instância são obrigatórios',
        sent_count: 0,
        results: [],
      });
    }

    const apiKey = secrets.get('EVOLUTION_API_KEY');
    const url = `${apiUrl}/message/sendText/${instance}`;
    const text = '✅ Teste de notificação - Review Auto-Reply Manager configurado com sucesso!';

    const results = [];
    for (const number of numbers) {
      const cleanNumber = String(number).replace(/\D/g, '');
      if (!cleanNumber) {
        results.push({ number, success: false, error: 'Número inválido' });
        continue;
      }
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: {
            apikey: apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ number: cleanNumber, text }),
        });
        let detail = '';
        try { detail = await resp.text(); } catch (e) {}
        results.push({
          number: cleanNumber,
          success: resp.ok,
          status: resp.status,
          detail: detail ? detail.substring(0, 200) : '',
        });
      } catch (e) {
        results.push({ number: cleanNumber, success: false, error: e.message });
      }
    }

    const sentCount = results.filter(r => r.success).length;
    return Response.json({ success: sentCount > 0, sent_count: sentCount, results });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}