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
  return (/^https?:\/\//i.test(value) ? value : 'https://' + value).replace(/\/+$/, '');
}

function compactCatalog(schema: string, payload: any) {
  const definitions = payload?.definitions || payload?.components?.schemas || {};
  return Object.keys(definitions)
    .filter((name) => !name.startsWith('_'))
    .sort()
    .map((name) => {
      const definition = definitions[name] || {};
      const properties = definition.properties || {};
      return {
        schema,
        table: name,
        columns: Object.keys(properties).sort().map((column) => ({
          name: column,
          type: properties[column]?.type || 'unknown',
          format: properties[column]?.format || null,
        })),
      };
    });
}

export default async function() {
  const baseUrl = normalizeUrl(getSecret('SUPABASE_URL'));
  const serviceKey = getSecret('SUPABASE_SERVICE_ROLE_KEY');

  if (!baseUrl || !serviceKey) {
    return Response.json({ success: false, code: 'SUPABASE_NOT_CONFIGURED' }, { status: 503 });
  }

  const catalogs = [];

  for (const schema of ['public', 'reviewflow']) {
    const headers: Record<string, string> = {
      apikey: serviceKey,
      Authorization: 'Bearer ' + serviceKey,
    };
    if (schema !== 'public') headers['Accept-Profile'] = schema;

    const response = await fetch(baseUrl + '/rest/v1/', { headers });
    const payload = response.ok ? await response.json() : null;

    catalogs.push({
      schema,
      accessible: response.ok,
      status: response.status,
      tables: response.ok ? compactCatalog(schema, payload) : [],
    });
  }

  return Response.json({ success: true, catalogs });
}
