import { useMemo, useState } from "react";
import { produtoDe } from "@/components/LeadsCentral";
import type { LeadCentral } from "@/lib/leads-central";
import { normalizeOriginCode } from "@/lib/signup-origin";

// Aba Afiliados do dashboard: vendas que vieram de links de afiliado.
// Padrão do link: ?utm_source=afiliado&utm_medium=CODIGO&utm_campaign=PRODUTO&origem=CODIGO
// Links antigos só com ?origem=CODIGO também entram: o rastreador converte para o mesmo padrão.
// O "origem" continua indo para a Suite/Assinaturas, que usam o código no relatório de comissões.

const C = {
  ink: "#0F1F1A",
  paper: "#F3EFE6",
  signal: "#E8552B",
  muted: "#5C6B64",
  line: "#d9d3c4",
  ok: "#1b7a46",
};
const card: React.CSSProperties = {
  background: "#fff",
  border: `1px solid ${C.line}`,
  borderRadius: 14,
  padding: 18,
};
const th: React.CSSProperties = {
  textAlign: "left",
  padding: "8px 10px",
  fontSize: ".8rem",
  color: C.muted,
  fontWeight: 700,
  borderBottom: `1px solid ${C.line}`,
  whiteSpace: "nowrap",
};
const td: React.CSSProperties = {
  padding: "8px 10px",
  borderBottom: `1px solid ${C.line}`,
  fontSize: ".9rem",
  verticalAlign: "top",
};
const input: React.CSSProperties = {
  padding: "10px 12px",
  border: `1px solid ${C.line}`,
  borderRadius: 10,
  font: "inherit",
  background: "#fff",
  minWidth: 0,
};

const PRODUTOS: { slug: string; nome: string }[] = [
  { slug: "oferta", nome: "Oferta geral (Connect + CCT, Connect, CCT)" },
  { slug: "calc-machine-connect", nome: "Calc Machine Connect" },
  { slug: "promocreditos", nome: "Promo Créditos" },
  { slug: "livro-pjecalc-vicelmo", nome: "Livro PJe-Calc (Vicelmo)" },
  { slug: "ebook-pjecalc-suiteplus", nome: "Ebook PJe-Calc Suite Plus" },
  { slug: "ebook-pjecalc-2026", nome: "Ebook PJe-Calc 2026 (Hotmart)" },
  { slug: "cct", nome: "CCT" },
  { slug: "calc-machine", nome: "Calc Machine" },
  { slug: "ponto-magico", nome: "Ponto Mágico" },
  { slug: "chat-cct", nome: "Chat CCT" },
  { slug: "contracheque-transparente", nome: "Contracheque Transparente" },
  { slug: "extrator-de-ausencias", nome: "Extrator de Ausências" },
  { slug: "fgts-facil", nome: "FGTS Fácil" },
  { slug: "impugnador", nome: "Impugnador" },
];

function linkDeAfiliado(codigo: string, slug: string): string {
  const c = normalizeOriginCode(codigo);
  const q = new URLSearchParams({
    utm_source: "afiliado",
    utm_medium: c,
    utm_campaign: slug,
    origem: c,
  });
  return `https://lp.ensinoplus.com.br/${slug}?${q.toString()}`;
}

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (a: number, b: number) =>
  b > 0 ? `${((a / b) * 100).toFixed(1).replace(".", ",")}%` : "—";
const fmtData = (s: string) => {
  try {
    return new Date(s).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  } catch {
    return s;
  }
};

const ehAfiliado = (r: LeadCentral) => (r.utm_source || "").trim().toLowerCase() === "afiliado";
const codigoDe = (r: LeadCentral) => (r.utm_medium || "").trim() || "(sem código)";

function Kpi({ titulo, valor, sub }: { titulo: string; valor: string; sub?: string }) {
  return (
    <div style={{ ...card, padding: 14 }}>
      <div style={{ color: C.muted, fontSize: ".8rem", fontWeight: 600 }}>{titulo}</div>
      <div style={{ fontSize: "1.5rem", fontWeight: 800, marginTop: 2 }}>{valor}</div>
      {sub && <div style={{ color: C.muted, fontSize: ".78rem", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function GeradorDeLink() {
  const [codigo, setCodigo] = useState("");
  const [slug, setSlug] = useState(PRODUTOS[0].slug);
  const [copiado, setCopiado] = useState(false);
  const c = normalizeOriginCode(codigo);
  const link = c ? linkDeAfiliado(c, slug) : "";

  return (
    <div style={card}>
      <h2 style={{ fontSize: "1rem", margin: "0 0 4px" }}>Criar link de afiliado</h2>
      <p style={{ color: C.muted, fontSize: ".85rem", margin: "0 0 12px" }}>
        Use o mesmo código do afiliado cadastrado na Suite (é ele que vai para o relatório de
        comissões). Letras, números, &quot;-&quot; e &quot;_&quot;.
      </p>
      <div
        style={{
          display: "grid",
          gap: 10,
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
        }}
      >
        <input
          style={input}
          placeholder="Código do afiliado (ex.: joao-silva)"
          value={codigo}
          onChange={(e) => {
            setCodigo(e.target.value);
            setCopiado(false);
          }}
          aria-label="Código do afiliado"
        />
        <select
          style={input}
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value);
            setCopiado(false);
          }}
          aria-label="Produto"
        >
          {PRODUTOS.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.nome}
            </option>
          ))}
        </select>
      </div>
      {link && (
        <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
          <code
            style={{
              flex: "1 1 280px",
              padding: "10px 12px",
              background: C.paper,
              borderRadius: 10,
              fontSize: ".85rem",
              wordBreak: "break-all",
            }}
          >
            {link}
          </code>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(link).then(() => setCopiado(true));
            }}
            style={{
              padding: "10px 16px",
              borderRadius: 10,
              border: 0,
              background: copiado ? C.ok : C.ink,
              color: "#fff",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {copiado ? "Copiado" : "Copiar link"}
          </button>
        </div>
      )}
    </div>
  );
}

type Pessoa = {
  chave: string;
  codigo: string;
  nome: string | null;
  email: string | null;
  telefone: string | null;
  produtos: Set<string>;
  pagou: boolean;
  valor: number;
  quando: string;
  oferta: string | null;
};

export function AfiliadosPainel({ rows }: { rows: LeadCentral[] }) {
  const pessoas = useMemo(() => {
    const m = new Map<string, Pessoa>();
    rows.filter(ehAfiliado).forEach((r, i) => {
      if (r.email?.endsWith(".invalid")) return;
      const chave = r.email?.trim().toLowerCase() || r.telefone?.replace(/\D/g, "") || `s${i}`;
      const p =
        m.get(chave) ||
        ({
          chave,
          codigo: codigoDe(r),
          nome: r.nome,
          email: r.email,
          telefone: r.telefone,
          produtos: new Set<string>(),
          pagou: false,
          valor: 0,
          quando: r.quando || r.created_at,
          oferta: null,
        } as Pessoa);
      p.nome = p.nome || r.nome;
      p.telefone = p.telefone || r.telefone;
      p.produtos.add(produtoDe(r));
      if (r.etapa === "pagou") {
        p.pagou = true;
        p.valor += Number(r.valor || 0);
        p.oferta = r.oferta || p.oferta;
        p.quando = r.quando || r.created_at;
      }
      m.set(chave, p);
    });
    return [...m.values()];
  }, [rows]);

  const porAfiliado = useMemo(() => {
    const m = new Map<
      string,
      { codigo: string; pessoas: number; pagaram: number; valor: number; produtos: Set<string> }
    >();
    for (const p of pessoas) {
      const a = m.get(p.codigo) || {
        codigo: p.codigo,
        pessoas: 0,
        pagaram: 0,
        valor: 0,
        produtos: new Set<string>(),
      };
      a.pessoas++;
      if (p.pagou) {
        a.pagaram++;
        a.valor += p.valor;
      }
      p.produtos.forEach((x) => a.produtos.add(x));
      m.set(p.codigo, a);
    }
    return [...m.values()].sort((a, b) => b.valor - a.valor || b.pessoas - a.pessoas);
  }, [pessoas]);

  const vendas = pessoas.filter((p) => p.pagou).sort((a, b) => (a.quando < b.quando ? 1 : -1));
  const faturamento = vendas.reduce((t, p) => t + p.valor, 0);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <GeradorDeLink />

      <div
        style={{
          display: "grid",
          gap: 10,
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
        }}
      >
        <Kpi titulo="Afiliados com leads" valor={String(porAfiliado.length)} />
        <Kpi titulo="Pessoas vindas de afiliados" valor={String(pessoas.length)} />
        <Kpi
          titulo="Pagaram"
          valor={String(vendas.length)}
          sub={`${pct(vendas.length, pessoas.length)} de conversão`}
        />
        <Kpi
          titulo="Faturamento de afiliados"
          valor={brl(faturamento)}
          sub={vendas.length ? `ticket médio ${brl(faturamento / vendas.length)}` : undefined}
        />
      </div>

      <div style={card}>
        <h2 style={{ fontSize: "1rem", margin: "0 0 12px" }}>Por afiliado</h2>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={th}>Código</th>
                <th style={th}>Pessoas</th>
                <th style={th}>Pagaram</th>
                <th style={th}>Conversão</th>
                <th style={th}>Faturamento</th>
                <th style={th}>Produtos</th>
              </tr>
            </thead>
            <tbody>
              {porAfiliado.length === 0 && (
                <tr>
                  <td style={td} colSpan={6}>
                    Nenhum lead de afiliado no período. Crie o link acima e envie ao afiliado.
                  </td>
                </tr>
              )}
              {porAfiliado.map((a) => (
                <tr key={a.codigo}>
                  <td style={{ ...td, fontWeight: 700 }}>{a.codigo}</td>
                  <td style={td}>{a.pessoas}</td>
                  <td style={td}>{a.pagaram}</td>
                  <td style={td}>{pct(a.pagaram, a.pessoas)}</td>
                  <td style={{ ...td, fontWeight: 700, color: a.valor ? C.ok : C.muted }}>
                    {brl(a.valor)}
                  </td>
                  <td style={td}>{[...a.produtos].join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div style={card}>
        <h2 style={{ fontSize: "1rem", margin: "0 0 12px" }}>
          Vendas de afiliados ({vendas.length})
        </h2>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={th}>Quando</th>
                <th style={th}>Afiliado</th>
                <th style={th}>Cliente</th>
                <th style={th}>Produto</th>
                <th style={th}>Valor</th>
              </tr>
            </thead>
            <tbody>
              {vendas.length === 0 && (
                <tr>
                  <td style={td} colSpan={5}>
                    Nenhuma venda de afiliado no período.
                  </td>
                </tr>
              )}
              {vendas.map((p) => (
                <tr key={p.chave}>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{fmtData(p.quando)}</td>
                  <td style={{ ...td, fontWeight: 700 }}>{p.codigo}</td>
                  <td style={td}>
                    {p.nome || "—"}
                    <div style={{ color: C.muted, fontSize: ".8rem" }}>
                      {p.email || p.telefone || ""}
                    </div>
                  </td>
                  <td style={td}>
                    {[...p.produtos].join(", ")}
                    {p.oferta ? (
                      <div style={{ color: C.muted, fontSize: ".8rem" }}>{p.oferta}</div>
                    ) : null}
                  </td>
                  <td style={{ ...td, fontWeight: 700, color: C.ok }}>{brl(p.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ color: C.muted, fontSize: ".78rem", margin: "10px 0 0" }}>
          Vendas de produtos da Suite e da Hotmart concluídas fora destas páginas aparecem no
          relatório de comissões da Suite (código em &quot;origem&quot;) e no relatório de origem da
          Hotmart (src = afiliado, sck = afiliado|CODIGO|PRODUTO).
        </p>
      </div>
    </div>
  );
}
