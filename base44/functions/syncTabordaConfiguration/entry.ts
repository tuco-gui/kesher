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
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').substring(0, 80);
}

function queryParam(name: string, value: string): string {
  return encodeURIComponent(name) + '=eq.' + encodeURIComponent(value);
}

async function request(baseUrl: string, serviceKey: string, path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('apikey', serviceKey);
  headers.set('Authorization', 'Bearer ' + serviceKey);
  headers.set('Content-Profile', 'reviewflow');
  headers.set('Accept-Profile', 'reviewflow');
  const response = await fetch(baseUrl + '/rest/v1/' + path, { ...options, headers });
  const raw = await response.text();
  let data: any = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  return { response, data };
}

async function findOne(baseUrl: string, serviceKey: string, table: string, filter: string) {
  return request(baseUrl, serviceKey, table + '?select=*&' + filter + '&limit=1');
}

async function create(baseUrl: string, serviceKey: string, table: string, payload: Record<string, unknown>, conflict?: string) {
  const path = table + (conflict ? '?on_conflict=' + encodeURIComponent(conflict) : '');
  return request(baseUrl, serviceKey, path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: JSON.stringify(payload),
  });
}

function integrationStatus(value: string) {
  return value === 'conectado' || value === 'active' ? 'active' : 'inactive';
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

    const base44Clients = await base44.asServiceRole.entities.Client.list();
    const base44Client = (base44Clients || []).find((item) => item.status !== 'archived');
    if (!base44Client) {
      return Response.json({
        success: false,
        code: 'BASE44_CLIENT_NOT_FOUND',
        message: 'Nenhum cliente ativo foi encontrado no Base44.',
      }, { status: 404 });
    }

    const profiles = await base44.asServiceRole.entities.BusinessProfile.filter({ client_id: base44Client.id });
    const profile = profiles?.[0] || null;
    const channels = await base44.asServiceRole.entities.Channel.filter({ client_id: base44Client.id });
    const integrations = await base44.asServiceRole.entities.Integration.filter({ client_id: base44Client.id });
    const automations = await base44.asServiceRole.entities.Automation.filter({ client_id: base44Client.id });

    const organizationResult = await findOne(
      supabaseUrl,
      serviceKey,
      'organizations',
      queryParam('slug', 'figueira-marketing'),
    );
    const organization = organizationResult.data?.[0];

    if (!organizationResult.response.ok || !organization) {
      return Response.json({
        success: false,
        code: 'REVIEWFLOW_ORGANIZATION_NOT_FOUND',
        message: 'A organização Figueira Marketing precisa ser sincronizada antes.',
      }, { status: 409 });
    }

    const clientResult = await findOne(
      supabaseUrl,
      serviceKey,
      'clients',
      queryParam('settings->>base44_client_id', base44Client.id),
    );
    const reviewflowClient = clientResult.data?.[0];

    if (!clientResult.response.ok || !reviewflowClient) {
      return Response.json({
        success: false,
        code: 'REVIEWFLOW_CLIENT_NOT_FOUND',
        message: 'O cliente do Base44 ainda não foi localizado no schema reviewflow.',
      }, { status: 409 });
    }

    const synced = {
      channel: null as any,
      integrations: [] as any[],
      automations: [] as any[],
      templates: [] as any[],
      secrets_migrated: false,
    };

    for (const channel of channels || []) {
      const existing = await findOne(
        supabaseUrl,
        serviceKey,
        'channels',
        queryParam('metadata->>base44_channel_id', channel.id),
      );
      if (existing.data?.[0]) {
        synced.channel = existing.data[0];
        continue;
      }

      const config = channel.config || {};
      const created = await create(supabaseUrl, serviceKey, 'channels', {
        organization_id: organization.id,
        client_id: reviewflowClient.id,
        platform: channel.channel_type === 'google_business' ? 'google_business' : channel.channel_type,
        external_account_id: config.google_location_id || null,
        display_name: channel.channel_name || base44Client.name,
        status: channel.status === 'ativo' ? 'connected' : 'pending',
        metadata: {
          source: 'base44',
          base44_channel_id: channel.id,
          zernio_account_id: config.zernio_account_id || null,
        },
      });
      if (!created.response.ok) {
        return Response.json({
          success: false,
          code: 'REVIEWFLOW_CHANNEL_SYNC_ERROR',
          upstream_status: created.response.status,
          message: 'Falha ao sincronizar o canal do Google.',
        }, { status: 502 });
      }
      synced.channel = created.data?.[0] || created.data;
    }

    for (const integration of integrations || []) {
      const existing = await findOne(
        supabaseUrl,
        serviceKey,
        'integrations',
        queryParam('config->>base44_integration_id', integration.id),
      );
      if (existing.data?.[0]) {
        synced.integrations.push(existing.data[0]);
        continue;
      }

      const credentials = integration.credentials || {};
      const safeConfig: Record<string, unknown> = {
        source: 'base44',
        base44_integration_id: integration.id,
        secret_status: 'pending_migration',
      };

      if (integration.integration_type === 'evolution') {
        safeConfig.api_url = credentials.api_url || null;
        safeConfig.instance_name = credentials.instance_name || null;
      }

      const created = await create(supabaseUrl, serviceKey, 'integrations', {
        organization_id: organization.id,
        client_id: reviewflowClient.id,
        provider: integration.integration_type === 'zernio' ? 'zernio' : 'evolution',
        status: integrationStatus(integration.status),
        secret_ref: null,
        config: safeConfig,
      });
      if (!created.response.ok) {
        return Response.json({
          success: false,
          code: 'REVIEWFLOW_INTEGRATION_SYNC_ERROR',
          upstream_status: created.response.status,
          message: 'Falha ao sincronizar uma integração sem copiar secrets.',
        }, { status: 502 });
      }
      synced.integrations.push(created.data?.[0] || created.data);
    }

    for (const automation of automations || []) {
      const existing = await findOne(
        supabaseUrl,
        serviceKey,
        'automations',
        queryParam('settings->>base44_automation_id', automation.id),
      );

      let automationRecord = existing.data?.[0] || null;
      if (!automationRecord) {
        const config = automation.config || {};
        const isNotification = automation.automation_type === 'review_notification';
        const mode = config.mode === 'ia' ? 'ai' : 'template';
        const created = await create(supabaseUrl, serviceKey, 'automations', {
          organization_id: organization.id,
          client_id: reviewflowClient.id,
          channel_id: synced.channel?.id || null,
          automation_type: isNotification ? 'notification' : 'review_reply',
          mode,
          active: automation.status === 'ativa',
          daily_limit: isNotification ? 30 : 30,
          notification_daily_limit: isNotification ? 10 : 10,
          settings: {
            source: 'base44',
            base44_automation_id: automation.id,
            base44_automation_type: automation.automation_type,
            response_tone: config.response_tone || profile?.response_tone || null,
            notification_numbers: config.notification_numbers || [],
          },
        });
        if (!created.response.ok) {
          return Response.json({
            success: false,
            code: 'REVIEWFLOW_AUTOMATION_SYNC_ERROR',
            upstream_status: created.response.status,
            message: 'Falha ao sincronizar uma automação.',
          }, { status: 502 });
        }
        automationRecord = created.data?.[0] || created.data;
      }
      synced.automations.push(automationRecord);

      if (automation.automation_type !== 'auto_reply_review' || !profile || !automationRecord?.id) {
        continue;
      }

      const templateGroups = [
        { sentiment: 'positive', values: profile.positive_templates || [] },
        { sentiment: 'negative', values: profile.negative_templates || [] },
      ];

      for (const group of templateGroups) {
        for (let index = 0; index < group.values.length && index < 5; index++) {
          const existingTemplate = await findOne(
            supabaseUrl,
            serviceKey,
            'review_templates',
            'automation_id=eq.' + encodeURIComponent(automationRecord.id) +
              '&sentiment=eq.' + group.sentiment +
              '&position=eq.' + String(index + 1),
          );

          if (existingTemplate.data?.[0]) {
            synced.templates.push(existingTemplate.data[0]);
            continue;
          }

          const createdTemplate = await create(
            supabaseUrl,
            serviceKey,
            'review_templates',
            {
              automation_id: automationRecord.id,
              sentiment: group.sentiment,
              body: group.values[index],
              position: index + 1,
              active: true,
            },
            'automation_id,sentiment,position',
          );

          if (!createdTemplate.response.ok) {
            return Response.json({
              success: false,
              code: 'REVIEWFLOW_TEMPLATE_SYNC_ERROR',
              upstream_status: createdTemplate.response.status,
              message: 'Falha ao sincronizar uma mensagem de resposta.',
            }, { status: 502 });
          }
          synced.templates.push(createdTemplate.data?.[0] || createdTemplate.data);
        }
      }
    }

    return Response.json({
      success: true,
      message: 'Canal, integrações, automações e templates sincronizados sem copiar secrets.',
      base44_client: { id: base44Client.id, name: base44Client.name },
      reviewflow_client: { id: reviewflowClient.id, name: reviewflowClient.name },
      synced,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || 'Erro desconhecido');
    return Response.json({
      success: false,
      code: 'REVIEWFLOW_CONFIGURATION_SYNC_ERROR',
      message: message.substring(0, 300),
    }, { status: 500 });
  }
}