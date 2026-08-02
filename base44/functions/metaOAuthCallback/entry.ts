import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
function decodeBase64Url(value: string) { const padded = value.replaceAll('-', '+').replaceAll('_', '/') + '==='.slice((value.length + 3) % 4); return atob(padded); }
async function verifyState(payload: string, signature: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const normalized = signature.replaceAll('-', '+').replaceAll('_', '/');
  const bytes = Uint8Array.from(atob(normalized), (char) => char.charCodeAt(0));
  return crypto.subtle.verify('HMAC', key, bytes, new TextEncoder().encode(payload));
}
function redirectUrl(baseUrl: string, clientId: string, status: string, message = '') {
  const url = new URL(baseUrl);
  url.pathname = '/client/' + encodeURIComponent(clientId) + '/';
  url.searchParams.set('meta', status);
  if (message) url.searchParams.set('message', message);
  return url.toString();
}
function oauthResultHtml(targetUrl: string, status: string, clientId: string, message = '') {
  const target = JSON.stringify(targetUrl);
  const appUrl = JSON.stringify(Deno.env.get('META_APP_URL') || targetUrl);
  const clientIdJson = JSON.stringify(clientId);
  const statusJson = JSON.stringify(status);
  const messageJson = JSON.stringify(message);
  return new Response(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Conexão Meta</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#222;text-align:center}p{margin-bottom:16px}button{padding:10px 16px;border:0;border-radius:8px;background:#111;color:#fff;cursor:pointer}a{display:inline-block;margin-top:12px;color:#444}.hint{font-size:12px;color:#888;margin-top:8px}</style></head><body><p>Conexão processada. Esta janela será fechada automaticamente.</p><button id="close">Fechar janela</button><a href=${target}>Voltar ao Kesher</a><p class="hint">Se a janela não fechar, clique no botão acima ou retorne ao Kesher pelo link.</p><script>
  var appUrl = ${appUrl};
  var result = { source: 'kesher-meta-oauth', clientId: ${clientIdJson}, status: ${statusJson}, message: ${messageJson} };
  try {
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(result, appUrl);
    }
  } catch (e) {}
  function finish() {
    try { window.close(); } catch (e) {}
    setTimeout(function() { try { window.close(); } catch (e) {} }, 100);
    setTimeout(function() { try { window.close(); } catch (e) {} }, 500);
  }
  document.getElementById('close').addEventListener('click', finish);
  window.addEventListener('load', function() { setTimeout(finish, 300); });
</script></body></html>`, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }
  });
}
export default async function(req: Request) {
  const requestUrl = new URL(req.url);
  const error = requestUrl.searchParams.get('error');
  const errorDescription = requestUrl.searchParams.get('error_description') || error || '';
  const state = requestUrl.searchParams.get('state') || '';
  const code = requestUrl.searchParams.get('code') || '';
  const appUrl = Deno.env.get('META_APP_URL') || requestUrl.origin;
  if (!state) return new Response('Estado OAuth ausente', { status: 400 });
  let clientId = '';
  try {
    const parts = state.split('.');
    const payloadText = decodeBase64Url(parts[0]);
    const stateSecret = Deno.env.get('META_STATE_SECRET') || Deno.env.get('META_APP_SECRET');
    const metaAppId = Deno.env.get('META_APP_ID');
    const appSecret = Deno.env.get('META_APP_SECRET');
    const redirectUri = Deno.env.get('META_REDIRECT_URI');
    if (!stateSecret || !metaAppId || !appSecret || !redirectUri) throw new Error('Segredos Meta incompletos');
    if (!parts[1] || !(await verifyState(payloadText, parts[1], stateSecret))) throw new Error('Estado OAuth inválido');
    const stateData = JSON.parse(payloadText);
    clientId = stateData.client_id || '';
    if (!clientId || !stateData.email || Number(stateData.exp) < Date.now()) throw new Error('Estado OAuth expirado');
    if (error || !code) return oauthResultHtml(redirectUrl(appUrl, clientId, 'cancelled', errorDescription || 'A autorização foi cancelada.'), 'cancelled', clientId, errorDescription || 'A autorização foi cancelada.');
    const graphVersion = Deno.env.get('META_GRAPH_VERSION') || 'v23.0';
    const tokenParams = new URLSearchParams({ client_id: metaAppId, client_secret: appSecret, redirect_uri: redirectUri, code });
    const shortResponse = await fetch('https://graph.facebook.com/' + graphVersion + '/oauth/access_token?' + tokenParams.toString());
    const shortData = await shortResponse.json();
    if (!shortResponse.ok || !shortData.access_token) throw new Error(shortData.error?.message || 'Falha ao trocar código OAuth');
    const longParams = new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: metaAppId, client_secret: appSecret, fb_exchange_token: shortData.access_token });
    const longResponse = await fetch('https://graph.facebook.com/' + graphVersion + '/oauth/access_token?' + longParams.toString());
    const longData = await longResponse.json();
    const accessToken = longData.access_token || shortData.access_token;
    if (!accessToken) throw new Error('Meta não retornou token de acesso');
    const base44 = createClientFromRequest(req);
    const integrations = await base44.asServiceRole.entities.Integration.filter({ client_id: clientId, integration_type: 'meta' });
    const current = integrations?.[0];
    const credentials = { ...(current?.credentials || {}), meta_user_access_token: accessToken, connected_at: new Date().toISOString(), graph_version: graphVersion, connected_email: stateData.email };
    if (current) await base44.asServiceRole.entities.Integration.update(current.id, { credentials, status: 'conectado' });
    else await base44.asServiceRole.entities.Integration.create({ client_id: clientId, integration_type: 'meta', credentials, status: 'conectado' });
    return oauthResultHtml(redirectUrl(appUrl, clientId, 'connected'), 'connected', clientId, 'Conexão Meta concluída com sucesso.');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || 'Erro OAuth');
    if (clientId) return oauthResultHtml(redirectUrl(appUrl, clientId, 'error', message), 'error', clientId, message);
    return new Response('Falha na conexão Meta: ' + message, { status: 400 });
  }
}