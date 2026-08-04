import { createClientFromRequest } from "npm:@base44/sdk@0.8.41";

export default async function (req: Request) {
  const base44 = createClientFromRequest(req);
  const user = await base44.auth.me();
  if (!user?.email) return Response.json({ error: "Não autenticado" }, { status: 401 });
  if (user.role !== "admin") return Response.json({ error: "Apenas administradores" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const clientId = String(body?.client_id || "");
  const inboxId = String(body?.inbox_id || "");
  const inboxName = String(body?.name || "WhatsApp");
  if (!clientId || !inboxId) return Response.json({ error: "client_id e inbox_id obrigatórios" }, { status: 400 });

  const existing = await base44.asServiceRole.entities.Channel.filter({ client_id: clientId, channel_type: "whatsapp" });
  const match = (existing || []).find((c: any) => String(c?.config?.chatwoot_inbox_id) === inboxId);

  const payload = {
    client_id: clientId,
    channel_type: "whatsapp",
    channel_name: inboxName,
    status: "ativo",
    config: {
      chatwoot_inbox_id: inboxId,
      chatwoot_account_id: process.env.CHATWOOT_ACCOUNT_ID || "",
    },
    connected_at: new Date().toISOString(),
  };

  if (match) {
    await base44.asServiceRole.entities.Channel.update(match.id, payload);
    return Response.json({ success: true, channel_id: match.id, updated: true });
  }
  const created = await base44.asServiceRole.entities.Channel.create(payload);
  return Response.json({ success: true, channel_id: created.id });
}