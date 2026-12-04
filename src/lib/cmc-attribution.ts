/**
 * Origem da visita no funil do Calc Machine Connect (anúncio do Meta, UTMs etc.).
 * Quem clica no anúncio e volta depois sem os parâmetros na URL continua com a origem certa.
 * A URL atual, quando traz algum parâmetro, substitui a anterior inteira: origens não se misturam.
 */

import { normalizeOriginCode } from "@/lib/signup-origin";

const STORAGE_KEY = "cmc_atribuicao";
const VALIDADE_MS = 30 * 24 * 60 * 60 * 1000;

const ehParametroDeOrigem = (k: string) =>
  /^(utm_.+|fbclid|gclid|placement|ad|origem|src)$/i.test(k);

/**
 * Venda de afiliado: o link traz ?origem=CODIGO (ou src=). Sem UTM própria, a visita vira
 * utm_source=afiliado e utm_medium=CODIGO, e entra na aba Afiliados do dashboard.
 * Link no padrão completo: ?utm_source=afiliado&utm_medium=CODIGO&utm_campaign=PRODUTO&origem=CODIGO
 */
function marcarAfiliado(d: Record<string, string>): Record<string, string> {
  const bruto = d.origem || d.src;
  if (!bruto) return d;
  const codigo = normalizeOriginCode(bruto);
  if (!codigo) return d;
  const out: Record<string, string> = { ...d, origem: codigo };
  delete out.src;
  if (!out.utm_source) out.utm_source = "afiliado";
  if (out.utm_source === "afiliado" && !out.utm_medium) out.utm_medium = codigo;
  return out;
}

export function cmcAtribuicao(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const daUrl: Record<string, string> = {};
  new URLSearchParams(window.location.search).forEach((v, k) => {
    if (v && ehParametroDeOrigem(k)) daUrl[k.toLowerCase()] = v.slice(0, 500);
  });
  try {
    if (Object.keys(daUrl).length) {
      const dados = marcarAfiliado(daUrl);
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ em: Date.now(), dados }));
      return dados;
    }
    const salvo = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") as {
      em?: number;
      dados?: Record<string, string>;
    } | null;
    if (salvo?.dados && Date.now() - (salvo.em || 0) < VALIDADE_MS) return salvo.dados;
  } catch {
    // sem localStorage: fica só com a URL
  }
  return marcarAfiliado(daUrl);
}
