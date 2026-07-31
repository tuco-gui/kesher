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

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 80);
}

async function upsert(baseUrl: string, serviceKey: string, table: string, conflict: string, payload: Record<string, unknown>) {
  const response = await fetch(
    baseUrl + '/rest/v1/' + table + '?on_conflict=' + encodeURIComponent(conflict),
    {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: 'Bearer ' + serviceKey,
        'Content-Profile': 'reviewflow',
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify(payload),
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

    const clients = await base44.asServiceRole.entities.Client.list();
    const activeClients = (clients || []).filter((client) => client.status !== 'archived');

    const organization = await upsert(
      supabaseUrl,
      serviceKey,
      'organizations',
      'slug',
      {
        name: 'Figueira Marketing',
        slug: 'figueira-marketing',
        status: 'active',
        settings: {
          source: 'base44',
          synced_by: user.id,
        },
      },
    );

    if (!organization.response.ok || !Array.isArray(organization.data) || !organization.data[0]) {
      return Response.json({
        success: false,
        code: 'REVIEWFLOW_ORGANIZATION_SYNC_ERROR',
        upstream_status: organization.response.status,
        message: 'Não foi possível criar ou localizar a organização Figueira Marketing no Supabase.',
      }, { status: 502 });
    }

    const organizationRecord = organization.data[0];

    const owner = await upsert(
      supabaseUrl,
      serviceKey,
      'organization_users',
      'organization_id,base44_user_id',
      {
        organization_id: organizationRecord.id,
        base44_user_id: user.id,
        email: user.email || null,
        name: user.full_name || user.email || null,
        role: 'owner',
        active: true,
        permissions: { all: true },
      },
    );

    if (!owner.response.ok) {
      return Response.json({
        success: false,
        code: 'REVIEWFLOW_OWNER_SYNC_ERROR',
        upstream_status: owner.response.status,
        message: 'A organização foi criada, mas o usuário proprietário não foi sincronizado.',
      }, { status: 502 });
    }

    const syncedClients = [];
    for (const client of activeClients) {
      const clientSlug = slugify(client.name || client.id);
      const synced = await upsert(
        supabaseUrl,
        serviceKey,
        'clients',
        'organization_id,slug',
        {
          organization_id: organizationRecord.id,
          name: client.name,
          slug: clientSlug,
          status: 'active',
          settings: {
            source: 'base44',
            base44_client_id: client.id,
          },
        },
      );

      if (!synced.response.ok) {
        return Response.json({
          success: false,
          code: 'REVIEWFLOW_CLIENT_SYNC_ERROR',
          upstream_status: synced.response.status,
          message: 'A organização foi sincronizada, mas um cliente não pôde ser sincronizado.',
        }, { status: 502 });
      }

      syncedClients.push(Array.isArray(synced.data) ? synced.data[0] : synced.data);
    }

    return Response.json({
      success: true,
      message: 'Sincronização inicial concluída sem apagar dados do Base44.',
      organization: organizationRecord,
      owner: Array.isArray(owner.data) ? owner.data[0] : owner.data,
      clients: syncedClients,
      source_client_count: activeClients.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || 'Erro desconhecido');
    return Response.json({
      success: false,
      code: 'REVIEWFLOW_SYNC_ERROR',
      message: message.substring(0, 300),
    }, { status: 500 });
  }
}