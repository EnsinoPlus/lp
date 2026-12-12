import { createFileRoute } from "@tanstack/react-router";

// Webhook do Asaas -> evento Purchase na Conversions API do Meta.
// Cobre o que o checkout da LP não vê: assinatura feita dentro da plataforma (quem fez o
// teste grátis e assinou depois), links Asaas da /oferta e qualquer outra cobrança paga.
// O Meta casa a compra com o clique no anúncio pelo e-mail/telefone (com hash), os mesmos
// usados no cadastro do teste grátis.
//
// Configuração (Cloudflare, secrets): ASAAS_API_KEY, ASAAS_WEBHOOK_TOKEN,
// META_CONVERSIONS_API_TOKEN (e opcional META_PIXEL_ID / META_TEST_EVENT_CODE).
// No Asaas: Integrações -> Webhooks -> URL https://lp.ensinoplus.com.br/api/asaas-webhook,
// token de autenticação = ASAAS_WEBHOOK_TOKEN, eventos PAYMENT_CONFIRMED e PAYMENT_RECEIVED.

const ASAAS_API = "https://api.asaas.com/v3";
const PAGOS = new Set(["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"]);

type Pagamento = {
  id: string;
  customer?: string;
  value?: number;
  description?: string;
  billingType?: string;
  externalReference?: string | null;
  installment?: string | null;
  installmentNumber?: number | null;
  subscription?: string | null;
  confirmedDate?: string | null;
  paymentDate?: string | null;
  clientPaymentDate?: string | null;
};

async function env(name: string): Promise<string | undefined> {
  try {
    const v = process.env[name]?.trim();
    if (v) return v;
  } catch {
    // fora do Node
  }
  try {
    const mod = await import("cloudflare:workers");
    const v = (mod as { env?: Record<string, unknown> }).env?.[name];
    if (typeof v === "string" && v.trim()) return v.trim();
  } catch {
    // fora do Cloudflare
  }
}

async function sha256(value: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

function telefone(raw?: string | null): string | undefined {
  let d = (raw || "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d.length >= 12 ? d : undefined;
}

function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function asaas<T>(path: string, key: string): Promise<T | null> {
  const r = await fetch(`${ASAAS_API}${path}`, { headers: { access_token: key, "User-Agent": "lp-ensinoplus" } });
  return r.ok ? ((await r.json()) as T) : null;
}

async function processar(evento: string, p: Pagamento) {
  const [asaasKey, metaToken, pixelEnv, testCode] = await Promise.all([
    env("ASAAS_API_KEY"),
    env("META_CONVERSIONS_API_TOKEN"),
    env("META_PIXEL_ID"),
    env("META_TEST_EVENT_CODE"),
  ]);
  if (!PAGOS.has(evento)) return { enviado: false, motivo: "evento ignorado" };
  if (!metaToken) return { enviado: false, motivo: "META_CONVERSIONS_API_TOKEN ausente" };
  if (!asaasKey) return { enviado: false, motivo: "ASAAS_API_KEY ausente" };

  // Cartão parcelado: o Asaas cria uma cobrança por parcela. Conta a compra só na 1ª, com o total.
  let valor = Number(p.value) || 0;
  if (p.installment) {
    if ((p.installmentNumber ?? 1) !== 1) return { enviado: false, motivo: "parcela seguinte" };
    const parc = await asaas<{ value?: number; installmentCount?: number; paymentValue?: number }>(
      `/installments/${encodeURIComponent(p.installment)}`,
      asaasKey,
    );
    if (parc?.value) valor = Number(parc.value);
    else if (parc?.installmentCount && parc?.paymentValue) valor = parc.installmentCount * parc.paymentValue;
  }

  const cliente = p.customer
    ? await asaas<{ name?: string; email?: string; mobilePhone?: string; phone?: string; cpfCnpj?: string }>(
        `/customers/${encodeURIComponent(p.customer)}`,
        asaasKey,
      )
    : null;

  const userData: Record<string, unknown> = { country: [await sha256("br")] };
  const email = cliente?.email?.trim().toLowerCase();
  if (email) userData.em = [await sha256(email)];
  const tel = telefone(cliente?.mobilePhone) || telefone(cliente?.phone);
  if (tel) userData.ph = [await sha256(tel)];
  const partes = (cliente?.name || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (partes[0]) userData.fn = [await sha256(partes[0])];
  if (partes.length > 1) userData.ln = [await sha256(partes[partes.length - 1])];
  if (cliente?.cpfCnpj) userData.external_id = [await sha256(cliente.cpfCnpj.replace(/\D/g, ""))];

  const quando = Date.parse(p.confirmedDate || p.clientPaymentDate || p.paymentDate || "");
  const eventTime = Math.floor((Number.isNaN(quando) ? Date.now() : Math.min(quando + 12 * 3600e3, Date.now())) / 1000);

  // Mesmo event_id do checkout da LP (purchase_<cobrança>) quando a referência bate: o Meta deduplica.
  const ref = p.installment || p.externalReference || p.id;
  const resp = await fetch(`https://graph.facebook.com/v21.0/${pixelEnv || "984600751325289"}/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      data: [
        {
          event_name: "Purchase",
          event_time: eventTime,
          event_id: `purchase_${ref}`,
          action_source: "website",
          event_source_url: "https://lp.ensinoplus.com.br/calc-machine-connect",
          user_data: userData,
          custom_data: {
            value: Math.round(valor * 100) / 100,
            currency: "BRL",
            content_name: (p.description || "Ensino Plus").slice(0, 200),
            content_type: "product",
            order_id: ref,
          },
        },
      ],
      ...(testCode ? { test_event_code: testCode } : {}),
      access_token: metaToken,
    }),
  });
  if (!resp.ok) {
    console.error("[asaas-webhook] Meta", resp.status, (await resp.text()).slice(0, 300));
    return { enviado: false, motivo: `meta ${resp.status}` };
  }
  console.log("[asaas-webhook] Purchase enviado", p.id, valor);
  return { enviado: true };
}

export const Route = createFileRoute("/api/asaas-webhook")({
  server: {
    handlers: {
      // Diagnóstico: diz só o que está configurado (nunca os valores).
      GET: async () => {
        const [a, w, m] = await Promise.all([
          env("ASAAS_API_KEY"),
          env("ASAAS_WEBHOOK_TOKEN"),
          env("META_CONVERSIONS_API_TOKEN"),
        ]);
        return Response.json({ asaas_api_key: !!a, webhook_token: !!w, meta_token: !!m });
      },
      POST: async ({ request }) => {
        const esperado = await env("ASAAS_WEBHOOK_TOKEN");
        const recebido = request.headers.get("asaas-access-token") || "";
        if (!esperado || !iguais(recebido, esperado)) return new Response("unauthorized", { status: 401 });
        let corpo: { event?: string; payment?: Pagamento };
        try {
          corpo = await request.json();
        } catch {
          return new Response("bad request", { status: 400 });
        }
        if (!corpo.payment?.id) return Response.json({ ok: true, ignorado: true });
        // Responde 200 mesmo se o envio ao Meta falhar: o Asaas pausa a fila de webhooks após erros.
        try {
          const r = await processar(corpo.event || "", corpo.payment);
          return Response.json({ ok: true, ...r });
        } catch (e) {
          console.error("[asaas-webhook] erro", e);
          return Response.json({ ok: true, enviado: false, motivo: "erro interno" });
        }
      },
    },
  },
});
