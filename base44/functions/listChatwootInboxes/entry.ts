import { createClientFromRequest } from "npm:@base44/sdk@0.8.41";

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const authUser = await base44.auth.me();
    if (!authUser?.email) return Response.json({ error: "Não autenticado" }, { status: 401 });
    if (authUser.role !== "admin") return Response.json({ error: "Apenas administradores" }, { status: 403 });

    const chatwootUrl = (process.env.CHATWOOT_URL || "").replace(/\/$/, "");
    const token = process.env.CHATWOOT_API_TOKEN || "";
    const accountId = process.env.CHATWOOT_ACCOUNT_ID || "";
    if (!chatwootUrl || !token || !accountId) {
      return Response.json({ error: "Chatwoot não configurado (CHATWOOT_URL/CHATWOOT_API_TOKEN/CHATWOOT_ACCOUNT_ID)" }, { status: 500 });
    }

    const r = await fetch(`${chatwootUrl}/api/v1/accounts/${accountId}/inboxes`, {
      headers: { api_access_token: token },
    });
    const text = await r.text();
    if (!r.ok) {
      return Response.json({ error: `Chatwoot ${r.status}`, detail: text.slice(0, 400) }, { status: 502 });
    }
    let data: any;
    try { data = JSON.parse(text); } catch { return Response.json({ error: "Resposta não é JSON", detail: text.slice(0, 200) }, { status: 502 }); }
    const list = Array.isArray(data?.payload) ? data.payload : Array.isArray(data?.data) ? data.data : [];
    return Response.json({
      success: true,
      count: list.length,
      inboxes: list.map((i: any) => ({
        id: i.id,
        name: i.name,
        channel_type: i.channel_type,
        channel_id: i.channel_id,
        greeting_enabled: i.greeting_enabled,
        working_hours_enabled: i.working_hours_enabled,
        out_of_office_message: i.out_of_office_message,
      })),
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Erro ao listar inboxes" }, { status: 500 });
  }
}