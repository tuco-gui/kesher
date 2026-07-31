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

function normalizeUrl(value: string): string {
  if (!value) return '';
  const withProtocol = /^https?:\/\//i.test(value) ? value : 'https://' + value;
  return withProtocol.replace(/\/+$/, '');
}

async function readTable(baseUrl: string, serviceKey: string, table: string, select: string) {
  const response = await fetch(
    baseUrl + '/rest/v1/' + table + '?select=' + encodeURIComponent(select) + '&order=name.asc',
    {
      method: 'GET',
      headers: {
        apikey: serviceKey,
        Authorization: 'Bearer ' + serviceKey,
        'Accept-Profile': 'reviewflow',
      },
    },
  );

  const raw = await response.text();
  let data: any = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }

  return { response, data };
}

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabaseUrl = normalizeUrl(getSecret('SUPABASE_URL'));
    const serviceKey = getSecret('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !serviceKey) {
      return Response.json({
        success: false,
        code: 'SUPABASE_SECRETS_MISSING',
        message: 'Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nos secrets do Base44.',
      }, { status: 503 });
    }

    const organizations = await readTable(
      supabaseUrl,
      serviceKey,
      'organizations',
      'id,name,slug,status',
    );

    if (!organizations.response.ok) {
      return Response.json({
        success: false,
        code: 'REVIEWFLOW_READ_ERROR',
        upstream_status: organizations.response.status,
        message: 'O schema reviewflow está exposto, mas a leitura de organizations falhou.',
      }, { status: 502 });
    }

    const clients = await readTable(
      supabaseUrl,
      serviceKey,
      'clients',
      'id,organization_id,name,slug,status',
    );

    if (!clients.response.ok) {
      return Response.json({
        success: false,
        code: 'REVIEWFLOW_CLIENT_READ_ERROR',
        upstream_status: clients.response.status,
        message: 'A leitura de organizations funcionou, mas a leitura de clients falhou.',
      }, { status: 502 });
    }

    return Response.json({
      success: true,
      schema: 'reviewflow',
      organizations: Array.isArray(organizations.data) ? organizations.data : [],
      clients: Array.isArray(clients.data) ? clients.data : [],
      message: 'Ponte Base44-Supabase validada com leitura de organizações e clientes.',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || 'Erro desconhecido');
    return Response.json({
      success: false,
      code: 'REVIEWFLOW_BRIDGE_ERROR',
      message: message.substring(0, 300),
    }, { status: 500 });
  }
}