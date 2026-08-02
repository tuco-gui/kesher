import { secrets } from 'base44:runtime';

function getSecret(name: string): string {
  try {
    const value = secrets.get(name);
    return typeof value === 'string' ? value.trim() : '';
  } catch {
    return '';
  }
}

function identifyDeployment(rawValue: string) {
  if (!rawValue) return null;

  const normalized = /^https?:\/\//i.test(rawValue)
    ? rawValue
    : 'https://' + rawValue;

  try {
    const hostname = new URL(normalized).hostname.toLowerCase();
    const cloudMatch = hostname.match(/^([a-z0-9-]+)\.supabase\.co$/);

    return {
      deployment_type: cloudMatch ? 'supabase_cloud' : 'custom_host',
      project_ref: cloudMatch?.[1] || null,
      hostname,
    };
  } catch {
    return null;
  }
}

export default async function() {
  const deployment = identifyDeployment(getSecret('SUPABASE_URL'));

  if (!deployment) {
    return Response.json({
      success: false,
      code: 'SUPABASE_DEPLOYMENT_NOT_IDENTIFIED',
    }, { status: 422 });
  }

  return Response.json({
    success: true,
    ...deployment,
  });
}
