import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

// Conversions API (servidor) para os eventos do funil de vendas.
// Cada evento sai também pelo Pixel no navegador com o MESMO event_id: o Meta deduplica
// e fica com o que chegar, então bloqueador de anúncio ou iOS não derrubam a medição.

const EVENTOS = [
  "PageView",
  "ViewContent",
  "Lead",
  "InitiateCheckout",
  "AddPaymentInfo",
  "Purchase",
  "Contact",
  "CompleteRegistration",
  "StartTrial",
] as const;

const ASSINATURAS = "https://assinaturas.ensinoplus.com.br/api/public/mcp";

const inputSchema = z.object({
  eventName: z.enum(EVENTOS),
  eventId: z.string().min(8).max(120),
  eventSourceUrl: z.string().url().max(2000),
  customData: z
    .object({
      value: z.number().nonnegative().optional(),
      currency: z.string().length(3).optional(),
      content_name: z.string().max(200).optional(),
      content_category: z.string().max(100).optional(),
      content_ids: z.array(z.string().max(60)).max(10).optional(),
      content_type: z.string().max(30).optional(),
      predicted_ltv: z.number().nonnegative().optional(),
      status: z.string().max(40).optional(),
    })
    .optional(),
  user: z
    .object({
      email: z.string().max(200).optional(),
      phone: z.string().max(40).optional(),
      name: z.string().max(200).optional(),
      externalId: z.string().max(120).optional(),
      fbp: z.string().max(200).optional(),
      fbc: z.string().max(400).optional(),
    })
    .optional(),
  // Purchase só é aceito com a cobrança confirmada como paga na API de Assinaturas.
  chargeId: z.string().max(120).optional(),
});

async function readRuntimeEnv(name: string): Promise<string | undefined> {
  try {
    const value = process.env[name]?.trim();
    if (value) return value;
  } catch {
    // Fora do Node.
  }
  try {
    const mod = await import("cloudflare:workers");
    const value = (mod as { env?: Record<string, unknown> }).env?.[name];
    if (typeof value === "string" && value.trim()) return value.trim();
  } catch {
    // Fora do Cloudflare.
  }
}

async function sha256(value: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

function normalizarTelefone(raw: string): string | undefined {
  let d = raw.replace(/\D/g, "");
  if (!d) return undefined;
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d.length >= 12 ? d : undefined;
}

function semAcento(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

function cabecalho(nome: string): string | undefined {
  try {
    return getRequestHeader(nome) || undefined;
  } catch {
    return undefined;
  }
}

async function pagamentoConfirmado(chargeId: string, email: string): Promise<boolean> {
  try {
    const r = await fetch(
      `${ASSINATURAS}/charge/${encodeURIComponent(chargeId)}?userEmail=${encodeURIComponent(email)}`,
    );
    if (!r.ok) return false;
    const d = (await r.json()) as { status?: string };
    return d.status === "paid";
  } catch {
    return false;
  }
}

/** Envia um evento do funil pela Conversions API. O token nunca vai ao navegador. */
export const sendMetaEvent = createServerFn({ method: "POST" })
  .inputValidator(inputSchema)
  .handler(async ({ data }) => {
    const [pixelId, accessToken, testCode] = await Promise.all([
      readRuntimeEnv("META_PIXEL_ID"),
      readRuntimeEnv("META_CONVERSIONS_API_TOKEN"),
      readRuntimeEnv("META_TEST_EVENT_CODE"),
    ]);
    const pixel = pixelId || "984600751325289";
    if (!accessToken) return { ok: false as const, reason: "not_configured" as const };

    const u = data.user ?? {};
    const email = u.email?.trim().toLowerCase();
    if (data.eventName === "Purchase") {
      if (!data.chargeId || !email || !(await pagamentoConfirmado(data.chargeId, email))) {
        return { ok: false as const, reason: "purchase_not_confirmed" as const };
      }
    }

    const userData: Record<string, unknown> = { country: [await sha256("br")] };
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) userData.em = [await sha256(email)];
    const tel = u.phone ? normalizarTelefone(u.phone) : undefined;
    if (tel) userData.ph = [await sha256(tel)];
    if (u.name) {
      const partes = semAcento(u.name).split(/\s+/).filter(Boolean);
      if (partes[0]) userData.fn = [await sha256(partes[0])];
      if (partes.length > 1) userData.ln = [await sha256(partes[partes.length - 1])];
    }
    if (u.externalId) userData.external_id = [await sha256(u.externalId)];
    if (u.fbp) userData.fbp = u.fbp;
    if (u.fbc) userData.fbc = u.fbc;
    const ip =
      cabecalho("cf-connecting-ip") || cabecalho("x-forwarded-for")?.split(",")[0]?.trim();
    if (ip) userData.client_ip_address = ip;
    const ua = cabecalho("user-agent");
    if (ua) userData.client_user_agent = ua;

    try {
      const response = await fetch(`https://graph.facebook.com/v21.0/${pixel}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: [
            {
              event_name: data.eventName,
              event_time: Math.floor(Date.now() / 1000),
              event_id: data.eventId,
              action_source: "website",
              event_source_url: data.eventSourceUrl,
              user_data: userData,
              ...(data.customData ? { custom_data: data.customData } : {}),
            },
          ],
          ...(testCode ? { test_event_code: testCode } : {}),
          access_token: accessToken,
        }),
      });
      if (!response.ok) {
        console.error("[meta-capi]", data.eventName, response.status, (await response.text()).slice(0, 300));
        return { ok: false as const, reason: "meta_error" as const, status: response.status };
      }
      return { ok: true as const };
    } catch (error) {
      console.error("[meta-capi] falha de rede", data.eventName, error);
      return { ok: false as const, reason: "network_error" as const };
    }
  });

/** Diagnóstico: diz só SE o token está configurado (nunca o valor). */
export const metaCapiStatus = createServerFn({ method: "GET" }).handler(async () => {
  const [pixelId, token, testCode] = await Promise.all([
    readRuntimeEnv("META_PIXEL_ID"),
    readRuntimeEnv("META_CONVERSIONS_API_TOKEN"),
    readRuntimeEnv("META_TEST_EVENT_CODE"),
  ]);
  return { pixel: pixelId || "984600751325289 (padrão)", token: !!token, modoTeste: !!testCode };
});
