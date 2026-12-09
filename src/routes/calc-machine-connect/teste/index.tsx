import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { signupSuitePlus } from "@/lib/suiteplus-signup";
import { isSupabaseConfigured } from "@/lib/supabase";
import { trackMeta } from "@/lib/meta-pixel";
import { trackCmcEvent } from "@/lib/cmc-events";
import { saveCmcPartial } from "@/lib/cmc-checkout-db";

// Teste grátis do Calc Machine Connect: cria a conta da Suite Plus aqui mesmo (mesmo cadastro de
// suiteplus.ensinoplus.com.br/register), para medir o início do teste no Pixel e na Conversions API
// e guardar as UTMs do lead. Depois a pessoa ativa o teste na Suite.

const ATIVAR_TESTE_URL = "https://suite.ensinoplus.com.br/?app=assinaturas";

export const Route = createFileRoute("/calc-machine-connect/teste/")({
  head: () => ({
    meta: [
      { title: "Teste grátis por 2 dias | Calc Machine Connect" },
      {
        name: "description",
        content:
          "Crie sua conta grátis e teste o Calc Machine Connect por 2 dias: sua IA monta o cálculo trabalhista no PJe-Calc.",
      },
    ],
  }),
  component: TesteGratis,
});

function TesteGratis() {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [ativar, setAtivar] = useState(ATIVAR_TESTE_URL);

  useEffect(() => {
    trackCmcEvent("PageView");
    trackMeta("ViewContent", {
      content_name: "Calc Machine Connect - Teste grátis",
      content_category: "teste-gratis",
      content_ids: ["calc-machine-connect"],
      content_type: "product",
    });
    // Leva as UTMs para o app da Suite também.
    const q = new URLSearchParams(location.search);
    const utm = new URLSearchParams();
    q.forEach((v, k) => {
      if (/^utm_/i.test(k) || k === "fbclid" || k === "gclid") utm.set(k, v);
    });
    if (utm.toString()) setAtivar(`${ATIVAR_TESTE_URL}&${utm.toString()}`);
  }, []);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro("");
    const em = email.trim().toLowerCase();
    const tel = telefone.replace(/\D/g, "");
    if (nome.trim().length < 3) return setErro("Informe seu nome completo.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return setErro("Informe um e-mail válido.");
    if (tel.length < 10) return setErro("Informe seu WhatsApp com DDD.");
    if (senha.length < 6) return setErro("A senha precisa ter pelo menos 6 caracteres.");
    if (!isSupabaseConfigured()) return setErro("Cadastro indisponível agora. Tente em instantes.");
    setEnviando(true);
    // Guarda o contato (com UTMs) antes, para não perder o lead se o cadastro falhar.
    saveCmcPartial({
      form: "checkout",
      nome: nome.trim(),
      email: em,
      telefone: tel,
      planoLabel: "Teste grátis 2 dias",
      dados: { tipo: "teste-gratis" },
    });
    try {
      await signupSuitePlus({
        email: em,
        password: senha,
        fullName: nome,
        phone: tel,
        defaultOrigin: "connect-teste",
      });
      const user = { email: em, phone: tel, name: nome };
      trackMeta(
        "CompleteRegistration",
        { content_name: "Calc Machine Connect - Teste grátis", status: "teste-gratis", currency: "BRL", value: 0 },
        { user },
      );
      trackMeta(
        "StartTrial",
        { content_name: "Calc Machine Connect", currency: "BRL", value: 0, predicted_ltv: 970 },
        { user },
      );
      trackCmcEvent("TesteGratis", { etapa: "cadastrou" });
      setPronto(true);
      window.scrollTo({ top: 0 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Não foi possível criar a conta.";
      setErro(
        /já está cadastrado/i.test(msg)
          ? "Este e-mail já tem conta na Suite. Entre com ele para ativar o teste."
          : msg,
      );
      if (/já está cadastrado/i.test(msg)) trackCmcEvent("TesteGratis", { etapa: "ja-tinha-conta" });
    } finally {
      setEnviando(false);
    }
  };

  const campo =
    "w-full rounded-lg border border-[#ddd6c6] bg-white px-4 py-3 text-[#0F1F1A] outline-none focus:border-[#E8552B] focus:ring-2 focus:ring-[#E8552B]/25";

  return (
    <div className="min-h-screen bg-[#F3EFE6] text-[#0F1F1A]">
      <header className="bg-[#0F1F1A] px-4 py-4 text-[#F3EFE6]">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <a href="/calc-machine-connect" className="font-bold tracking-tight">
            calc machine <span className="text-[#E8552B]">connect</span>
          </a>
          <a href="/calc-machine-connect#planos" className="text-sm underline opacity-90">
            Ver planos
          </a>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-10 px-4 py-10 md:grid-cols-2 md:py-16">
        <section>
          <p className="mb-2 text-xs font-bold uppercase tracking-[.14em] text-[#E8552B]">
            Teste grátis por 2 dias
          </p>
          <h1 className="text-3xl font-bold leading-tight md:text-4xl">
            Teste o Calc Machine Connect sem pagar nada.
          </h1>
          <p className="mt-4 text-lg text-[#5C6B64]">
            Entregue a sentença à sua IA e receba o arquivo .pjc pronto para abrir no PJe-Calc.
          </p>
          <ul className="mt-6 space-y-3">
            {[
              "2 dias de acesso completo ao Connect",
              "Sem cartão de crédito",
              "Funciona na Muse (Meta, gratuita), Claude, ChatGPT e Gemini",
              "Arquivo .pjc pronto para o PJe-Calc",
            ].map((t) => (
              <li key={t} className="flex gap-3">
                <span className="font-extrabold text-[#E8552B]">✓</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-[#ddd6c6] bg-white p-6 shadow-sm md:p-8">
          {pronto ? (
            <div>
              <h2 className="text-2xl font-bold">Conta criada! 🎉</h2>
              <ol className="mt-4 list-decimal space-y-2 pl-5 text-[#0F1F1A]">
                <li>
                  Confirme seu e-mail pelo link que enviamos para <strong>{email.trim().toLowerCase()}</strong>.
                </li>
                <li>Entre na Suite com esse e-mail e a senha que você criou.</li>
                <li>Ative o teste grátis do Calc Machine Connect.</li>
              </ol>
              <a
                href={ativar}
                className="mt-6 block rounded-xl bg-[#E8552B] px-5 py-4 text-center font-bold text-white hover:opacity-90"
              >
                Ativar meu teste grátis
              </a>
            </div>
          ) : (
            <form onSubmit={enviar} noValidate className="space-y-4">
              <h2 className="text-xl font-bold">Crie sua conta grátis</h2>
              <div>
                <label className="mb-1 block text-sm font-semibold" htmlFor="t-nome">Nome completo</label>
                <input id="t-nome" className={campo} value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold" htmlFor="t-email">E-mail</label>
                <input id="t-email" type="email" className={campo} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold" htmlFor="t-tel">WhatsApp com DDD</label>
                <input id="t-tel" type="tel" className={campo} value={telefone} onChange={(e) => setTelefone(e.target.value)} autoComplete="tel" placeholder="(85) 99999-9999" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold" htmlFor="t-senha">Crie uma senha</label>
                <input id="t-senha" type="password" className={campo} value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" placeholder="Mínimo 6 caracteres" />
              </div>
              {erro ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p> : null}
              {/já tem conta/.test(erro) ? (
                <a href={ativar} className="block text-center text-sm font-semibold text-[#E8552B] underline">
                  Entrar na Suite e ativar o teste
                </a>
              ) : null}
              <button
                type="submit"
                disabled={enviando}
                className="w-full rounded-xl bg-[#E8552B] px-5 py-4 font-bold text-white hover:opacity-90 disabled:opacity-60"
              >
                {enviando ? "Criando sua conta..." : "Começar meu teste grátis"}
              </button>
              <p className="text-center text-xs text-[#5C6B64]">
                Mesma conta da Suite Plus. Use o mesmo e-mail se depois for assinar.
              </p>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
