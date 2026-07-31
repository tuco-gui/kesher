import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';

function getSecret(name: string): string {
  try {
    const value = secrets.get(name);
    return typeof value === 'string' ? value.trim() : '';
  } catch {
    return '';
  }
}

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rawSupabaseUrl = getSecret('SUPABASE_URL');
    const supabaseUrl = rawSupabaseUrl
      ? (/^https?:\/\//i.test(rawSupabaseUrl) ? rawSupabaseUrl : `https://${rawSupabaseUrl}`).replace(/\/+$/, '')
      : '';
    const serviceKey = getSecret('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !serviceKey) {
      return Response.json({
        success: false,
        code: 'SUPABASE_SECRETS_MISSING',
        missing: [
          ...(!supabaseUrl ? ['SUPABASE_URL'] : []),
          ...(!serviceKey ? ['SUPABASE_SERVICE_ROLE_KEY'] : []),
        ],
        message: 'Configure exatamente os secrets SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no Base44.',
      }, { status: 503 });
    }

    const response = await fetch(supabaseUrl + '/rest/v1/', {
      method: 'GET',
      headers: {
        apikey: serviceKey,
        Authorization: 'Bearer ' + serviceKey,
      },
    });

    return Response.json({
      success: response.ok,
      configured: true,
      upstream_status: response.status,
      message: response.ok
        ? 'Conexão com o Supabase estabelecida.'
        : 'O Supabase respondeu, mas rejeitou a requisição.',
    }, { status: response.ok ? 200 : 502 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || 'Erro desconhecido');
    return Response.json({
      success: false,
      code: 'SUPABASE_CONNECTION_ERROR',
      message: message.substring(0, 300),
    }, { status: 500 });
  }
}