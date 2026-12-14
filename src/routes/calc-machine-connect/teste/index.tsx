import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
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
  const [verSenha, setVerSenha] = useState(false);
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

  // Salva o contato enquanto a pessoa digita (a senha nunca vai junto), para não perder
  // quem desiste antes de clicar. Também salva ao sair da página.
  const ultimoSalvo = useRef("");
  const salvarRascunho = useRef(() => {});
  salvarRascunho.current = () => {
    if (pronto) return;
    const em = email.trim().toLowerCase();
    const tel = telefone.replace(/\D/g, "");
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em);
    if (!emailOk && tel.length < 10) return;
    const dados = { nome: nome.trim(), email: emailOk ? em : undefined, telefone: tel.length >= 10 ? tel : undefined };
    const chave = JSON.stringify(dados);
    if (chave === ultimoSalvo.current) return;
    ultimoSalvo.current = chave;
    saveCmcPartial({ form: "checkout", ...dados, planoLabel: "Teste grátis 2 dias", dados: { tipo: "teste-gratis" } });
  };
  useEffect(() => {
    const t = setTimeout(() => salvarRascunho.current(), 900);
    return () => clearTimeout(t);
  }, [nome, email, telefone]);
  useEffect(() => {
    const aoSair = () => salvarRascunho.current();
    window.addEventListener("pagehide", aoSair);
    return () => window.removeEventListener("pagehide", aoSair);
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
    "w-full rounded-xl border-[1.5px] border-[#E2DCCD] bg-[#FBFAF6] px-4 py-3 text-[#0F1F1A] outline-none transition focus:border-[#E8552B] focus:bg-white focus:ring-4 focus:ring-[#E8552B]/15";
  const rotulo = "mb-1.5 block text-sm font-semibold";

  return (
    <div className="tg min-h-screen bg-[#F3EFE6] text-[#0F1F1A]">
      <style>{TG_CSS}</style>
      <header className="bg-[#0F1F1A] px-5 py-4 text-[#F3EFE6]">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <a href="/calc-machine-connect" className="font-bold tracking-tight">
            calc machine <span className="text-[#E8552B]">connect</span>
          </a>
          <span className="text-sm opacity-85">Sem cartão de crédito</span>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl items-start gap-10 px-5 py-10 md:grid-cols-[1fr_440px] md:py-16">
        <section>
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-sm font-semibold text-[#E8552B] ring-1 ring-[#F1B9A6]">
            <span className="tg-ponto" aria-hidden="true" /> 2 dias grátis
          </span>
          <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight md:text-[2.6rem]">
            Teste o Calc Machine Connect sem pagar nada.
          </h1>
          <p className="mt-4 max-w-[52ch] text-lg text-[#5C6B64]">
            Entregue a sentença à sua IA e receba o arquivo .pjc pronto para abrir no PJe-Calc.
          </p>

          <h2 className="mt-9 text-base font-bold">Como funciona o teste</h2>
          <ol className="tg-passos mt-4">
            {[
              ["Crie sua conta", "Leva menos de 1 minuto, aqui ao lado."],
              ["Ative o teste na Suite", "Um clique libera 2 dias de acesso completo."],
              ["Envie uma sentença", "Sua IA monta o cálculo e devolve o .pjc."],
            ].map(([t, d], i) => (
              <li key={t} className={pronto && i === 0 ? "feito" : ""}>
                <span className="n">{i + 1}</span>
                <div>
                  <strong>{t}</strong>
                  <p>{d}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-sm text-[#5C6B64]">
            Funciona na Muse (Meta, gratuita), Claude, ChatGPT e Gemini.
          </p>
        </section>

        <section className="rounded-[20px] border border-[#E2DCCD] bg-white p-6 md:p-8">
          {pronto ? (
            <div className="tg-entra text-center">
              <svg className="tg-ok mx-auto" viewBox="0 0 84 84" aria-hidden="true">
                <circle cx="42" cy="42" r="38" />
                <path d="M26 43l11 11 21-23" />
              </svg>
              <h2 className="mt-3 text-2xl font-bold">Conta criada</h2>
              <p className="mt-1 text-[#5C6B64]">Faltam dois passos para usar.</p>
              <ol className="mt-5 list-decimal space-y-2 pl-5 text-left">
                <li>
                  Confirme seu e-mail pelo link que enviamos para <strong>{email.trim().toLowerCase()}</strong>.
                </li>
                <li>Entre na Suite com esse e-mail e a senha que você criou, e ative o teste.</li>
              </ol>
              <a
                href={ativar}
                className="tg-botao mt-6 block rounded-xl bg-[#E8552B] px-5 py-4 text-center font-bold text-white"
              >
                Ativar meu teste grátis
              </a>
            </div>
          ) : (
            <form onSubmit={enviar} noValidate className="space-y-4">
              <h2 className="text-xl font-bold">Crie sua conta grátis</h2>
              <div>
                <label className={rotulo} htmlFor="t-nome">Nome completo</label>
                <input id="t-nome" className={campo} value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" />
              </div>
              <div>
                <label className={rotulo} htmlFor="t-email">E-mail</label>
                <input id="t-email" type="email" className={campo} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </div>
              <div>
                <label className={rotulo} htmlFor="t-tel">WhatsApp <span className="font-normal text-[#5C6B64]">com DDD</span></label>
                <input id="t-tel" type="tel" inputMode="tel" className={campo} value={telefone} onChange={(e) => setTelefone(e.target.value)} autoComplete="tel" placeholder="(85) 99999-9999" />
              </div>
              <div>
                <label className={rotulo} htmlFor="t-senha">Crie uma senha</label>
                <div className="relative">
                  <input id="t-senha" type={verSenha ? "text" : "password"} className={`${campo} pr-20`} value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" placeholder="Mínimo 6 caracteres" />
                  <button type="button" onClick={() => setVerSenha((v) => !v)} className="absolute inset-y-0 right-2 my-auto h-9 rounded-lg px-3 text-sm font-semibold text-[#5C6B64] hover:text-[#0F1F1A]" aria-pressed={verSenha}>
                    {verSenha ? "Ocultar" : "Mostrar"}
                  </button>
                </div>
              </div>
              {erro ? <p className="tg-entra rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{erro}</p> : null}
              {/já tem conta/.test(erro) ? (
                <a href={ativar} className="block text-center text-sm font-semibold text-[#E8552B] underline">
                  Entrar na Suite e ativar o teste
                </a>
              ) : null}
              <button
                type="submit"
                disabled={enviando}
                className="tg-botao flex w-full items-center justify-center gap-2 rounded-xl bg-[#E8552B] px-5 py-4 font-bold text-white disabled:opacity-70"
              >
                {enviando ? <span className="tg-gira" aria-hidden="true" /> : null}
                {enviando ? "Criando sua conta…" : "Começar meu teste grátis"}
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

const TG_CSS = `
.tg-ponto { width:8px; height:8px; border-radius:50%; background:#E8552B; animation:tgPulso 1.6s infinite; }
@keyframes tgPulso { 0% { box-shadow:0 0 0 0 rgba(232,85,43,.5) } 70% { box-shadow:0 0 0 9px rgba(232,85,43,0) } 100% { box-shadow:0 0 0 0 rgba(232,85,43,0) } }
.tg-passos { list-style:none; margin:16px 0 0; padding:0; position:relative; }
.tg-passos li:not(:last-child)::before { content:""; position:absolute; left:15px; top:32px; bottom:0; width:2px; background:#E2DCCD; }
.tg-passos li { position:relative; display:flex; gap:14px; padding:0 0 18px; }
.tg-passos .n { position:relative; z-index:1; width:32px; height:32px; flex:0 0 32px; border-radius:50%; display:grid; place-items:center; background:#fff; border:2px solid #E2DCCD; font-weight:700; font-size:.85rem; transition:background .4s, border-color .4s, color .4s; }
.tg-passos li:first-child .n { border-color:#E8552B; color:#E8552B; }
.tg-passos li.feito .n { background:#E8552B; color:#fff; }
.tg-passos p { margin:2px 0 0; color:#5C6B64; font-size:.94rem; }
.tg-botao { box-shadow:0 10px 24px -12px rgba(232,85,43,.8); transition:transform .15s; }
.tg-botao:hover { transform:translateY(-1px); }
.tg-botao:active { transform:translateY(1px); }
.tg-gira { width:18px; height:18px; border-radius:50%; border:2.5px solid rgba(255,255,255,.45); border-top-color:#fff; animation:tgGira .7s linear infinite; }
@keyframes tgGira { to { transform:rotate(360deg) } }
.tg-entra { animation:tgEntra .45s cubic-bezier(.2,.8,.2,1); }
@keyframes tgEntra { from { opacity:0; transform:translateY(8px) } to { opacity:1; transform:none } }
.tg-ok { width:76px; height:76px; }
.tg-ok circle { stroke:#1B7A46; stroke-width:4; fill:none; stroke-dasharray:240; stroke-dashoffset:240; animation:tgTraco .7s ease-out forwards; }
.tg-ok path { stroke:#1B7A46; stroke-width:5; fill:none; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:60; stroke-dashoffset:60; animation:tgTraco .45s .55s ease-out forwards; }
@keyframes tgTraco { to { stroke-dashoffset:0 } }
@media (prefers-reduced-motion: reduce) { .tg *, .tg *::before { animation:none !important; transition:none !important; } .tg-ok circle, .tg-ok path { stroke-dashoffset:0; } }
`;
