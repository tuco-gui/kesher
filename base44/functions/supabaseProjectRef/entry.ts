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

function extractProjectRef(rawValue: string): string | null {
  if (!rawValue) return null;

  const normalized = /^https?:\/\//i.test(rawValue)
    ? rawValue
    : 'https://' + rawValue;

  try {
    const hostname = new URL(normalized).hostname.toLowerCase();
    const match = hostname.match(/^([a-z0-9-]+)\.supabase\.co$/);
    return match?.[1] || null;
  } catch {
    return null;
  }
}

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const projectRef = extractProjectRef(getSecret('SUPABASE_URL'));

    if (!projectRef) {
      return Response.json({
        success: false,
        code: 'SUPABASE_PROJECT_REF_NOT_IDENTIFIED',
        message: 'O project ref não pôde ser derivado do secret configurado.',
      }, { status: 422 });
    }

    return Response.json({
      success: true,
      project_ref: projectRef,
      message: 'Project ref identificado sem expor URL ou credenciais.',
    });
  } catch {
    return Response.json({
      success: false,
      code: 'SUPABASE_PROJECT_REF_ERROR',
      message: 'Não foi possível identificar o project ref.',
    }, { status: 500 });
  }
}
