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

export default async function() {
  const baseUrl = normalizeUrl(getSecret('SUPABASE_URL'));
  const serviceKey = getSecret('SUPABASE_SERVICE_ROLE_KEY');
  if (!baseUrl || !serviceKey) return Response.json({ success: false }, { status: 503 });

  const catalogs = [];
  for (const schema of ['public', 'reviewflow']) {
    const headers: Record<string, string> = {
      apikey: serviceKey,
      Authorization: 'Bearer ' + serviceKey,
    };
    if (schema !== 'public') headers['Accept-Profile'] = schema;
    const response = await fetch(baseUrl + '/rest/v1/', { headers });
    const payload = response.ok ? await response.json() : {};
    const paths = Object.keys(payload?.paths || {});
      .filter((path) => path.startsWith('/rpc/'))
      .sort();
    catalogs.push({ schema, status: response.status, rpc_paths: paths });
  }

  return Response.json({ success: true, catalogs });
}
