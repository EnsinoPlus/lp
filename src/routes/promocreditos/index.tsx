import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import catalogoCover from "@/assets/catalogo-capa-pjecalc-vicelmo.png";
import { trackPromo1010Visit } from "@/lib/promo1010-supabase";
import { getCreditsCheckoutUrl } from "@/lib/runtime-config";
import {
  ArrowRight,
  BookOpen,
  Bot,
  Calculator,
  CalendarX,
  Check,
  Clock,
  Coins,
  CreditCard,
  FileCheck,
  FileText,
  LogIn,
  MessageSquare,
  Scale,
  ShieldCheck,
  Star,
  Wallet,
} from "lucide-react";

export const Route = createFileRoute("/promocreditos/")({
  head: () => ({
    meta: [
      { title: "Créditos Suíte Plus — pacotes a partir de R$ 29,90 | Ensino Plus" },
      {
        name: "description",
        content:
          "Recarregue a Suíte Plus: 100 créditos por R$ 29,90, 350 por R$ 79,90 ou 850 por R$ 197,90. Acrescente o E-book PJe-Calc por R$ 29,90.",
      },
      { property: "og:title", content: "Ensino Plus — Créditos para a Suíte Plus" },
      {
        property: "og:description",
        content:
          "Pacotes de 100, 350 e 850 créditos a partir de R$ 29,90. E-book PJe-Calc por mais R$ 29,90.",
      },
    ],
  }),
  loader: async () => ({
    checkoutUrl: await getCreditsCheckoutUrl(),
  }),
  component: Landing,
});

// O id vai no link do checkout (?pacote=) e abre a página de pagamento já no pacote certo.
// Preços cobrados: api/promo/_oferta_creditos.ts do repositório EnsinoPlus/login.
const PACOTES = [
  {
    id: "economica",
    nome: "Opção Econômica",
    creditos: 100,
    reais: "29",
    centavos: "90",
    destaque: null,
  },
  {
    id: "intermediaria",
    nome: "Opção Intermediária",
    creditos: 350,
    reais: "79",
    centavos: "90",
    destaque: "Melhor custo-benefício",
  },
  {
    id: "premium",
    nome: "Opção Premium",
    creditos: 850,
    reais: "197",
    centavos: "90",
    destaque: "Mais créditos",
  },
] as const;

const EBOOK_VALOR = "29,90";

const ITENS_PACOTE = [
  "Uso livre nas 7 ferramentas da Suíte",
  "Créditos liberados logo após o pagamento",
  "PIX ou cartão de crédito",
];

type PacoteId = (typeof PACOTES)[number]["id"];

const TOOLS = [
  {
    icon: Calculator,
    title: "Calc Machine",
    desc: "Cole a sentença e receba .PJC e JSON prontos para o PJe-Calc.",
    href: "/calc-machine/" as const,
  },
  {
    icon: Clock,
    title: "Ponto Mágico",
    desc: "Converta cartão de ponto em CSV para o PJe-Calc em segundos.",
    href: "/ponto-magico/" as const,
  },
  {
    icon: FileText,
    title: "Contracheque Transparente",
    desc: "Transforme holerites em planilha por rubricas, pronta para o cálculo.",
    href: "/contracheque-transparente/" as const,
  },
  {
    icon: CalendarX,
    title: "Extrator de Ausências",
    desc: "Extraia férias e faltas de PDFs e gere o CSV do PJe-Calc.",
    href: "/extrator-de-ausencias/" as const,
  },
  {
    icon: Wallet,
    title: "FGTS Fácil",
    desc: "Analise o extrato de FGTS e os meses sem depósito por período.",
    href: "/fgts-facil/" as const,
  },
  {
    icon: Bot,
    title: "Impugnador",
    desc: "Valide a sentença contra os cálculos e gere o relatório de impugnação.",
    href: "/impugnador/" as const,
  },
  {
    icon: MessageSquare,
    title: "Chat CCT",
    desc: "Tire dúvidas de cálculo trabalhista com fontes rastreáveis.",
    href: "/chat-cct/" as const,
  },
] as const;

const EBOOK_TOPICS = [
  {
    icon: Calculator,
    title: "Sistema PJe-Calc",
    desc: "Parametrização, férias, faltas, histórico salarial e verbas proporcionais.",
  },
  {
    icon: Clock,
    title: "Jornada e horas extras",
    desc: "Hora sexagesimal e centesimal, adicional noturno, DSR e OJ 394.",
  },
  {
    icon: Scale,
    title: "Atualização monetária",
    desc: "Lei 14.905/2024, juros de mora e débitos da Fazenda Pública.",
  },
  {
    icon: FileCheck,
    title: "Liquidação e impugnação",
    desc: "Limites da sentença, valores da inicial e o art. 884 da CLT.",
  },
];

const STEPS = [
  {
    icon: CreditCard,
    title: "Escolha e pague",
    desc: "Escolha o pacote e pague com PIX ou cartão no checkout da Suíte Plus.",
  },
  {
    icon: Coins,
    title: "Receba os créditos",
    desc: "Os créditos (e o e-book, se você acrescentar) entram na sua conta após a compra.",
  },
  {
    icon: LogIn,
    title: "Use nas ferramentas",
    desc: "Entre na Suíte e gaste os créditos na ferramenta que precisar.",
  },
];

function linkDoCheckout(url: string, pacote: PacoteId, ebook: boolean, search: string): string {
  try {
    const destino = new URL(url);
    destino.searchParams.set("pacote", pacote);
    if (ebook) destino.searchParams.set("ebook", "1");
    if (search && search !== "?") {
      for (const [chave, valor] of new URLSearchParams(search).entries()) {
        if (!chave || chave === "pacote" || chave === "ebook") continue;
        if (!destino.searchParams.getAll(chave).includes(valor)) {
          destino.searchParams.append(chave, valor);
        }
      }
    }
    return destino.toString();
  } catch {
    return url;
  }
}

function CheckoutButton({
  checkoutUrl,
  pacote,
  label,
  variant = "solid",
  ebook = false,
}: {
  checkoutUrl: string;
  pacote: PacoteId;
  label: string;
  variant?: "solid" | "outline";
  ebook?: boolean;
}) {
  const [href, setHref] = useState(() => linkDoCheckout(checkoutUrl, pacote, ebook, ""));

  useEffect(() => {
    setHref(linkDoCheckout(checkoutUrl, pacote, ebook, window.location.search));
  }, [checkoutUrl, pacote, ebook]);

  const estilo =
    variant === "solid"
      ? "bg-gradient-cta text-primary-foreground shadow-cta hover:brightness-110"
      : "bg-white/5 text-white border border-white/25 hover:bg-white/10";

  return (
    <a
      href={href}
      data-url-params-only
      className={`group w-full inline-flex items-center justify-center gap-2 rounded-xl font-bold tracking-wide transition-all h-14 px-6 text-base ${estilo}`}
    >
      {label}
      <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
    </a>
  );
}

function PriceCard({
  checkoutUrl,
  pacote,
}: {
  checkoutUrl: string;
  pacote: (typeof PACOTES)[number];
}) {
  // Destaque visual só no pacote do meio; o selo aparece em quem tiver um.
  const principal = pacote.id === "intermediaria";
  return (
    <div
      className={`relative flex flex-col rounded-3xl p-7 border-2 ${
        principal
          ? "bg-slate-900 border-primary shadow-glow md:-translate-y-3"
          : "bg-slate-900/80 border-slate-700"
      }`}
    >
      {pacote.destaque && (
        <span
          className={`absolute -top-3.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider px-3.5 py-1.5 rounded-full whitespace-nowrap ${
            principal
              ? "bg-gradient-cta text-primary-foreground"
              : "bg-slate-700 text-white"
          }`}
        >
          <Star className="w-3.5 h-3.5" fill="currentColor" /> {pacote.destaque}
        </span>
      )}
      <p className="text-sm font-bold uppercase tracking-wider text-slate-300 mb-4">
        {pacote.nome}
      </p>
      <div className="flex items-baseline gap-2 mb-1">
        <span className="text-5xl font-black text-white">{pacote.creditos}</span>
        <span className="text-xl font-bold text-primary">créditos</span>
      </div>
      <div className="flex items-baseline gap-1 mb-6">
        <span className="text-lg font-bold text-slate-300">R$</span>
        <span className="text-4xl font-black text-white">{pacote.reais}</span>
        <span className="text-lg font-bold text-slate-300">,{pacote.centavos}</span>
      </div>
      <ul className="space-y-3 mb-8 flex-1">
        {ITENS_PACOTE.map((item) => (
          <li key={item} className="flex gap-3 text-sm text-slate-100">
            <span className="mt-0.5 w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5 text-primary" strokeWidth={3} />
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <CheckoutButton
        checkoutUrl={checkoutUrl}
        pacote={pacote.id}
        label={`Comprar ${pacote.creditos} créditos`}
        variant={principal ? "solid" : "outline"}
      />
    </div>
  );
}

function SectionTitle({ kicker, title, desc }: { kicker: string; title: string; desc?: string }) {
  return (
    <div className="text-center max-w-2xl mx-auto mb-12 md:mb-14">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary mb-3">{kicker}</p>
      <h2 className="text-3xl md:text-4xl font-black tracking-tight leading-tight mb-3 text-white">
        {title}
      </h2>
      {desc ? <p className="text-slate-300 text-base md:text-lg">{desc}</p> : null}
    </div>
  );
}

function Landing() {
  const { checkoutUrl } = Route.useLoaderData();
  useEffect(() => {
    void trackPromo1010Visit("page1");
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Hero + pacotes */}
      <section className="relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              "radial-gradient(ellipse at 50% -10%, oklch(0.7 0.19 38 / 0.28), transparent 55%)",
          }}
        />
        <div className="container mx-auto px-4 relative">
          <header className="flex items-center justify-between py-6">
            <p className="text-sm font-black tracking-wide text-white">
              Ensino Plus <span className="text-slate-400 font-medium">· Suíte Plus</span>
            </p>
            <a
              href="#pacotes"
              className="hidden sm:inline-flex text-sm font-semibold text-slate-200 hover:text-white transition"
            >
              Ver pacotes →
            </a>
          </header>

          <div className="max-w-3xl mx-auto text-center pt-8 pb-12 md:pt-14 md:pb-16">
            <div className="inline-flex items-center gap-2 bg-white/10 border border-white/20 rounded-full px-4 py-1.5 text-xs font-semibold text-white mb-6">
              <Coins className="w-4 h-4 text-primary" /> Recarga de créditos
            </div>
            <h1 className="text-4xl md:text-6xl font-black leading-[1.05] tracking-tight mb-6 text-white">
              Créditos para calcular <span className="text-primary">mais rápido</span>.
            </h1>
            <p className="text-lg md:text-xl text-slate-300 max-w-2xl mx-auto leading-relaxed">
              Um saldo para usar em todas as ferramentas de IA da Suíte Plus. Escolha o pacote e
              pague com PIX ou cartão.
            </p>
          </div>

          <div
            id="pacotes"
            className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto pb-16 md:pb-24 pt-4 scroll-mt-6"
          >
            {PACOTES.map((p) => (
              <PriceCard key={p.id} checkoutUrl={checkoutUrl} pacote={p} />
            ))}
            <a
              href="#ebook"
              className="md:col-span-3 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 rounded-2xl border border-yellow-400/50 bg-yellow-400/10 px-5 py-4 text-center hover:bg-yellow-400/15 transition"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-yellow-300">
                <BookOpen className="w-4 h-4" /> Oferta extra
              </span>
              <span className="text-sm md:text-base text-white">
                Na compra de qualquer pacote, acrescente o <strong>E-book PJe-Calc</strong> por
                apenas <strong className="text-yellow-300">R$ {EBOOK_VALOR}</strong>.
              </span>
            </a>
            <p className="md:col-span-3 flex items-center justify-center gap-2 text-sm text-slate-400">
              <ShieldCheck className="w-4 h-4" /> Pagamento seguro pelo checkout da Suíte Plus
            </p>
          </div>
        </div>
      </section>

      {/* Como funciona */}
      <section className="py-16 md:py-24 bg-slate-900 border-y border-slate-800">
        <div className="container mx-auto px-4">
          <SectionTitle kicker="Como funciona" title="Da compra ao cálculo em 3 passos" />
          <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {STEPS.map((step, i) => (
              <div
                key={step.title}
                className="relative bg-slate-950 border border-slate-800 rounded-2xl p-7"
              >
                <span className="absolute top-6 right-7 text-5xl font-black text-white/10">
                  {i + 1}
                </span>
                <div className="w-12 h-12 rounded-xl bg-primary/15 flex items-center justify-center mb-5">
                  <step.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-lg font-black mb-2 text-white">{step.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Ferramentas */}
      <section className="py-16 md:py-24">
        <div className="container mx-auto px-4">
          <SectionTitle
            kicker="Onde usar"
            title="Um saldo para todas as ferramentas"
            desc="Um login, as soluções de IA da Suíte para cálculo e produtividade trabalhista."
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 max-w-6xl mx-auto">
            {TOOLS.map((tool) => (
              <Link
                key={tool.title}
                to={tool.href}
                className="group bg-slate-900 border border-slate-800 rounded-2xl p-6 hover:border-primary/60 hover:-translate-y-1 transition-all"
              >
                <div className="w-11 h-11 rounded-xl bg-primary/15 flex items-center justify-center mb-4 group-hover:bg-gradient-cta transition">
                  <tool.icon className="w-5 h-5 text-primary group-hover:text-primary-foreground transition" />
                </div>
                <h3 className="text-base font-black mb-1.5 text-white">{tool.title}</h3>
                <p className="text-slate-300 text-sm leading-relaxed">{tool.desc}</p>
                <p className="mt-4 text-xs font-bold text-primary inline-flex items-center gap-1">
                  Conhecer{" "}
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                </p>
              </Link>
            ))}
            <a
              href="#pacotes"
              className="bg-gradient-cta text-primary-foreground rounded-2xl p-6 flex flex-col justify-between shadow-cta hover:brightness-110 transition"
            >
              <Coins className="w-8 h-8 mb-4" />
              <div>
                <p className="text-lg font-black leading-tight mb-1">
                  Pacotes a partir de R$ 29,90
                </p>
                <p className="text-sm text-white/90 inline-flex items-center gap-1">
                  Ver pacotes <ArrowRight className="w-4 h-4" />
                </p>
              </div>
            </a>
          </div>
        </div>
      </section>

      {/* E-book */}
      <section
        id="ebook"
        className="py-16 md:py-24 bg-slate-900 border-y border-slate-800 scroll-mt-6"
      >
        <div className="container mx-auto px-4">
          <div className="max-w-5xl mx-auto grid md:grid-cols-[240px_1fr] gap-10 md:gap-14 items-center">
            <div className="relative mx-auto">
              <div className="absolute -inset-6 bg-primary/15 rounded-full blur-2xl" />
              <img
                src={catalogoCover}
                alt="Capa do e-book Cálculos Trabalhistas Aplicados ao PJe-Calc, edição 2026"
                className="relative w-48 md:w-full drop-shadow-2xl rounded-md"
              />
            </div>
            <div>
              <div className="inline-flex items-center gap-2 bg-yellow-400/15 text-yellow-300 rounded-full px-3 py-1 text-xs font-bold mb-4">
                <BookOpen className="w-3.5 h-3.5" /> Oferta extra · + R$ {EBOOK_VALOR} em qualquer
                pacote
              </div>
              <h2 className="text-3xl md:text-4xl font-black tracking-tight leading-tight mb-3 text-white">
                Cálculos Trabalhistas Aplicados ao PJe-Calc
              </h2>
              <p className="text-slate-300 leading-relaxed mb-8">
                Edição 2026, do Prof. Vicelmo Alencar. O guia prático para liquidar sentenças no
                sistema oficial da Justiça do Trabalho, com a Lei 14.905/2024 já aplicada.
              </p>
              <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-5">
                {EBOOK_TOPICS.map((topic) => (
                  <li key={topic.title} className="flex gap-3">
                    <topic.icon className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-sm text-white">{topic.title}</p>
                      <p className="text-sm text-slate-300 leading-relaxed">{topic.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-8 max-w-sm">
                <CheckoutButton
                  checkoutUrl={checkoutUrl}
                  pacote="intermediaria"
                  ebook
                  label="Escolher pacote + e-book"
                />
                <p className="text-xs text-slate-400 mt-2">
                  O e-book já vem marcado; você escolhe o pacote no pagamento.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA final */}
      <section className="py-16 md:py-24">
        <div className="container mx-auto px-4">
          <div className="max-w-5xl mx-auto bg-slate-900 border-2 border-primary/50 rounded-3xl p-8 md:p-14 relative overflow-hidden">
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 90% 0%, oklch(0.7 0.19 38 / 0.25), transparent 50%)",
              }}
            />
            <div className="relative grid md:grid-cols-[1fr_auto] gap-8 items-center">
              <div className="text-center md:text-left">
                <h2 className="text-3xl md:text-4xl font-black leading-tight mb-3 text-white">
                  Pacotes a partir de <span className="text-primary">R$ 29,90</span>
                </h2>
                <p className="text-slate-300">
                  100, 350 ou 850 créditos. Acrescente o E-book PJe-Calc por R$ {EBOOK_VALOR}.
                </p>
              </div>
              <div className="w-full md:w-72 space-y-3">
                <CheckoutButton
                  checkoutUrl={checkoutUrl}
                  pacote="intermediaria"
                  label="Comprar 350 créditos"
                />
                <a
                  href="#pacotes"
                  className="w-full inline-flex items-center justify-center rounded-xl font-bold h-14 px-6 text-base bg-white/5 text-white border border-white/25 hover:bg-white/10 transition-all"
                >
                  Ver todos os pacotes
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-800 py-8 text-center text-sm text-slate-400">
        <div className="container mx-auto px-4">
          © 2026 Ensino Plus · Suíte Plus. Todos os direitos reservados.
        </div>
      </footer>
    </div>
  );
}
