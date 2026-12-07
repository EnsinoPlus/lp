/**
 * Tabela de valores vigente (Ensino Plus) para os planos do sistema de Assinaturas.
 * Se o preço cadastrado nas Assinaturas não bater com a tabela, o plano não é vendido
 * pelo checkout /calc-machine-connect/assinar: a pessoa vai para /oferta, que cobra o valor
 * da tabela pelos links do Asaas. Quando o time corrigir o preço nas Assinaturas, o plano
 * volta sozinho para o checkout automático.
 */
export const TABELA_ASSINATURAS: Record<
  string,
  { pix: number; card: number; parcelas: number; oferta: string }
> = {
  "10": { pix: 1450, card: 1450, parcelas: 10, oferta: "combo-anual" }, // Connect + CCT anual
  "9": { pix: 147, card: 147, parcelas: 1, oferta: "combo-mensal" }, // Connect + CCT mensal
  "7": { pix: 970, card: 997, parcelas: 10, oferta: "connect-anual" }, // Connect anual
};

type PlanoApi = { id: number | string; prices: Record<string, number> };

/** true = preço das Assinaturas igual à tabela (ou plano fora da tabela). */
export function precoConfere(p: PlanoApi): boolean {
  const t = TABELA_ASSINATURAS[String(p.id)];
  if (!t) return true;
  const pix = p.prices.pix_recorrente ?? p.prices.pix;
  const card = p.prices.card;
  const igual = (a: number | undefined, b: number) => a == null || Math.abs(Number(a) - b) < 0.01;
  return igual(pix, t.pix) && igual(card, t.card);
}

/** Link da /oferta com o plano equivalente já marcado, mantendo os parâmetros da URL atual. */
export function linkOferta(planoId: number | string, search = ""): string {
  const t = TABELA_ASSINATURAS[String(planoId)];
  const q = new URLSearchParams(search);
  q.delete("plano");
  if (t) q.set("plano", t.oferta);
  const s = q.toString();
  return `/oferta${s ? `?${s}` : ""}`;
}
