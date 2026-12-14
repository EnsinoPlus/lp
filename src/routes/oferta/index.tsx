import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";
import { saveCreditoLead } from "@/lib/cmc-creditos";
import { trackCmcEvent } from "@/lib/cmc-events";
import { trackMeta } from "@/lib/meta-pixel";

// Oferta geral Ensino Plus (tabela de valores vigente): Connect + CCT, Connect anual e CCT.
// Pagamento nos links do Asaas abaixo. A liberação é manual: o lead cai no dashboard
// (aba Ofertas e aba Créditos) e a equipe libera depois de conferir o pagamento.
// Os leads usam a mesma chave de promo da Black Week ("black-week") no banco; o pacote
// começa com "Oferta:" para separar das vendas da Black Week.
// Afiliado: ?utm_source=afiliado&utm_medium=CODIGO&utm_campaign=oferta&origem=CODIGO

const WHATSAPP = "5585996641461";
const PROMO = "black-week" as const;

type PlanoId = "combo-anual" | "combo-mensal" | "connect-anual" | "cct-anual" | "cct-mensal";
type Plano = {
  grupo: string;
  nome: string;
  desc: string;
  selo?: string;
  temConnect: boolean;
  mensal: boolean;
  pix: number; // valor à vista (ou mensal)
  cartao: number; // total no cartão
  parcelas: number; // 1 = sem parcelamento
  links: { pix: string; card: string };
};

const PLANOS: Record<PlanoId, Plano> = {
  "combo-anual": {
    grupo: "Calc Machine Connect + CCT",
    nome: "Connect + CCT · Anual",
    desc: "Connect + Clube do Cálculo Trabalhista por 12 meses: pague 10 e use 12.",
    selo: "Mais completo",
    temConnect: true,
    mensal: false,
    pix: 1450,
    cartao: 1450,
    parcelas: 10,
    links: {
      pix: "https://www.asaas.com/000/c/ocah4zqoaxkw0cga",
      card: "https://www.asaas.com/000/c/0ayj4ddw4ont6pe9",
    },
  },
  "combo-mensal": {
    grupo: "Calc Machine Connect + CCT",
    nome: "Connect + CCT · Mensal",
    desc: "Connect + Clube do Cálculo Trabalhista, renovação mensal.",
    temConnect: true,
    mensal: true,
    pix: 147,
    cartao: 147,
    parcelas: 1,
    links: {
      pix: "https://www.asaas.com/000/c/8gqd300cmj56w54q",
      card: "https://www.asaas.com/000/c/8gqd300cmj56w54q",
    },
  },
  "connect-anual": {
    grupo: "Calc Machine Connect",
    nome: "Connect · Anual",
    desc: "Só o Calc Machine Connect por 12 meses: pague 10 e use 12. Disponível somente no anual.",
    temConnect: true,
    mensal: false,
    pix: 970,
    cartao: 997,
    parcelas: 10,
    links: {
      pix: "https://www.asaas.com/000/c/2lhub2chf33a31ek",
      card: "https://www.asaas.com/000/c/9nvynprdba9yvlhn",
    },
  },
  "cct-anual": {
    grupo: "Clube do Cálculo Trabalhista (CCT)",
    nome: "CCT · Anual",
    desc: "Clube do Cálculo Trabalhista por 12 meses.",
    temConnect: false,
    mensal: false,
    pix: 997,
    cartao: 997.08,
    parcelas: 12,
    links: {
      pix: "https://www.asaas.com/000/c/hy6pqvqf6k0defd2",
      card: "https://www.asaas.com/000/c/wyvgctfeaguqrk0d",
    },
  },
  "cct-mensal": {
    grupo: "Clube do Cálculo Trabalhista (CCT)",
    nome: "CCT · Mensal",
    desc: "Clube do Cálculo Trabalhista, renovação mensal.",
    temConnect: false,
    mensal: true,
    pix: 97,
    cartao: 97,
    parcelas: 1,
    links: {
      pix: "https://www.asaas.com/000/c/qah5m85maiic1iyx",
      card: "https://www.asaas.com/000/c/qah5m85maiic1iyx",
    },
  },
};
const ORDEM: PlanoId[] = [
  "combo-anual",
  "combo-mensal",
  "connect-anual",
  "cct-anual",
  "cct-mensal",
];

// Duas escolhas separadas: o produto e, depois, o período (anual por padrão).
type ProdutoId = "combo" | "connect" | "cct";
const PRODUTOS: Record<ProdutoId, { nome: string; desc: string; selo?: string; anual: PlanoId; mensal: PlanoId | null }> = {
  combo: {
    nome: "Connect + CCT",
    desc: "A ferramenta que monta o cálculo pela sua IA e os cursos do Prof. Vicelmo.",
    selo: "Mais completo",
    anual: "combo-anual",
    mensal: "combo-mensal",
  },
  connect: {
    nome: "Calc Machine Connect",
    desc: "Só a ferramenta que monta o cálculo pela sua IA. Sem os cursos do CCT.",
    anual: "connect-anual",
    mensal: null,
  },
  cct: {
    nome: "Clube do Cálculo Trabalhista",
    desc: "Só os cursos do Prof. Vicelmo, com certificado.",
    anual: "cct-anual",
    mensal: "cct-mensal",
  },
};
const produtoDoPlano = (id: PlanoId): ProdutoId =>
  id.startsWith("combo") ? "combo" : id.startsWith("connect") ? "connect" : "cct";

export const Route = createFileRoute("/oferta/")({
  head: () => ({
    meta: [
      { title: "Ensino Plus | Calc Machine Connect e CCT" },
      {
        name: "description",
        content:
          "Calc Machine Connect + CCT, Connect anual e Clube do Cálculo Trabalhista. Pix à vista ou cartão parcelado.",
      },
      { property: "og:title", content: "Ensino Plus: Calc Machine Connect e CCT" },
      {
        property: "og:description",
        content: "Connect + CCT a partir de R$ 147/mês. Connect anual em 10x de R$ 99,70.",
      },
    ],
  }),
  component: Oferta,
});

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const campo =
  "w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#E8552B]";

function fbq(...args: unknown[]) {
  try {
    window.fbq?.(...args);
  } catch {
    /* pixel ausente */
  }
}

function PrecoPlano({ p }: { p: Plano }) {
  if (p.mensal)
    return (
      <span className="w-full sm:w-auto pl-8 sm:pl-0 sm:text-right whitespace-nowrap flex items-baseline gap-2 sm:block">
        <span className="block font-black text-xl text-[#ff8a5c]">{brl(p.pix)}</span>
        <span className="block text-[11px] text-white/60">por mês</span>
      </span>
    );
  return (
    <span className="w-full sm:w-auto pl-8 sm:pl-0 sm:text-right whitespace-nowrap flex items-baseline gap-2 sm:block">
      <span className="block font-black text-xl text-[#ff8a5c]">
        {p.parcelas}x {brl(p.cartao / p.parcelas)}
      </span>
      <span className="block text-[11px] text-white/60">ou {brl(p.pix)} à vista no Pix</span>
    </span>
  );
}

const INCLUSO = [
  {
    t: "Calc Machine Connect",
    d: "Cole a sentença na sua IA (Muse da Meta, Claude, ChatGPT ou Gemini) e receba o cálculo pronto para o PJe-Calc (.PJC).",
  },
  {
    t: "CCT: Clube do Cálculo Trabalhista",
    d: "Cursos, materiais e suporte para a rotina de cálculos trabalhistas.",
  },
  {
    t: "Acesso na sua conta da Suite Plus",
    d: "Tudo liberado no mesmo e-mail que você usa na Suite.",
  },
];

const FAQ = [
  {
    p: "Como recebo o acesso?",
    r: "Depois que o pagamento é confirmado, nossa equipe libera o plano escolhido na sua conta da Suite Plus, no e-mail que você informar aqui. A liberação é feita em até 24 horas.",
  },
  {
    p: "A IA está inclusa no Connect?",
    r: "Não. Para usar o Calc Machine Connect você precisa ter uma IA conectada. A opção gratuita é a Muse, da Meta, já integrada ao Connect. Se preferir, use uma IA paga (Claude Pro, ChatGPT Plus ou Gemini), contratada à parte.",
  },
  {
    p: "Preciso ter conta na Suite Plus?",
    r: "Sim. Use o mesmo e-mail da sua conta. Se ainda não tem, crie grátis antes de pagar pelo link indicado no formulário.",
  },
  {
    p: "Quais as formas de pagamento?",
    r: "Planos anuais: Pix à vista ou cartão parcelado (pagamento único, não renova sozinho). Planos mensais: cobrança mensal no Pix, boleto ou cartão.",
  },
];

function Oferta() {
  const [planoId, setPlanoId] = useState<PlanoId>("combo-anual");
  // Vindo da página do Connect (?produto=), o CCT avulso não aparece: só as duas opções de lá.
  const [soConnect, setSoConnect] = useState(false);
  const produto = produtoDoPlano(planoId);
  const escolherProduto = (id: ProdutoId) => {
    const p = PRODUTOS[id];
    setPlanoId(PLANOS[planoId].mensal && p.mensal ? p.mensal : p.anual);
  };
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [iaPaga, setIaPaga] = useState(false);
  const [erro, setErro] = useState("");
  const [destino, setDestino] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const plano = PLANOS[planoId];
  const pacote = `Oferta: ${plano.nome}`;

  useEffect(() => {
    trackCmcEvent("PageView", { promo: "oferta" });
    // ?plano= vem da página do Connect / checkout com o plano já escolhido.
    const pedido = new URLSearchParams(window.location.search).get("plano");
    if (pedido && pedido in PLANOS) setPlanoId(pedido as PlanoId);
    const prod = new URLSearchParams(window.location.search).get("produto");
    if (prod === "combo" || prod === "connect") {
      setSoConnect(true);
      const periodo = new URLSearchParams(window.location.search).get("periodo");
      const p = PRODUTOS[prod];
      setPlanoId(periodo === "mensal" && p.mensal ? p.mensal : p.anual);
      // No celular o formulário fica abaixo do texto: quem já escolheu o produto vai direto a ele.
      if (window.innerWidth < 1024)
        setTimeout(() => document.getElementById("of-checkout")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    }
  }, []);

  // Captura parcial: salva assim que houver e-mail válido ou WhatsApp com DDD.
  const ultimo = useRef("");
  const salvar = useRef<() => void>(() => {});
  salvar.current = () => {
    if (enviando || destino) return;
    const em = email.trim().toLowerCase();
    const tel = telefone.replace(/\D/g, "");
    const dados = {
      promo: PROMO,
      pacote,
      creditos: null,
      valor: plano.pix,
      nome: nome.trim() || undefined,
      email: EMAIL_OK.test(em) ? em : undefined,
      telefone: tel.length >= 10 ? tel : undefined,
      etapa: "preencheu" as const,
    };
    if (!dados.email && !dados.telefone) return;
    const chave = JSON.stringify(dados);
    if (chave === ultimo.current) return;
    ultimo.current = chave;
    void saveCreditoLead(dados);
  };
  useEffect(() => {
    const t = setTimeout(() => salvar.current(), 800);
    return () => clearTimeout(t);
  }, [nome, email, telefone, planoId]);
  useEffect(() => {
    const aoSair = () => salvar.current();
    window.addEventListener("pagehide", aoSair);
    return () => window.removeEventListener("pagehide", aoSair);
  }, []);

  const pagar = async (forma: "pix" | "card") => {
    setErro("");
    const em = email.trim().toLowerCase();
    const tel = telefone.replace(/\D/g, "");
    if (nome.trim().length < 2) return setErro("Informe seu nome.");
    if (!EMAIL_OK.test(em)) return setErro("Informe o e-mail da sua conta na Suite Plus.");
    if (tel.length < 10) return setErro("Informe seu WhatsApp com DDD.");
    if (plano.temConnect && !iaPaga)
      return setErro(
        "Marque que você entendeu que precisa ter uma IA conectada (Muse gratuita ou IA paga) para continuar.",
      );

    const valor = forma === "pix" || plano.mensal ? plano.pix : plano.cartao;
    const rotulo = plano.mensal ? "Mensal" : forma === "pix" ? "Pix" : "Cartão";
    setEnviando(true);
    await saveCreditoLead({
      promo: PROMO,
      pacote: `${pacote} (${rotulo})`,
      creditos: null,
      valor,
      nome: nome.trim(),
      email: em,
      telefone: tel,
      etapa: "enviou",
    });
    // Pixel + Conversions API (mesmo event_id), com e-mail/telefone para a correspondência.
    const user = { email: em, phone: tel, name: nome.trim() };
    const dadosMeta = { content_name: pacote, value: valor, currency: "BRL", content_type: "product" };
    trackMeta("Lead", dadosMeta, { user });
    trackMeta("InitiateCheckout", dadosMeta, { user });
    trackCmcEvent("OfertaCheckout", { pacote, forma: rotulo });

    const url = plano.links[forma];
    setDestino(url);
    // Dá tempo para o envio ao servidor sair antes de trocar de página.
    await new Promise((r) => setTimeout(r, 600));
    setEnviando(false);
    window.location.href = url;
  };

  return (
    <div className="of min-h-screen bg-[#0F1F1A] text-white">
      <style>{OF_CSS}</style>
      <WhatsAppFloat
        href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Olá! Tenho uma dúvida sobre os planos do Connect e do CCT.")}`}
        label="Tirar dúvidas"
        event="Oferta_Whatsapp"
        onClick={() => trackCmcEvent("Oferta_Whatsapp", { promo: "oferta" })}
      />

      <section className="relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-50"
          style={{
            backgroundImage:
              "radial-gradient(circle at 85% 10%, rgba(232,85,43,.45), transparent 45%), radial-gradient(circle at 5% 95%, rgba(232,85,43,.25), transparent 40%)",
          }}
        />
        <div className="container mx-auto px-4 py-10 md:py-14 relative">
          <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-10 items-start">
            <div>
              <p className="text-[#ff8a5c] font-bold text-sm mb-3">
                Ensino Plus
              </p>
              <h1 className="text-4xl md:text-5xl font-black leading-[1.05] mb-4">
                Seus cálculos trabalhistas <span className="text-[#ff8a5c]">mais rápidos</span>, com
                IA e formação.
              </h1>
              <p className="text-lg text-white/75 mb-8">
                Escolha o plano: Calc Machine Connect + CCT, só o Connect ou só o Clube do Cálculo
                Trabalhista.
              </p>
              <ul className="space-y-4 max-w-md">
                {INCLUSO.map((b) => (
                  <li key={b.t} className="flex items-start gap-3">
                    <CheckCircle2 className="w-6 h-6 text-[#ff8a5c] shrink-0" />
                    <div>
                      <p className="font-bold leading-tight">{b.t}</p>
                      <p className="text-sm text-white/60">{b.d}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-8 max-w-md rounded-xl border-2 border-red-500 bg-red-500/10 p-4">
                <p className="font-black text-red-300 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5" /> Para o Connect, é preciso ter uma IA
                  conectada
                </p>
                <p className="text-sm text-white/75 mt-1">
                  <strong className="text-emerald-300">Opção gratuita: Muse, a IA da Meta</strong>,
                  já integrada. Ou use uma IA paga: Claude Pro, ChatGPT Plus ou Gemini. A IA não
                  está inclusa no Connect.
                </p>
              </div>
            </div>

            <div id="of-checkout" className="lg:sticky lg:top-6 scroll-mt-4">
              <div className="bg-white/5 border-2 border-[#E8552B]/60 rounded-2xl p-6 md:p-7 shadow-2xl">
                {destino ? (
                  <div className="of-entra text-center py-6">
                    <svg className="of-ok mx-auto mb-3" viewBox="0 0 84 84" aria-hidden="true">
                      <circle cx="42" cy="42" r="38" />
                      <path d="M26 43l11 11 21-23" />
                    </svg>
                    <h2 className="text-2xl font-black mb-2">Dados recebidos!</h2>
                    <p className="text-white/70 mb-5">Falta só concluir o pagamento.</p>
                    <a
                      href={destino}
                      className="inline-flex justify-center w-full rounded-xl bg-[#E8552B] hover:brightness-110 font-black uppercase py-4"
                    >
                      Ir para o pagamento
                    </a>
                  </div>
                ) : (
                  <form onSubmit={(e) => e.preventDefault()} noValidate>
                    <h2 className="text-xl font-black mb-3 flex items-center gap-2.5"><span className="of-n">1</span>Escolha o produto</h2>
                    <div role="radiogroup" aria-label="Escolha o produto" className="space-y-2 mb-4">
                      {(Object.keys(PRODUTOS) as ProdutoId[])
                        .filter((id) => !(soConnect && id === "cct"))
                        .map((id) => {
                          const pr = PRODUTOS[id];
                          const ativo = id === produto;
                          const anual = PLANOS[pr.anual];
                          return (
                            <label
                              key={id}
                              className={`of-plano relative flex items-center gap-3 rounded-xl border-2 px-4 py-3 cursor-pointer ${ativo ? "ativo border-[#E8552B] bg-[#E8552B]/15" : "border-white/15 hover:border-white/35"}`}
                            >
                              <input type="radio" name="produto" checked={ativo} onChange={() => escolherProduto(id)} className="of-radio shrink-0" />
                              <span className="flex-1 min-w-0">
                                <span className="font-black block leading-tight">
                                  {pr.nome}
                                  {pr.selo && (
                                    <span className="ml-2 align-middle inline-block bg-[#E8552B] rounded-full px-2 py-0.5 text-[11px] font-bold">{pr.selo}</span>
                                  )}
                                </span>
                                <span className="text-xs text-white/60 block mt-0.5">{pr.desc}</span>
                              </span>
                              <span className="text-right whitespace-nowrap text-sm">
                                <span className="block font-black text-[#ff8a5c]">
                                  {anual.parcelas}x {brl(anual.cartao / anual.parcelas)}
                                </span>
                                <span className="block text-white/55 text-[11px]">no anual</span>
                              </span>
                            </label>
                          );
                        })}
                    </div>

                    <p className="text-sm font-bold mb-2">Período</p>
                    <div role="radiogroup" aria-label="Período" className="of-periodo grid grid-cols-2 gap-1 rounded-xl bg-white/10 p-1 mb-2">
                      {(["anual", "mensal"] as const).map((per) => {
                        const pr = PRODUTOS[produto];
                        const alvo = per === "anual" ? pr.anual : pr.mensal;
                        const ativo = per === "anual" ? !plano.mensal : plano.mensal;
                        return (
                          <button
                            key={per}
                            type="button"
                            role="radio"
                            aria-checked={ativo}
                            disabled={!alvo}
                            onClick={() => alvo && setPlanoId(alvo)}
                            className={`rounded-lg py-2 px-3 text-sm font-bold leading-tight ${ativo ? "bg-white text-[#0F1F1A] shadow" : "text-white/80 hover:text-white"} disabled:opacity-40 disabled:cursor-not-allowed`}
                          >
                            <span className="block">{per === "anual" ? "Anual" : "Mensal"}</span>
                            <span className={`block text-[11px] font-semibold ${ativo ? "text-[#E8552B]" : "text-white/50"}`}>
                              {per === "anual" ? "pague 10, use 12" : alvo ? "renova todo mês" : "só no Connect + CCT"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {!PRODUTOS[produto].mensal && (
                      <p className="text-xs text-white/65 mb-2">
                        O Connect sozinho é só anual. Quer pagar por mês?{" "}
                        <button type="button" onClick={() => setPlanoId("combo-mensal")} className="underline font-bold text-[#ff8a5c]">
                          Connect + CCT mensal por {brl(PLANOS["combo-mensal"].pix)}
                        </button>
                      </p>
                    )}

                    <div key={planoId} className="of-entra rounded-xl border border-white/15 bg-white/5 px-4 py-3 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 [&>span:last-child]:pl-0">
                      <span className="min-w-0">
                        <span className="block font-black leading-tight">{plano.nome}</span>
                        <span className="block text-xs text-white/60">{plano.desc}</span>
                      </span>
                      <PrecoPlano p={plano} />
                    </div>

                    <h2 className="text-xl font-black mb-3 mt-2 flex items-center gap-2.5"><span className="of-n">2</span>Seus dados</h2>
                    <div className="space-y-3">
                      <div>
                        <label htmlFor="of-nome" className="block text-sm font-bold mb-1">
                          Nome
                        </label>
                        <input
                          id="of-nome"
                          autoComplete="name"
                          value={nome}
                          onChange={(e) => setNome(e.target.value)}
                          className={campo}
                        />
                      </div>
                      <div>
                        <label htmlFor="of-email" className="block text-sm font-bold mb-1">
                          E-mail da sua conta na Suite Plus
                        </label>
                        <input
                          id="of-email"
                          type="email"
                          autoComplete="email"
                          inputMode="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className={campo}
                        />
                        <p className="text-xs text-white/60 mt-1">
                          O acesso é liberado neste e-mail.{" "}
                          <a
                            href="https://suiteplus.ensinoplus.com.br/register"
                            target="_blank"
                            rel="noreferrer"
                            className="underline"
                          >
                            Ainda não tem conta? Crie grátis
                          </a>
                        </p>
                      </div>
                      <div>
                        <label htmlFor="of-tel" className="block text-sm font-bold mb-1">
                          WhatsApp com DDD
                        </label>
                        <input
                          id="of-tel"
                          type="tel"
                          autoComplete="tel"
                          inputMode="tel"
                          placeholder="(85) 99999-9999"
                          value={telefone}
                          onChange={(e) => setTelefone(e.target.value)}
                          className={campo}
                        />
                      </div>
                    </div>

                    {plano.temConnect && (
                      <label
                        htmlFor="of-ia"
                        className="mt-5 flex gap-3 items-start rounded-xl border-2 border-red-500 bg-red-500/10 p-4 cursor-pointer"
                      >
                        <input
                          id="of-ia"
                          type="checkbox"
                          checked={iaPaga}
                          onChange={(e) => setIaPaga(e.target.checked)}
                          className="mt-1 w-5 h-5 accent-red-500 shrink-0"
                        />
                        <span className="text-sm">
                          <strong className="text-red-300">
                            Entendi que preciso ter uma IA conectada
                          </strong>
                          : a <strong>Muse, da Meta (gratuita)</strong>, ou uma IA paga (Claude Pro,
                          ChatGPT Plus ou Gemini). A IA <u>não está inclusa</u> no Connect.
                        </span>
                      </label>
                    )}

                    {erro && (
                      <p role="alert" key={erro} className="of-treme text-red-300 font-bold text-sm mt-3">
                        {erro}
                      </p>
                    )}

                    {plano.mensal ? (
                      <button
                        type="button"
                        disabled={enviando}
                        onClick={() => void pagar("pix")}
                        className="mt-5 w-full flex items-center justify-center gap-2 rounded-xl bg-[#E8552B] hover:brightness-110 disabled:opacity-60 font-black uppercase py-4 px-3 transition"
                      >
                        {enviando ? <span className="of-gira" aria-hidden="true" /> : <RefreshCw className="w-5 h-5" />} Assinar por {brl(plano.pix)}/mês
                      </button>
                    ) : (
                      <div className="grid sm:grid-cols-2 gap-3 mt-5">
                        <button
                          type="button"
                          disabled={enviando}
                          onClick={() => void pagar("pix")}
                          className="flex items-center justify-center gap-2 rounded-xl bg-[#E8552B] hover:brightness-110 disabled:opacity-60 font-black uppercase py-4 px-3 transition text-sm"
                        >
                          {enviando ? <span className="of-gira" aria-hidden="true" /> : <QrCode className="w-5 h-5" />} Pix {brl(plano.pix)}
                        </button>
                        <button
                          type="button"
                          disabled={enviando}
                          onClick={() => void pagar("card")}
                          className="flex items-center justify-center gap-2 rounded-xl bg-white text-[#0F1F1A] hover:bg-white/90 disabled:opacity-60 font-black uppercase py-4 px-3 transition text-sm"
                        >
                          <CreditCard className="w-5 h-5" /> {plano.parcelas}x{" "}
                          {brl(plano.cartao / plano.parcelas)}
                        </button>
                      </div>
                    )}
                    <p className="text-xs text-white/50 text-center mt-3 flex items-center justify-center gap-1">
                      <ShieldCheck className="w-4 h-4" /> Pagamento seguro pelo Asaas. Acesso
                      liberado em até 24h após a confirmação.
                    </p>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-14 border-t border-white/10">
        <div className="container mx-auto px-4 max-w-5xl">
          <h2 className="text-3xl font-black text-center mb-8">Tabela de valores</h2>
          <div className="grid md:grid-cols-3 gap-5">
            {[
              {
                t: "Calc Machine Connect + CCT",
                l: ["Mensal: R$ 147,00", "Anual: R$ 1.450,00"],
              },
              {
                t: "Calc Machine Connect",
                l: [
                  "Anual à vista: R$ 970,00",
                  "Anual parcelado: 10x de R$ 99,70",
                  "Disponível somente na modalidade anual",
                ],
              },
              {
                t: "Clube do Cálculo Trabalhista (CCT)",
                l: [
                  "Mensal: R$ 97,00",
                  "Anual à vista: R$ 997,00",
                  "Anual parcelado: 12x de R$ 83,09",
                ],
              },
            ].map((c) => (
              <div key={c.t} className="bg-white/5 border border-white/10 rounded-2xl p-6">
                <h3 className="font-black text-lg mb-3">{c.t}</h3>
                <ul className="space-y-1 text-white/75 text-sm">
                  {c.l.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-14 border-t border-white/10">
        <div className="container mx-auto px-4 max-w-3xl">
          <h2 className="text-3xl font-black text-center mb-8">Dúvidas frequentes</h2>
          <div className="space-y-3">
            {FAQ.map((f) => (
              <details key={f.p} className="bg-white/5 border border-white/10 rounded-xl p-4">
                <summary className="font-bold cursor-pointer">{f.p}</summary>
                <p className="text-white/70 mt-2 text-sm">{f.r}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <footer className="py-8 text-center text-sm text-white/50">
        <p className="inline-flex items-center gap-2">
          <ShieldCheck className="w-4 h-4" /> Ensino Plus · Calc Machine Connect · CCT
        </p>
      </footer>
    </div>
  );
}

const OF_CSS = `
.of .of-n { width:26px; height:26px; flex:0 0 26px; border-radius:50%; background:#E8552B; color:#fff; display:grid; place-items:center; font-size:.8rem; font-weight:800; }
.of .of-plano { transition:border-color .25s, background-color .25s, transform .25s, box-shadow .25s; }
.of .of-plano.ativo { transform:translateY(-1px); box-shadow:0 12px 28px -16px rgba(232,85,43,.9); }
.of .of-radio { appearance:none; width:22px; height:22px; margin:0; border-radius:50%; border:2px solid rgba(255,255,255,.4); display:grid; place-items:center; transition:border-color .2s; }
.of .of-radio::after { content:""; width:10px; height:10px; border-radius:50%; background:#E8552B; transform:scale(0); transition:transform .25s cubic-bezier(.3,1.6,.5,1); }
.of .of-radio:checked { border-color:#E8552B; }
.of .of-radio:checked::after { transform:scale(1); }
.of .of-radio:focus-visible { outline:3px solid rgba(232,85,43,.5); outline-offset:3px; }
.of button:not(:disabled):active { transform:translateY(1px); }
.of .of-gira { width:18px; height:18px; border-radius:50%; border:2.5px solid rgba(255,255,255,.4); border-top-color:#fff; animation:ofGira .7s linear infinite; }
@keyframes ofGira { to { transform:rotate(360deg) } }
.of .of-treme { animation:ofTreme .35s; }
@keyframes ofTreme { 25% { transform:translateX(-4px) } 75% { transform:translateX(4px) } }
.of .of-entra { animation:ofEntra .45s cubic-bezier(.2,.8,.2,1); }
@keyframes ofEntra { from { opacity:0; transform:translateY(8px) } to { opacity:1; transform:none } }
.of .of-ok { width:72px; height:72px; }
.of .of-ok circle { stroke:#6EE7A8; stroke-width:4; fill:none; stroke-dasharray:240; stroke-dashoffset:240; animation:ofTraco .7s ease-out forwards; }
.of .of-ok path { stroke:#6EE7A8; stroke-width:5; fill:none; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:60; stroke-dashoffset:60; animation:ofTraco .45s .55s ease-out forwards; }
@keyframes ofTraco { to { stroke-dashoffset:0 } }
.of details[open] > :not(summary) { animation:ofEntra .35s cubic-bezier(.2,.8,.2,1); }
@media (prefers-reduced-motion: reduce) { .of *, .of *::after { animation:none !important; transition:none !important; } .of .of-ok circle, .of .of-ok path { stroke-dashoffset:0; } }
`;
