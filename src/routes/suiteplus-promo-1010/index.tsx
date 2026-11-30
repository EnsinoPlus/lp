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
  Wallet,
} from "lucide-react";

export const Route = createFileRoute("/suiteplus-promo-1010/")({
  head: () => ({
    meta: [
      { title: "Créditos PlusCoin — 400 créditos + e-book por R$ 200 | Ensino Plus" },
      {
        name: "description",
        content:
          "Compre 400 créditos PlusCoin para usar em todas as ferramentas da SuitePlus e receba o e-book Cálculos Trabalhistas Aplicados ao PJe-Calc. R$ 200.",
      },
      { property: "og:title", content: "Ensino Plus — Créditos PlusCoin | 400 créditos + e-book" },
      {
        property: "og:description",
        content:
          "400 créditos PlusCoin + e-book do PJe-Calc por R$ 200,00 no checkout da SuitePlus.",
      },
    ],
  }),
  loader: async () => ({
    checkoutUrl: await getCreditsCheckoutUrl(),
  }),
  component: Landing,
});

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

const INCLUDED = [
  "400 créditos PlusCoin na sua conta SuitePlus",
  "Uso livre nas 7 ferramentas da Suite, com um só login",
  "E-book Cálculos Trabalhistas Aplicados ao PJe-Calc (ed. 2026)",
  "Créditos e e-book liberados na conta depois da compra",
];

const STEPS = [
  {
    icon: CreditCard,
    title: "Finalize a compra",
    desc: "O pagamento é feito no checkout seguro da SuitePlus.",
  },
  {
    icon: Coins,
    title: "Receba os créditos",
    desc: "Os 400 créditos e o e-book entram na sua conta após a compra.",
  },
  {
    icon: LogIn,
    title: "Use nas ferramentas",
    desc: "Entre na Suite e gaste os créditos na ferramenta que precisar.",
  },
];

function comParametrosDaPagina(url: string, search: string): string {
  if (!search || search === "?") return url;
  try {
    const destino = new URL(url);
    const atuais = new URLSearchParams(search);
    for (const [chave, valor] of atuais.entries()) {
      if (!chave) continue;
      if (!destino.searchParams.getAll(chave).includes(valor)) {
        destino.searchParams.append(chave, valor);
      }
    }
    return destino.toString();
  } catch {
    return url;
  }
}

function CheckoutButton({
  checkoutUrl,
  label = "Comprar créditos",
}: {
  checkoutUrl: string;
  label?: string;
}) {
  const [href, setHref] = useState(checkoutUrl);

  useEffect(() => {
    setHref(comParametrosDaPagina(checkoutUrl, window.location.search));
  }, [checkoutUrl]);

  return (
    <a
      href={href}
      data-url-params-only
      className="group w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-cta text-primary-foreground font-bold tracking-wide shadow-cta hover:brightness-110 transition-all h-14 px-6 text-base"
    >
      {label}
      <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
    </a>
  );
}

function PriceCard({ checkoutUrl }: { checkoutUrl: string }) {
  return (
    <div className="relative bg-card text-card-foreground rounded-3xl shadow-glow border border-border overflow-hidden">
      <div className="bg-gradient-cta h-1.5" />
      <div className="p-7 md:p-9">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
            <Coins className="w-6 h-6 text-primary" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Pacote de créditos
            </p>
            <p className="text-lg font-black leading-tight">400 PlusCoin + e-book</p>
          </div>
        </div>

        <div className="flex items-baseline gap-2 mb-1">
          <span className="text-lg font-bold text-muted-foreground">R$</span>
          <span className="text-6xl font-black tracking-tight">200</span>
          <span className="text-lg font-bold text-muted-foreground">,00</span>
        </div>
        <p className="text-sm text-muted-foreground mb-7">
          Pagamento único no checkout da SuitePlus.
        </p>

        <ul className="space-y-3 mb-8">
          {INCLUDED.map((item) => (
            <li key={item} className="flex gap-3 text-sm">
              <span className="mt-0.5 w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 text-primary" strokeWidth={3} />
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <CheckoutButton checkoutUrl={checkoutUrl} />

        <p className="mt-4 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="w-4 h-4" /> Compra segura pela SuitePlus
        </p>
      </div>
    </div>
  );
}

function SectionTitle({ kicker, title, desc }: { kicker: string; title: string; desc?: string }) {
  return (
    <div className="text-center max-w-2xl mx-auto mb-12 md:mb-14">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary mb-3">{kicker}</p>
      <h2 className="text-3xl md:text-4xl font-black tracking-tight leading-tight mb-3">{title}</h2>
      {desc ? <p className="text-muted-foreground text-base md:text-lg">{desc}</p> : null}
    </div>
  );
}

function Landing() {
  const { checkoutUrl } = Route.useLoaderData();
  useEffect(() => {
    void trackPromo1010Visit("page1");
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Hero */}
      <section className="bg-gradient-hero text-dark-foreground relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              "radial-gradient(circle at 85% 10%, oklch(0.7 0.19 38 / 0.28), transparent 45%), radial-gradient(circle at 10% 90%, oklch(0.62 0.22 25 / 0.2), transparent 50%)",
          }}
        />
        <div className="container mx-auto px-4 relative">
          <header className="flex items-center justify-between py-6">
            <p className="text-sm font-black tracking-wide">
              Ensino Plus <span className="text-white/40 font-medium">· SuitePlus</span>
            </p>
            <a
              href="#comprar"
              className="hidden sm:inline-flex text-sm font-semibold text-white/80 hover:text-white transition"
            >
              Comprar créditos →
            </a>
          </header>

          <div className="max-w-6xl mx-auto grid lg:grid-cols-[1.1fr_1fr] gap-12 lg:gap-16 items-center pt-6 pb-16 md:pt-10 md:pb-24">
            <div className="text-center lg:text-left">
              <div className="inline-flex items-center gap-2 bg-white/10 border border-white/15 rounded-full px-4 py-1.5 text-xs font-semibold mb-6">
                <Coins className="w-4 h-4 text-primary" /> Créditos PlusCoin
              </div>
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-black leading-[1.05] tracking-tight mb-6">
                Créditos para calcular <span className="text-primary">mais rápido</span>.
              </h1>
              <p className="text-lg md:text-xl text-white/70 mb-8 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                400 créditos para usar em todas as ferramentas de IA da SuitePlus, com o e-book do
                Prof. Vicelmo Alencar incluso.
              </p>

              <div className="grid grid-cols-3 gap-3 max-w-md mx-auto lg:mx-0">
                {[
                  { n: "400", l: "créditos" },
                  { n: "7", l: "ferramentas" },
                  { n: "1", l: "e-book" },
                ].map((s) => (
                  <div
                    key={s.l}
                    className="rounded-2xl bg-white/5 border border-white/10 px-3 py-4 text-center"
                  >
                    <div className="text-2xl md:text-3xl font-black text-white">{s.n}</div>
                    <div className="text-xs text-white/60 mt-1">{s.l}</div>
                  </div>
                ))}
              </div>
            </div>

            <div id="comprar" className="w-full max-w-md mx-auto lg:ml-auto scroll-mt-6">
              <PriceCard checkoutUrl={checkoutUrl} />
            </div>
          </div>
        </div>
      </section>

      {/* Como funciona */}
      <section className="py-16 md:py-24">
        <div className="container mx-auto px-4">
          <SectionTitle kicker="Como funciona" title="Da compra ao cálculo em 3 passos" />
          <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {STEPS.map((step, i) => (
              <div
                key={step.title}
                className="relative bg-card border border-border rounded-2xl p-7 shadow-card"
              >
                <span className="absolute top-6 right-7 text-5xl font-black text-foreground/5">
                  {i + 1}
                </span>
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-5">
                  <step.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-lg font-black mb-2">{step.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Ferramentas */}
      <section className="py-16 md:py-24 bg-secondary">
        <div className="container mx-auto px-4">
          <SectionTitle
            kicker="Onde usar"
            title="Um saldo para todas as ferramentas"
            desc="Um login, as soluções de IA da Suite para cálculo e produtividade trabalhista."
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 max-w-6xl mx-auto">
            {TOOLS.map((tool) => (
              <Link
                key={tool.title}
                to={tool.href}
                className="group bg-card border border-border rounded-2xl p-6 hover:border-primary/60 hover:-translate-y-1 hover:shadow-card transition-all"
              >
                <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-gradient-cta transition">
                  <tool.icon className="w-5 h-5 text-primary group-hover:text-primary-foreground transition" />
                </div>
                <h3 className="text-base font-black mb-1.5">{tool.title}</h3>
                <p className="text-muted-foreground text-sm leading-relaxed">{tool.desc}</p>
                <p className="mt-4 text-xs font-bold text-primary inline-flex items-center gap-1">
                  Conhecer{" "}
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                </p>
              </Link>
            ))}
            <a
              href="#comprar"
              className="bg-gradient-cta text-primary-foreground rounded-2xl p-6 flex flex-col justify-between shadow-cta hover:brightness-110 transition"
            >
              <Coins className="w-8 h-8 mb-4" />
              <div>
                <p className="text-lg font-black leading-tight mb-1">400 créditos por R$ 200</p>
                <p className="text-sm text-white/85 inline-flex items-center gap-1">
                  Comprar agora <ArrowRight className="w-4 h-4" />
                </p>
              </div>
            </a>
          </div>
        </div>
      </section>

      {/* E-book */}
      <section className="py-16 md:py-24">
        <div className="container mx-auto px-4">
          <div className="max-w-5xl mx-auto grid md:grid-cols-[240px_1fr] gap-10 md:gap-14 items-center">
            <div className="relative mx-auto">
              <div className="absolute -inset-6 bg-primary/10 rounded-full blur-2xl" />
              <img
                src={catalogoCover}
                alt="Capa do e-book Cálculos Trabalhistas Aplicados ao PJe-Calc, edição 2026"
                className="relative w-48 md:w-full drop-shadow-2xl rounded-md"
              />
            </div>
            <div>
              <div className="inline-flex items-center gap-2 bg-primary/10 text-primary rounded-full px-3 py-1 text-xs font-bold mb-4">
                <BookOpen className="w-3.5 h-3.5" /> Incluso no pacote
              </div>
              <h2 className="text-3xl md:text-4xl font-black tracking-tight leading-tight mb-3">
                Cálculos Trabalhistas Aplicados ao PJe-Calc
              </h2>
              <p className="text-muted-foreground leading-relaxed mb-8">
                Edição 2026, do Prof. Vicelmo Alencar. O guia prático para liquidar sentenças no
                sistema oficial da Justiça do Trabalho, com a Lei 14.905/2024 já aplicada.
              </p>
              <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-5">
                {EBOOK_TOPICS.map((topic) => (
                  <li key={topic.title} className="flex gap-3">
                    <topic.icon className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-sm">{topic.title}</p>
                      <p className="text-sm text-muted-foreground leading-relaxed">{topic.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* CTA final */}
      <section className="pb-16 md:pb-24">
        <div className="container mx-auto px-4">
          <div className="max-w-5xl mx-auto bg-gradient-hero text-dark-foreground rounded-3xl p-8 md:p-14 relative overflow-hidden">
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 90% 0%, oklch(0.7 0.19 38 / 0.3), transparent 50%)",
              }}
            />
            <div className="relative grid md:grid-cols-[1fr_auto] gap-8 items-center">
              <div className="text-center md:text-left">
                <h2 className="text-3xl md:text-4xl font-black leading-tight mb-3">
                  <span className="text-primary">400 créditos</span> + e-book por R$ 200,00
                </h2>
                <p className="text-white/70">
                  Recarregue sua conta e use os créditos na ferramenta que precisar.
                </p>
              </div>
              <div className="w-full md:w-72">
                <CheckoutButton checkoutUrl={checkoutUrl} label="Comprar agora" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-border py-8 text-center text-sm text-muted-foreground">
        <div className="container mx-auto px-4">
          © 2026 Ensino Plus · SuitePlus PlusCoin. Todos os direitos reservados.
        </div>
      </footer>
    </div>
  );
}
