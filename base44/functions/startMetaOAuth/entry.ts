import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

const encoder = new TextEncoder();
async function signState(payload: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return btoa(String.fromCharCode(...new Uint8Array(signature))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
function base64Url(value: string) { return btoa(value).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''); }
export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const authUser = await base44.auth.me();
    if (!authUser?.email) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json();
    const client_id = body?.client_id;
    if (!client_id) return Response.json({ error: 'client_id é obrigatório' }, { status: 400 });
    const email = String(authUser.email).trim().toLowerCase();
    const client = await base44.asServiceRole.entities.Client.get(client_id);
    if (!client) return Response.json({ error: 'Empresa não encontrada' }, { status: 404 });
    const users = await base44.asServiceRole.entities.User.filter({ email }, '-created_date', 20);
    const appUser = (users || []).find((row: any) => row.active !== false);
    const agencyAdmin = authUser.role === 'admin' && (!appUser?.account_role || appUser.account_role === 'agency_owner');
    const companyAdmin = appUser?.account_role === 'company_admin' && Array.isArray(appUser.company_ids) && appUser.company_ids.includes(client_id);
    const owner = String(client.owner_email || '').trim().toLowerCase() === email;
    if (!agencyAdmin && !companyAdmin && !owner && !appUser?.permissions?.edit) return Response.json({ error: 'Sem permissão para conectar a Meta nesta empresa' }, { status: 403 });
    const metaAppId = Deno.env.get('META_APP_ID');
    const metaAppSecret = Deno.env.get('META_APP_SECRET');
    const redirectUri = Deno.env.get('META_REDIRECT_URI');
    const stateSecret = Deno.env.get('META_STATE_SECRET') || metaAppSecret;
    const missingSecrets = [
      !metaAppId ? 'META_APP_ID' : null,
      !metaAppSecret ? 'META_APP_SECRET' : null,
      !redirectUri ? 'META_REDIRECT_URI' : null,
      !stateSecret ? 'META_STATE_SECRET (ou META_APP_SECRET)' : null,
    ].filter(Boolean);
    if (missingSecrets.length) return Response.json({ error: 'Integração Meta ainda não configurada no servidor', missing_secrets: missingSecrets }, { status: 503 });
    const graphVersion = Deno.env.get('META_GRAPH_VERSION') || 'v23.0';
    const scopes = Deno.env.get('META_OAUTH_SCOPES') || 'pages_show_list,pages_read_engagement,pages_read_user_content,pages_manage_posts,pages_manage_engagement,pages_manage_metadata,pages_messaging,instagram_basic,instagram_manage_comments,instagram_manage_messages';
    const payload = JSON.stringify({ client_id, email, exp: Date.now() + 10 * 60 * 1000, nonce: crypto.randomUUID() });
    const state = base64Url(payload) + '.' + await signState(payload, stateSecret);
    const params = new URLSearchParams({ client_id: metaAppId, redirect_uri: redirectUri, state, response_type: 'code', scope: scopes });
    return Response.json({ success: true, authorization_url: 'https://www.facebook.com/' + graphVersion + '/dialog/oauth?' + params.toString(), redirect_uri: redirectUri, scopes: scopes.split(',').map((s) => s.trim()).filter(Boolean) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}