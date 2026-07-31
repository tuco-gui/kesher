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

function parseCatalog(schema: string, payload: any) {
  const definitions = payload?.definitions || payload?.components?.schemas || {};
  const tables = Object.keys(definitions)
    .filter((name) => !name.startsWith('_'))
    .sort();

  const structures = tables.map((name) => {
    const definition = definitions[name] || {};
    const properties = definition.properties || {};
    const required = new Set(definition.required || []);
    const columns = Object.keys(properties).sort().map((column) => ({
      name: column,
      type: properties[column]?.type || 'unknown',
      format: properties[column]?.format || null,
      required: required.has(column),
    }));
    return { name, schema, columns };
  });

  return { schema, table_count: tables.length, tables, structures };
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

    const catalogs = [];
    for (const schema of ['public', 'reviewflow']) {
      const headers: Record<string, string> = {
        apikey: serviceKey,
        Authorization: 'Bearer ' + serviceKey,
      };

      if (schema !== 'public') {
        headers['Accept-Profile'] = schema;
      }

      const response = await fetch(supabaseUrl + '/rest/v1/', {
        method: 'GET',
        headers,
      });

      const raw = await response.text();
      let payload: any = null;
      try {
        payload = raw ? JSON.parse(raw) : null;
      } catch {
        payload = null;
      }

      if (!response.ok) {
        catalogs.push({
          schema,
          accessible: false,
          upstream_status: response.status,
          error: schema === 'reviewflow'
            ? 'O schema reviewflow ainda não está exposto na Data API.'
            : 'O schema public foi rejeitado pela Data API.',
        });
        continue;
      }

      catalogs.push({
        accessible: true,
        upstream_status: response.status,
        ...parseCatalog(schema, payload),
      });
    }

    const accessibleCatalogs = catalogs.filter((catalog) => catalog.accessible);
    const allStructures = accessibleCatalogs.flatMap((catalog) => catalog.structures || []);

    return Response.json({
      success: accessibleCatalogs.length === catalogs.length,
      catalogs,
      table_count: allStructures.length,
      tables: allStructures.map((item) => item.schema + '.' + item.name),
      structures: allStructures,
      message: accessibleCatalogs.length === catalogs.length
        ? 'Catálogos public e reviewflow acessíveis.'
        : 'O catálogo public está acessível, mas o reviewflow ainda precisa ser exposto na Data API.',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || 'Erro desconhecido');
    return Response.json({
      success: false,
      code: 'SUPABASE_INVENTORY_ERROR',
      message: message.substring(0, 300),
    }, { status: 500 });
  }
}