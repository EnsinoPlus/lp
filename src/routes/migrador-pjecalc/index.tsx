import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useTrackedUrl } from "@/hooks/useSignupOrigin";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";
import { trackMetaCustomEvent } from "@/lib/meta-pixel";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Download,
  FileDown,
  FolderSearch,
  Infinity as InfinityIcon,
  Laptop,
  Layers,
  ListChecks,
  RotateCcw,
  ShieldCheck,
  Zap,
} from "lucide-react";

// Pagina de vendas do Migrador de calculos do PJe-Calc (programa para Windows).
// A compra acontece no Assinaturas (Pix ou cartao, com a conta da Suite) e o download na Suite.
const COMPRAR_URL =
  import.meta.env.VITE_MIGRADOR_COMPRAR_URL?.trim() || "https://assinaturas.ensinoplus.com.br";
const BAIXAR_URL =
  import.meta.env.VITE_MIGRADOR_BAIXAR_URL?.trim() || "https://suite.ensinoplus.com.br/migrador/";
const CADASTRO_URL =
  import.meta.env.VITE_SUITEPLUS_SIGNUP_URL?.trim() || "https://suiteplus.ensinoplus.com.br/";
const WHATSAPP_URL = "https://wa.me/5585996641461";
const PRECO = import.meta.env.VITE_MIGRADOR_PRECO?.trim() || "50";

export const Route = createFileRoute("/migrador-pjecalc/")({
  head: () => ({
    meta: [
      { title: "Migrador PJe-Calc — Leve seus cálculos antigos para a versão nova | Ensino Plus" },
      {
        name: "description",
        content:
          "Programa para Windows que leva os cálculos das instalações antigas do PJe-Calc para a versão nova, em lote, com pisos salariais e vale-transporte. Licença vitalícia.",
      },
      { property: "og:title", content: "Migrador PJe-Calc — Ensino Plus" },
      {
        property: "og:description",
        content: "Seus cálculos antigos na versão nova do PJe-Calc, em poucos cliques.",
      },
      { property: "og:image", content: "/migrador/og.jpg" },
    ],
  }),
  component: Landing,
});

function CTA({
  href,
  children,
  evento,
  variante = "cheio",
  grande = false,
}: {
  href: string;
  children: React.ReactNode;
  evento: string;
  variante?: "cheio" | "contorno";
  grande?: boolean;
}) {
  const base = grande ? "px-8 py-5 text-lg md:text-xl" : "px-6 py-4 text-base";
  const estilo =
    variante === "cheio"
      ? "bg-gradient-cta text-primary-foreground shadow-cta hover:brightness-110"
      : "border-2 border-white/40 text-white hover:border-primary hover:text-primary";
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={() => trackMetaCustomEvent(evento)}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-bold uppercase tracking-wide transition-all ${base} ${estilo}`}
    >
      {children}
    </a>
  );
}

function Pergunta({ q, a, aberta = false }: { q: string; a: string; aberta?: boolean }) {
  const [open, setOpen] = useState(aberta);
  return (
    <div className="bg-card border-2 border-border rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between gap-4 p-5 text-left font-bold hover:bg-accent/50 transition"
      >
        <span>{q}</span>
        <ChevronDown
          className={`w-5 h-5 flex-shrink-0 text-primary transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && <div className="px-5 pb-5 text-muted-foreground leading-relaxed">{a}</div>}
    </div>
  );
}

const RECURSOS = [
  {
    icon: Layers,
    title: "Migra em lote",
    desc: "Todos os cálculos de uma ou de várias instalações antigas de uma vez, sem exportar e importar um por um.",
  },
  {
    icon: ListChecks,
    title: "Leva os seus cadastros",
    desc: "Pisos salariais (salário da categoria) e vale-transporte que você cadastrou vão junto. As tabelas de índices da versão nova não são tocadas.",
  },
  {
    icon: FolderSearch,
    title: "Acha tudo sozinho",
    desc: "Procura as instalações do PJe-Calc no computador e mostra a versão e quantos cálculos cada uma tem.",
  },
  {
    icon: ShieldCheck,
    title: "Simula antes de gravar",
    desc: "Rode a simulação para ver o que vai acontecer. Nada é gravado até você clicar em Migrar.",
  },
  {
    icon: RotateCcw,
    title: "Cópia de segurança",
    desc: "Antes de gravar, faz cópia da pasta .dados do destino. Se algo der errado, restaura sozinho.",
  },
  {
    icon: FileDown,
    title: "Exporta para .pjc",
    desc: "Gera o .pjc de cálculos de qualquer versão, em lote, sem precisar abrir o PJe-Calc.",
  },
];

const PASSOS = [
  { n: "01", t: "Compre e baixe", d: "Pague por Pix ou cartão com a sua conta da Suite e baixe o programa para Windows." },
  { n: "02", t: "Procure no computador", d: "Entre com a conta da Suite. O Migrador acha as instalações antigas e a nova." },
  { n: "03", t: "Simule", d: "Confira o destino (a versão que você usa no dia a dia) e simule. Nada é gravado." },
  { n: "04", t: "Migre", d: "Feche o PJe-Calc e clique em Migrar. O relatório mostra o número antigo e o novo de cada cálculo." },
];

const PERGUNTAS = [
  {
    q: "Preciso pagar todo mês?",
    a: "Não. É uma compra única com licença vitalícia, válida para até 2 computadores.",
  },
  {
    q: "De quais versões ele migra?",
    a: "Das instalações antigas do PJe-Calc (versões 2.x) para a versão nova que você usa hoje. Ele mostra a versão de cada instalação encontrada.",
  },
  {
    q: "Os cálculos que já estão na versão nova são alterados?",
    a: "Não. Os cálculos que já estão no destino continuam como estão. Pode rodar de novo: ele só leva o que falta.",
  },
  {
    q: "E se der algum problema durante a migração?",
    a: "Antes de gravar, o Migrador faz uma cópia de segurança da pasta .dados do PJe-Calc de destino e, se algo der errado, restaura sozinho. Recomendamos guardar também a sua própria cópia.",
  },
  {
    q: "Como acho o cálculo depois de migrar?",
    a: "O número do cálculo muda na versão nova. No fim, o relatório mostra o número antigo e o novo de cada um; no PJe-Calc, use Buscar Cálculo com o número novo.",
  },
  {
    q: "O que preciso para usar?",
    a: "Windows 64 bits, o PJe-Calc instalado (antigo e novo), internet para confirmar a licença e uma conta na Suite Plus (o cadastro é gratuito).",
  },
  {
    q: "O Windows mostrou \"O Windows protegeu o computador\". E agora?",
    a: "Clique em Mais informações e depois em Executar assim mesmo. O aviso aparece porque o programa não tem assinatura digital.",
  },
  {
    q: "É uma ferramenta oficial?",
    a: "Não. O Migrador é uma ferramenta da Ensino Plus, não oficial do CSJT.",
  },
  {
    q: "Troquei de computador. Perdi a licença?",
    a: "Não. Fale com o suporte da Ensino Plus pelo WhatsApp e liberamos o computador antigo.",
  },
];

function Landing() {
  const comprar = useTrackedUrl(COMPRAR_URL);
  const cadastro = useTrackedUrl(CADASTRO_URL);

  return (
    <div className="min-h-screen bg-background">
      {/* HERO */}
      <section className="bg-gradient-hero text-dark-foreground relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "radial-gradient(circle at 85% 10%, oklch(0.7 0.19 38 / 0.45), transparent 50%), radial-gradient(circle at 0% 100%, oklch(0.7 0.19 38 / 0.25), transparent 50%)",
          }}
        />
        <div className="container mx-auto px-4 py-12 md:py-20 relative">
          <div className="grid lg:grid-cols-2 gap-10 items-center max-w-6xl mx-auto">
            <div>
              <div className="inline-flex items-center gap-2 bg-primary/20 text-primary border border-primary/40 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wider mb-6">
                <Laptop className="w-4 h-4" /> Novo · Programa para Windows
              </div>
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-black leading-[1.05] mb-6">
                Seus cálculos antigos <span className="text-primary">na versão nova</span> do PJe-Calc.
              </h1>
              <p className="text-lg md:text-xl text-white/80 mb-8 leading-relaxed">
                Atualizou o PJe-Calc e os cálculos ficaram presos na instalação antiga? O{" "}
                <strong className="text-white">Migrador PJe-Calc</strong> leva todos de uma vez, com os pisos
                salariais e o vale-transporte que você cadastrou.
              </p>
              <div className="flex flex-wrap items-end gap-3 mb-8">
                <span className="text-white/70 text-lg">Licença vitalícia por</span>
                <span className="text-5xl md:text-6xl font-black text-primary leading-none">R$ {PRECO}</span>
                <span className="text-white/60 text-sm pb-1">pagamento único · até 2 computadores</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <CTA href={comprar} evento="MIGRADOR_COMPRAR" grande>
                  <Zap className="w-5 h-5" /> Comprar o Migrador
                </CTA>
                <CTA href={BAIXAR_URL} evento="MIGRADOR_BAIXAR" variante="contorno" grande>
                  <Download className="w-5 h-5" /> Baixar
                </CTA>
              </div>
              <div className="flex flex-wrap gap-5 mt-8 text-sm text-white/70">
                <span className="flex items-center gap-2">
                  <InfinityIcon className="w-5 h-5 text-success" /> Sem mensalidade
                </span>
                <span className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-success" /> Cópia de segurança automática
                </span>
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-success" /> Pix ou cartão
                </span>
              </div>
            </div>
            <div className="relative">
              <div className="absolute -inset-3 bg-primary/30 blur-2xl rounded-3xl" />
              <img
                src="/migrador/tela.jpg"
                alt="Tela do Migrador de cálculos do PJe-Calc migrando cálculos com barra de progresso"
                className="relative rounded-2xl border-4 border-white/10 shadow-2xl w-full"
                width={982}
                height={790}
              />
            </div>
          </div>
        </div>
      </section>

      {/* DE -> PARA */}
      <section className="bg-dark text-dark-foreground py-12 border-y-4 border-primary">
        <div className="container mx-auto px-4 max-w-4xl">
          <div className="grid md:grid-cols-[1fr_auto_1fr] gap-6 items-center">
            <div className="bg-white/5 border border-white/15 rounded-2xl p-6 text-center">
              <p className="text-xs font-bold tracking-widest text-white/50">DE</p>
              <p className="text-3xl md:text-4xl font-black mt-1">Versões antigas</p>
              <p className="text-sm text-white/60 mt-1">quantas instalações você tiver</p>
            </div>
            <ArrowRight className="w-10 h-10 text-primary mx-auto rotate-90 md:rotate-0" />
            <div className="bg-gradient-cta rounded-2xl p-6 text-center text-primary-foreground">
              <p className="text-xs font-bold tracking-widest opacity-80">PARA</p>
              <p className="text-3xl md:text-4xl font-black mt-1">Versão nova</p>
              <p className="text-sm opacity-80 mt-1">a que você usa no dia a dia</p>
            </div>
          </div>
        </div>
      </section>

      {/* DOR */}
      <section className="py-16 md:py-20 bg-secondary">
        <div className="container mx-auto px-4 max-w-4xl text-center">
          <span className="text-primary font-bold uppercase text-sm tracking-wider">O problema</span>
          <h2 className="text-3xl md:text-5xl font-black mt-2 mb-6">
            Exportar e importar cálculo por cálculo toma o dia inteiro
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            Cada versão do PJe-Calc tem o seu próprio banco. Quem atualiza fica com dezenas (às vezes centenas) de
            cálculos espalhados em instalações antigas, e os cadastros de pisos salariais e vale-transporte ficam para
            trás. O Migrador resolve isso de uma vez, sem você abrir cálculo nenhum.
          </p>
        </div>
      </section>

      {/* RECURSOS */}
      <section className="py-16 md:py-24">
        <div className="container mx-auto px-4">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <span className="text-primary font-bold uppercase text-sm tracking-wider">O programa</span>
            <h2 className="text-3xl md:text-5xl font-black mt-2 mb-4">Tudo o que ele faz por você</h2>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
            {RECURSOS.map((f) => (
              <div
                key={f.title}
                className="group bg-card border-2 border-border rounded-2xl p-7 hover:border-primary hover:shadow-card transition-all"
              >
                <div className="w-12 h-12 rounded-xl bg-gradient-cta flex items-center justify-center text-primary-foreground mb-4 group-hover:scale-110 transition">
                  <f.icon className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold mb-2">{f.title}</h3>
                <p className="text-muted-foreground leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PASSO A PASSO */}
      <section className="py-16 md:py-20 bg-accent">
        <div className="container mx-auto px-4 max-w-5xl">
          <div className="text-center mb-12">
            <span className="text-primary font-bold uppercase text-sm tracking-wider">Passo a passo</span>
            <h2 className="text-3xl md:text-5xl font-black mt-2">Em quatro passos</h2>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {PASSOS.map((s) => (
              <div key={s.n} className="flex gap-5 bg-card border-2 border-border rounded-2xl p-6">
                <div className="w-14 h-14 rounded-xl bg-dark text-primary font-black text-xl flex items-center justify-center flex-shrink-0">
                  {s.n}
                </div>
                <div>
                  <h3 className="text-lg font-bold mb-1">{s.t}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">{s.d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* OFERTA */}
      <section className="py-16 md:py-24 bg-secondary">
        <div className="container mx-auto px-4 max-w-xl">
          <div className="bg-card border-4 border-primary rounded-3xl p-8 md:p-10 text-center shadow-card">
            <span className="text-primary font-bold uppercase text-sm tracking-wider">Licença vitalícia</span>
            <h2 className="text-3xl md:text-4xl font-black mt-2">Migrador PJe-Calc</h2>
            <p className="text-6xl md:text-7xl font-black text-primary my-6">R$ {PRECO}</p>
            <p className="text-muted-foreground mb-6">pagamento único, por Pix ou cartão</p>
            <ul className="text-left space-y-3 mb-8">
              {[
                "Use para sempre, sem mensalidade",
                "Até 2 computadores",
                "Migração em lote com pisos e vale-transporte",
                "Exportação de cálculos para .pjc",
                "Suporte pelo WhatsApp",
              ].map((t) => (
                <li key={t} className="flex gap-3 items-start">
                  <CheckCircle2 className="w-5 h-5 text-success flex-shrink-0 mt-0.5" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
            <CTA href={comprar} evento="MIGRADOR_COMPRAR" grande>
              <Zap className="w-5 h-5" /> Comprar agora
            </CTA>
            <p className="text-sm text-muted-foreground mt-5">
              A compra usa a sua conta da Suite Plus. Ainda não tem?{" "}
              <a href={cadastro} target="_blank" rel="noreferrer" className="text-primary font-semibold underline">
                Crie grátis
              </a>
              .
            </p>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-16 md:py-24">
        <div className="container mx-auto px-4 max-w-3xl">
          <div className="text-center mb-12">
            <span className="text-primary font-bold uppercase text-sm tracking-wider">Dúvidas frequentes</span>
            <h2 className="text-3xl md:text-5xl font-black mt-2">Perguntas frequentes</h2>
          </div>
          <div className="space-y-3">
            {PERGUNTAS.map((p, i) => (
              <Pergunta key={p.q} {...p} aberta={i === 0} />
            ))}
          </div>
        </div>
      </section>

      {/* CTA FINAL */}
      <section className="py-20 bg-gradient-hero text-dark-foreground relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage: "radial-gradient(circle at 50% 50%, oklch(0.7 0.19 38 / 0.5), transparent 60%)",
          }}
        />
        <div className="container mx-auto px-4 relative text-center max-w-3xl">
          <h2 className="text-3xl md:text-5xl font-black mb-5 leading-tight">
            Atualize o PJe-Calc <span className="text-primary">sem deixar nenhum cálculo para trás</span>
          </h2>
          <p className="text-lg md:text-xl text-white/80 mb-10">
            Licença vitalícia por R$ {PRECO}. Baixe, simule e migre em poucos minutos.
          </p>
          <CTA href={comprar} evento="MIGRADOR_COMPRAR" grande>
            <Zap className="w-5 h-5" /> Comprar o Migrador
          </CTA>
          <p className="text-xs text-white/50 mt-8">
            Ferramenta da Ensino Plus, não oficial do CSJT. Requer Windows 64 bits.
          </p>
        </div>
      </section>

      <footer className="bg-dark text-white/60 py-8 text-center text-sm">
        <div className="container mx-auto px-4">© 2026 Ensino Plus · Migrador PJe-Calc. Todos os direitos reservados.</div>
      </footer>

      <WhatsAppFloat href={WHATSAPP_URL} label="Dúvidas? Fale no WhatsApp" event="MIGRADOR_WHATSAPP" />
    </div>
  );
}
