import { useEffect, useMemo, useState } from "react";
import {
  listAcompanhamento,
  setAcompanhamento,
  type LeadCentral,
  type VendaAcompanhamento,
  type VendaStatus,
} from "@/lib/leads-central";

// Aba de vendas: quem passou por um checkout e não comprou, em ordem de prioridade,
// com o WhatsApp pronto para chamar e o acompanhamento salvo para toda a equipe.

const C = {
  ink: "#0F1F1A",
  paper: "#F3EFE6",
  signal: "#E8552B",
  muted: "#5C6B64",
  line: "#d9d3c4",
  ok: "#1b7a46",
  zap: "#1EBE5A",
};

type Prioridade = "cobranca" | "pagamento" | "teste" | "preencheu";

const PRIORIDADE: Record<Prioridade, { txt: string; ajuda: string; cor: string; ordem: number }> = {
  cobranca: { txt: "Gerou cobrança e não pagou", ajuda: "Mais perto de comprar. Chame primeiro.", cor: C.signal, ordem: 1 },
  pagamento: { txt: "Foi para o pagamento", ajuda: "Clicou para pagar e não confirmou.", cor: "#c2410c", ordem: 2 },
  teste: { txt: "Fez o teste grátis", ajuda: "Criou conta para testar. Ajude a usar e ofereça a assinatura.", cor: "#2563eb", ordem: 3 },
  preencheu: { txt: "Preencheu e parou", ajuda: "Deixou os dados no checkout e saiu.", cor: "#b7791f", ordem: 4 },
};

const STATUS: Record<VendaStatus, { txt: string; cor: string }> = {
  novo: { txt: "A chamar", cor: C.signal },
  chamei: { txt: "Chamei", cor: "#2563eb" },
  respondeu: { txt: "Respondeu", cor: "#7c3aed" },
  comprou: { txt: "Comprou", cor: C.ok },
  sem_interesse: { txt: "Sem interesse", cor: C.muted },
};
const FILTROS: (VendaStatus | "todos")[] = ["novo", "chamei", "respondeu", "comprou", "sem_interesse", "todos"];

type Pessoa = {
  chave: string;
  nome: string;
  email: string | null;
  telefone: string | null;
  oferta: string | null;
  valor: number | null;
  pagina: string;
  quando: string;
  prioridade: Prioridade;
  origem: string | null;
};

const soDigitos = (s: string | null) => (s || "").replace(/\D/g, "");
// Telefone comparável: últimos 11 dígitos (com ou sem 55 na frente).
const telChave = (s: string | null) => soDigitos(s).slice(-11);
const emailChave = (s: string | null) => (s || "").trim().toLowerCase();
const chaveDe = (r: LeadCentral) => emailChave(r.email) || telChave(r.telefone) || "";
// Cadastros de teste da equipe não entram na lista de vendas.
const ehTeste = (r: LeadCentral) =>
  /(@example\.|\.invalid$|^teste@)/i.test(r.email || "") || /\bteste\b/i.test(r.nome || "");
// "Mensal"/"Anual" sozinhos não dizem o produto.
const nomeOferta = (r: LeadCentral) =>
  r.pagina.startsWith("Calc Machine") && /^(mensal|anual)$/i.test((r.oferta || "").trim())
    ? `Calc Machine Connect · ${r.oferta}`
    : r.oferta;
const DIAS_RECENTE = 30;

function prioridadeDe(r: LeadCentral): Prioridade | null {
  if (r.etapa === "cobranca" || r.etapa === "expirou") return "cobranca";
  if (r.etapa === "enviou") return "pagamento";
  if (/teste/i.test(r.oferta || "")) return "teste";
  if (r.etapa === "preencheu") return "preencheu";
  return null;
}

function haQuanto(s: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(s).getTime()) / 60000));
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

const primeiroNome = (n: string) => (n || "").trim().split(/\s+/)[0] || "";
const brl = (v: number | null) =>
  v ? Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "";

function mensagem(p: Pessoa, quem: string) {
  const oi = `Oi${primeiroNome(p.nome) ? `, ${primeiroNome(p.nome)}` : ""}! Tudo bem? ${quem ? `Aqui é ${quem}, da Ensino Plus.` : "Aqui é da Ensino Plus."}`;
  const produto = p.oferta && !/teste/i.test(p.oferta) ? p.oferta : "Calc Machine Connect";
  if (p.prioridade === "cobranca")
    return `${oi} Vi que você gerou o pagamento do ${produto}, mas ele ainda não foi concluído. Posso te ajudar a finalizar ou tirar alguma dúvida?`;
  if (p.prioridade === "pagamento")
    return `${oi} Vi que você começou a assinatura do ${produto} e não chegou a concluir o pagamento. Ficou alguma dúvida? Posso te ajudar por aqui.`;
  if (p.prioridade === "teste")
    return `${oi} Vi que você criou sua conta para testar o Calc Machine Connect. Conseguiu ativar o teste e fazer o primeiro cálculo? Se quiser, te ajudo agora.`;
  return `${oi} Vi que você se interessou pelo ${produto} e começou a assinatura. Ficou alguma dúvida que eu possa responder?`;
}

function linkZap(tel: string | null, texto: string) {
  const d = soDigitos(tel);
  if (d.length < 10) return null;
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}?text=${encodeURIComponent(texto)}`;
}

const btn: React.CSSProperties = { padding: "8px 14px", border: `1px solid ${C.line}`, borderRadius: 10, background: "#fff", cursor: "pointer", font: "inherit" };

export function VendasPainel({ rows, email, senha }: { rows: LeadCentral[]; email: string; senha: string }) {
  const [acomp, setAcomp] = useState<Record<string, VendaAcompanhamento>>({});
  const [filtro, setFiltro] = useState<VendaStatus | "todos">("novo");
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState("");
  const [antigos, setAntigos] = useState(false);

  // Nome de quem está chamando, para a mensagem ("Aqui é a Talita"). O login genérico não assina.
  const local = email.split("@")[0].replace(/[._-].*/, "");
  const quem = /^(adm|admin|contato|vendas)$/i.test(local) || !local ? "" : local[0].toUpperCase() + local.slice(1);

  useEffect(() => {
    let vivo = true;
    void listAcompanhamento(email, senha).then((l) => {
      if (vivo && l) setAcomp(Object.fromEntries(l.map((a) => [a.chave, a])));
    });
    return () => {
      vivo = false;
    };
  }, [email, senha, rows]);

  const pessoas = useMemo(() => {
    // Mesma pessoa = mesmo e-mail OU mesmo telefone.
    const idDe = new Map<string, number>();
    const grupos: LeadCentral[][] = [];
    for (const r of rows) {
      const ids = [emailChave(r.email) && `e:${emailChave(r.email)}`, telChave(r.telefone).length >= 10 && `t:${telChave(r.telefone)}`].filter(Boolean) as string[];
      if (!ids.length) continue;
      let g = ids.map((i) => idDe.get(i)).find((x) => x !== undefined);
      if (g === undefined) {
        g = grupos.length;
        grupos.push([]);
      }
      grupos[g].push(r);
      ids.forEach((i) => idDe.set(i, g!));
    }
    const lista: Pessoa[] = [];
    for (const g of grupos) {
      if (g.some((r) => r.etapa === "pagou") || g.some(ehTeste)) continue;
      const cands = g
        .filter((r) => r.pagina !== "CCT" && prioridadeDe(r))
        .sort((x, y) => PRIORIDADE[prioridadeDe(x)!].ordem - PRIORIDADE[prioridadeDe(y)!].ordem || (x.quando < y.quando ? 1 : -1));
      const r = cands[0];
      if (!r) continue;
      const recente = g.reduce((m, x) => (x.quando > m ? x.quando : m), r.quando);
      lista.push({
        chave: chaveDe(r),
        nome: r.nome || g.find((x) => x.nome)?.nome || "",
        email: r.email || g.find((x) => x.email)?.email || null,
        telefone: r.telefone || g.find((x) => x.telefone)?.telefone || null,
        oferta: nomeOferta(r),
        valor: r.valor,
        pagina: r.pagina,
        quando: recente,
        prioridade: prioridadeDe(r)!,
        origem: r.utm_source,
      });
    }
    return lista.sort(
      (a, b) => PRIORIDADE[a.prioridade].ordem - PRIORIDADE[b.prioridade].ordem || (a.quando < b.quando ? 1 : -1),
    );
  }, [rows]);

  const limite = Date.now() - DIAS_RECENTE * 86400000;
  const qtdAntigos = pessoas.filter((p) => new Date(p.quando).getTime() < limite).length;
  const noPeriodo = antigos ? pessoas : pessoas.filter((p) => new Date(p.quando).getTime() >= limite);

  const statusDe = (p: Pessoa): VendaStatus => acomp[p.chave]?.status || "novo";
  const contagem = (s: VendaStatus | "todos") => (s === "todos" ? noPeriodo.length : noPeriodo.filter((p) => statusDe(p) === s).length);

  const visiveis = noPeriodo.filter((p) => {
    if (filtro !== "todos" && statusDe(p) !== filtro) return false;
    const b = busca.trim().toLowerCase();
    return !b || [p.nome, p.email, p.telefone, p.oferta].some((v) => (v || "").toLowerCase().includes(b));
  });

  const marcar = async (p: Pessoa, status: VendaStatus, nota?: string) => {
    const antes = acomp[p.chave];
    setAcomp((a) => ({ ...a, [p.chave]: { chave: p.chave, status, nota: nota ?? antes?.nota ?? null, por: email, updated_at: new Date().toISOString() } }));
    const ok = await setAcompanhamento(email, senha, p.chave, status, nota);
    if (!ok) {
      setErro("Não foi possível salvar. Confira a internet e tente de novo.");
      setAcomp((a) => {
        const n = { ...a };
        if (antes) n[p.chave] = antes;
        else delete n[p.chave];
        return n;
      });
    } else setErro("");
  };

  const grupos = (Object.keys(PRIORIDADE) as Prioridade[])
    .map((k) => ({ k, lista: visiveis.filter((p) => p.prioridade === k) }))
    .filter((g) => g.lista.length);

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <style>{VENDAS_CSS}</style>
      <div style={{ background: C.ink, color: "#fff", borderRadius: 16, padding: "18px 20px" }}>
        <div style={{ fontSize: "1.25rem", fontWeight: 800 }}>
          {contagem("novo")} {contagem("novo") === 1 ? "pessoa para chamar" : "pessoas para chamar"}
        </div>
        <div style={{ opacity: 0.8, fontSize: ".92rem", marginTop: 2 }}>
          Passaram pelo checkout e não compraram. Quem pagou sai da lista sozinho. Comece pelo topo.
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {FILTROS.map((s) => {
          const ativo = filtro === s;
          return (
            <button key={s} onClick={() => setFiltro(s)} style={{ ...btn, borderRadius: 999, fontWeight: 600, background: ativo ? C.ink : "#fff", color: ativo ? "#fff" : C.ink }}>
              {s === "todos" ? "Todos" : STATUS[s].txt} ({contagem(s)})
            </button>
          );
        })}
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar nome, e-mail ou telefone"
          aria-label="Buscar"
          style={{ ...btn, cursor: "text", marginLeft: "auto", minWidth: 220, flex: "1 1 220px", maxWidth: 320 }}
        />
      </div>
      {qtdAntigos > 0 && (
        <label style={{ display: "flex", gap: 8, alignItems: "center", color: C.muted, fontSize: ".9rem", cursor: "pointer" }}>
          <input type="checkbox" checked={antigos} onChange={(e) => setAntigos(e.target.checked)} />
          Mostrar também {qtdAntigos} {qtdAntigos === 1 ? "lead" : "leads"} com mais de {DIAS_RECENTE} dias
        </label>
      )}
      {erro && <p role="alert" style={{ color: "#c0361a", fontWeight: 700, margin: 0 }}>{erro}</p>}

      {grupos.length === 0 && (
        <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 22, color: C.muted }}>
          {filtro === "novo" ? "Ninguém esperando contato agora. Bom trabalho!" : "Ninguém neste filtro."}
        </div>
      )}

      {grupos.map((g) => (
        <section key={g.k} style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
            <h2 style={{ margin: 0, fontSize: "1.05rem", display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ width: 10, height: 10, borderRadius: 99, background: PRIORIDADE[g.k].cor, display: "inline-block" }} />
              {PRIORIDADE[g.k].txt} ({g.lista.length})
            </h2>
            <span style={{ color: C.muted, fontSize: ".86rem" }}>{PRIORIDADE[g.k].ajuda}</span>
          </div>
          {g.lista.map((p) => {
            const st = statusDe(p);
            const zap = linkZap(p.telefone, mensagem(p, quem));
            const a = acomp[p.chave];
            return (
              <article key={p.chave} className="vd-card" style={{ background: "#fff", border: `1px solid ${C.line}`, borderLeft: `4px solid ${PRIORIDADE[p.prioridade].cor}`, borderRadius: 14, padding: 16, display: "grid", gap: 10 }}>
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
                  <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: "1.05rem" }}>{p.nome || "Sem nome"}</div>
                    <div style={{ color: C.muted, fontSize: ".9rem", overflowWrap: "anywhere" }}>
                      {[p.telefone, p.email].filter(Boolean).join(" · ") || "Sem contato"}
                    </div>
                    <div style={{ fontSize: ".9rem", marginTop: 4 }}>
                      <strong>{p.oferta || p.pagina}</strong>
                      {p.valor ? ` · ${brl(p.valor)}` : ""} · <span style={{ color: C.muted }}>{haQuanto(p.quando)}{p.origem ? ` · veio de ${p.origem}` : ""}</span>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span style={{ color: STATUS[st].cor, fontWeight: 700, fontSize: ".85rem" }}>{STATUS[st].txt}</span>
                    {zap ? (
                      <a
                        href={zap}
                        target="_blank"
                        rel="noreferrer"
                        className="vd-zap"
                        onClick={() => st === "novo" && void marcar(p, "chamei")}
                        style={{ background: C.zap, color: "#fff", fontWeight: 800, borderRadius: 10, padding: "10px 16px", textDecoration: "none", whiteSpace: "nowrap" }}
                      >
                        Chamar no WhatsApp
                      </a>
                    ) : p.email ? (
                      <a href={`mailto:${p.email}`} style={{ ...btn, textDecoration: "none", color: C.ink, fontWeight: 700 }}>Enviar e-mail</a>
                    ) : null}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  {(["chamei", "respondeu", "comprou", "sem_interesse"] as VendaStatus[]).map((s) => (
                    <button
                      key={s}
                      onClick={() => void marcar(p, st === s ? "novo" : s)}
                      aria-pressed={st === s}
                      style={{ ...btn, padding: "6px 12px", fontSize: ".85rem", borderColor: st === s ? STATUS[s].cor : C.line, background: st === s ? STATUS[s].cor : "#fff", color: st === s ? "#fff" : C.ink, fontWeight: 600 }}
                    >
                      {STATUS[s].txt}
                    </button>
                  ))}
                  <input
                    key={a?.nota ?? ""}
                    defaultValue={a?.nota ?? ""}
                    placeholder="Anotação (ex.: retornar sexta)"
                    aria-label={`Anotação sobre ${p.nome || "o lead"}`}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v !== (a?.nota ?? "")) void marcar(p, st, v);
                    }}
                    style={{ ...btn, cursor: "text", padding: "6px 12px", fontSize: ".85rem", flex: "1 1 200px" }}
                  />
                  {a?.por && st !== "novo" && (
                    <span style={{ color: C.muted, fontSize: ".78rem" }}>
                      {a.por.split("@")[0]} · {haQuanto(a.updated_at)}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      ))}
    </div>
  );
}

const VENDAS_CSS = `
.vd-card { animation: vdEntra .3s cubic-bezier(.2,.8,.2,1); }
.vd-zap { transition: transform .12s, filter .2s; }
.vd-zap:hover { filter: brightness(1.05); }
.vd-zap:active { transform: translateY(1px); }
@keyframes vdEntra { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .vd-card, .vd-zap { animation: none; transition: none; } }
`;
