import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { recordCmcCheckout, saveCmcPartial } from "@/lib/cmc-checkout-db";
import { getStoredSignupOrigin, normalizeOriginCode } from "@/lib/signup-origin";
import { linkOferta, precoConfere } from "@/lib/tabela-precos";
import { trackCmcEvent } from "@/lib/cmc-events";
import { trackMeta } from "@/lib/meta-pixel";

// Página de assinatura do Calc Machine Connect (checkout): cópia da página assinaturas.ensinoplus.com.br/assinar.
// Ela fala direto com a API pública do Assinaturas (planos, cobrança por Pix/cartão e acompanhamento do pagamento),
// que aceita chamadas de outros sites (CORS aberto). O CSS fica isolado em .asn.
// Aceita ?plano=<id> para já deixar um plano marcado.

export const Route = createFileRoute("/calc-machine-connect/assinar/")({
  head: () => ({
    meta: [
      { title: "Assinar Calc Machine Connect" },
      {
        name: "description",
        content:
          "Assine o Calc Machine Connect com Pix ou cartão: cálculos trabalhistas no PJe-Calc pela sua IA, sem créditos por uso.",
      },
    ],
  }),
  component: Assinar,
});

const API = "https://assinaturas.ensinoplus.com.br/api/public/mcp";
const PLATAFORMA_URL = "https://suite.ensinoplus.com.br/";

type Plano = {
  id: string | number;
  label: string;
  description?: string;
  name: string;
  prices: Record<string, number>;
  formas_disponiveis?: string[];
  cartao_parcelas_max?: number; // > 1 = cartao em ate N vezes (cobranca unica, nao renova)
};

// Kit "Connect + CCT": o nome do produto leva "+ CCT".
const ehKitCct = (p: Plano) => /\+\s*cct\b/i.test(p.name || "");
const ehMensal = (p: Plano) => /mensal/i.test(`${p.label} ${p.name}`);
// Nome e explicação claros para cada plano (o cadastro da API vem em caixa alta e genérico).
const tituloPlano = (p: Plano) =>
  `${ehKitCct(p) ? "Connect + CCT" : "Calc Machine Connect"} · ${ehMensal(p) ? "Mensal" : "Anual"}`;
const subtituloPlano = (p: Plano) =>
  ehKitCct(p)
    ? "Connect e os cursos do Clube do Cálculo Trabalhista"
    : "Só o Connect: sua IA monta o cálculo e entrega o .pjc";

const brl = (v: number) =>
  Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const esc = (s: unknown) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );

const ITENS_CONNECT = [
  "Sua IA monta o cálculo trabalhista",
  "Arquivo .pjc pronto para o PJe-Calc",
  "Sem pagar por crédito a cada uso",
  "Funciona na Muse (gratuita), Claude, ChatGPT e Gemini",
];
const ITENS_CCT = ["Cursos do CCT com o Prof. Vicelmo", "Certificados dos cursos"];

function Assinar() {
  useEffect(() => {
    const raiz = document.querySelector<HTMLElement>(".asn");
    if (!raiz) return;
    trackCmcEvent("PageView");
    const $ = <T extends HTMLElement = HTMLElement>(id: string) => raiz.querySelector<T>(`#${id}`)!;

    let planos: Plano[] = [];
    let plano: Plano | undefined;
    let forma: string | null = null;
    let chargeId: string | null = null;
    let emailCobranca = "";
    let valorCompra = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    let cancelado = false;

    // Pixel Meta (carregado globalmente no app).
    const fbq = (...args: unknown[]) => {
      try {
        (window as unknown as { fbq?: (...a: unknown[]) => void }).fbq?.(...args);
      } catch {
        /* pixel ausente */
      }
    };

    // Etapas visíveis: 1 plano, 2 dados, 3 pagamento, 4 = concluído.
    const etapa = (n: number) => {
      raiz.querySelectorAll<HTMLElement>(".etapas li").forEach((li) => {
        const k = Number(li.dataset.etapa);
        li.classList.toggle("ativa", k === n);
        li.classList.toggle("feita", k < n);
      });
      const barra = raiz.querySelector<HTMLElement>("#barraEtapa");
      if (n >= 3) raiz.querySelector<HTMLElement>("#avisoOferta")?.setAttribute("hidden", "");
      if (barra) barra.style.width = `${[0, 16, 50, 84, 100][n] ?? 100}%`;
    };
    const renderResumo = () => {
      const corpo = raiz.querySelector<HTMLElement>("#resumoCorpo");
      if (!corpo || !plano) return;
      const max = Number(plano.cartao_parcelas_max) || 1;
      const pix = plano.formas_disponiveis?.find((f) => f !== "card");
      const mensal = ehMensal(plano);
      const preco =
        max > 1 && plano.prices.card
          ? `${brl(plano.prices.card / max)} <small>em ${max}x</small>`
          : `${brl(Math.min(...Object.values(plano.prices)))}${mensal ? " <small>/mês</small>" : ""}`;
      const aVista =
        pix && plano.prices[pix] && max > 1 ? `<p class="avista">ou ${brl(plano.prices[pix])} à vista no Pix</p>` : "";
      const itens = [...ITENS_CONNECT, ...(ehKitCct(plano) ? ITENS_CCT : [])]
        .map((i) => `<li>${esc(i)}</li>`)
        .join("");
      corpo.innerHTML = `<div class="troca"><p class="nome">${esc(tituloPlano(plano))}</p><div class="preco">${preco}</div>${aVista}${mensal ? "" : '<span class="bonus">🎁 Pague 10 meses e use 12</span>'}<ul>${itens}</ul></div>`;
    };
    raiz.querySelector("#verItens")?.addEventListener("click", (e) => {
      const r = raiz.querySelector("#resumo");
      const aberto = r?.classList.toggle("aberto");
      (e.currentTarget as HTMLElement).textContent = aberto ? "Esconder itens" : "Ver o que está incluso";
    });

    const mostrarErro = (msg: string) => {
      $("erro").textContent = msg;
      $("erro").hidden = !msg;
    };

    const maxParcelas = () => Number(plano?.cartao_parcelas_max) || 1;
    const parcelado = () => forma === "card" && maxParcelas() > 1;

    // A forma de pagamento não é uma etapa: a pessoa escolhe no botão do fim do formulário.
    const formaPix = () => plano?.formas_disponiveis?.find((f) => f !== "card") || null;
    const configurarBotoes = () => {
      const formas = plano?.formas_disponiveis || [];
      const temCartao = formas.includes("card");
      const pix = formaPix();
      forma = temCartao ? "card" : pix;
      const principal = $<HTMLButtonElement>("enviar");
      principal.dataset.forma = forma || "";
      principal.textContent = temCartao ? "Continuar no cartão" : "Continuar no Pix";
      $("enviarPix").hidden = !(temCartao && pix);
      $("enviarPix").dataset.forma = pix || "";
      $("notaPix").hidden = !pix;
    };

    const renderPlanos = (preferido: string | null) => {
      const el = $("planos");
      el.innerHTML = "";
      planos.forEach((p) => {
        const max = Number(p.cartao_parcelas_max) || 1;
        const pix = p.formas_disponiveis?.find((f) => f !== "card");
        const principal =
          max > 1 && p.prices.card
            ? `${brl(p.prices.card / max)} em ${max}x<small>Qualquer cartão</small>`
            : brl(Math.min(...Object.values(p.prices)));
        const aVista =
          pix && p.prices[pix] ? `<small>À vista no Pix: ${brl(p.prices[pix])}</small>` : "";
        const l = document.createElement("label");
        l.className = "opcao";
        l.innerHTML = `<input type="radio" name="plano" value="${esc(p.id)}"><div class="t">${esc(tituloPlano(p))}<small>${esc(subtituloPlano(p))}</small></div><span class="v">${principal}${aVista}</span>`;
        el.appendChild(l);
      });
      plano = planos.find((p) => String(p.id) === String(preferido)) || planos[0];
      const radio = el.querySelector<HTMLInputElement>(`input[value="${plano?.id}"]`);
      if (radio) radio.checked = true;
      el.onchange = (e) => {
        plano = planos.find((p) => String(p.id) === (e.target as HTMLInputElement).value);
        configurarBotoes();
        renderResumo();
      };
      configurarBotoes();
      renderResumo();
    };

    (async () => {
      try {
        const d = await (await fetch(`${API}/plans`)).json();
        if (cancelado) return;
        // Anuais primeiro (o primeiro fica pré-selecionado), depois os mensais (Connect e Connect + CCT).
        // Connect sozinho só é vendido no anual: o "Connect - Mensal" não aparece.
        // Plano com preço diferente da tabela vigente não é vendido aqui: vai para /oferta.
        const pedido = new URLSearchParams(location.search).get("plano");
        const fora = (d.plans || []).filter((p: Plano) => !precoConfere(p));
        const pedidoFora = fora.find((p: Plano) => String(p.id) === String(pedido));
        if (pedidoFora) {
          window.location.replace(linkOferta(pedidoFora.id, location.search));
          return;
        }
        const aviso = raiz.querySelector<HTMLElement>("#avisoOferta");
        if (aviso && fora.length) aviso.hidden = false;
        planos = [...(d.plans || [])]
          .filter((p: Plano) => precoConfere(p))
          .filter((p: Plano) => !(ehMensal(p) && !ehKitCct(p)))
          .sort((a: Plano, b: Plano) => Number(ehMensal(a)) - Number(ehMensal(b)));
        if (!planos.length) {
          $("carregando").textContent = "Nenhum plano disponível no momento.";
          return;
        }
        renderPlanos(new URLSearchParams(location.search).get("plano"));
        // Já confirmou a ciência da IA paga na página de vendas: chega com a caixa marcada.
        if (new URLSearchParams(location.search).get("ia") === "1")
          $<HTMLInputElement>("iaPaga").checked = true;
        // Chegou ao checkout. Dá à campanha um sinal bem mais frequente que a cobrança gerada.
        trackMeta("InitiateCheckout", {
          value: plano && forma ? Number(plano.prices[forma]) : 0,
          currency: "BRL",
          content_name: plano?.label || "Calc Machine Connect",
          content_ids: [String(plano?.id ?? "calc-machine-connect")],
          content_type: "product",
        });
        trackCmcEvent("InitiateCheckout", { plano: plano?.label || "" });
        ($("linkPlataforma") as HTMLAnchorElement).href = PLATAFORMA_URL;
        $("carregando").hidden = true;
        $("form").hidden = false;
        // Avança para "Seus dados" quando a pessoa começa a preencher.
        $("form").addEventListener(
          "focusin",
          (ev) => {
            if ((ev.target as HTMLElement).closest(".bloco + .bloco")) etapa(2);
          },
        );
      } catch {
        if (cancelado) return;
        $("carregando").textContent =
          "Não foi possível carregar os planos. Tente novamente em instantes.";
        trackMeta("InitiateCheckout", { currency: "BRL", content_name: "Calc Machine Connect" });
        trackCmcEvent("InitiateCheckout", { plano: "" });
      }
    })();

    // Captura parcial: salva o que a pessoa digita antes de clicar em Continuar,
    // para termos pelo menos e-mail ou telefone de quem passa pelo checkout.
    let capturaAtiva = true;
    let ultimoParcial = "";
    let leadEnviado = false;
    let timerParcial: ReturnType<typeof setTimeout> | null = null;
    const salvarParcial = () => {
      if (timerParcial) clearTimeout(timerParcial);
      if (!capturaAtiva || raiz.querySelector<HTMLInputElement>("[name=website]")?.value) return;
      const nome = $<HTMLInputElement>("nome").value.trim();
      const email = $<HTMLInputElement>("email").value.trim().toLowerCase();
      const telefone = $<HTMLInputElement>("telefone").value.replace(/\D/g, "");
      const cpf = $<HTMLInputElement>("cpf").value.replace(/\D/g, "");
      const contato = {
        nome: nome.length >= 3 ? nome : undefined,
        email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : undefined,
        telefone: telefone.length >= 10 ? telefone : undefined,
        cpfCnpj: cpf.length >= 11 ? cpf : undefined,
      };
      if (!contato.nome && !contato.email && !contato.telefone && !contato.cpfCnpj) return;
      const dados = { ...contato, productId: plano?.id, planoLabel: plano?.label, forma };
      const chave = JSON.stringify(dados);
      if (chave === ultimoParcial) return;
      ultimoParcial = chave;
      saveCmcPartial(dados);
      // Lead (Pixel + servidor) uma vez, quando a pessoa deixa e-mail ou telefone válido.
      if (!leadEnviado && (contato.email || contato.telefone)) {
        leadEnviado = true;
        trackMeta(
          "Lead",
          {
            content_name: plano?.label || "Calc Machine Connect",
            value: plano && forma ? Number(plano.prices[forma]) : 0,
            currency: "BRL",
          },
          { user: { email: contato.email, phone: contato.telefone, name: contato.nome } },
        );
      }
    };
    const agendarParcial = () => {
      if (timerParcial) clearTimeout(timerParcial);
      timerParcial = setTimeout(salvarParcial, 800);
    };
    const aoEsconder = () => {
      if (document.visibilityState === "hidden") salvarParcial();
    };

    const acompanhar = () => {
      timer = setInterval(async () => {
        try {
          const d = await (
            await fetch(`${API}/charge/${chargeId}?userEmail=${encodeURIComponent(emailCobranca)}`)
          ).json();
          if (d.status === "paid") {
            if (timer) clearInterval(timer);
            $("pagamento").hidden = true;
            $("fim").hidden = false;
            etapa(4);
            // Evento Meta de COMPRA (confirmação do Asaas).
            // Mesmo event_id do envio pelo servidor (cmc-verifica-pagamentos): o Meta não conta duas vezes.
            // O servidor confere na API de Assinaturas que a cobrança está paga antes de enviar.
            trackMeta(
              "Purchase",
              {
                value: valorCompra,
                currency: "BRL",
                content_name: plano?.label || "Calc Machine Connect",
                content_ids: [String(plano?.id ?? "calc-machine-connect")],
                content_type: "product",
              },
              { eventId: `purchase_${chargeId}`, chargeId: chargeId || undefined, user: { email: emailCobranca } },
            );
            fbq("trackCustom", "CompraCalcMachine", {
              plano: plano?.label || "",
              valor: valorCompra,
            });
            trackCmcEvent("Purchase", {
              plano: plano?.label || "",
              valor: String(valorCompra),
              forma: forma || "",
            });
            // Marca a compra como paga no nosso banco.
            void recordCmcCheckout({
              chargeId,
              email: emailCobranca,
              valor: valorCompra,
              status: "pago",
            });
          } else if (d.status === "expired" || d.status === "canceled") {
            if (timer) clearInterval(timer);
            $("status").textContent =
              "Este pagamento expirou. Recarregue a página para gerar outro.";
            void recordCmcCheckout({ chargeId, email: emailCobranca, status: "expirado" });
          }
        } catch {
          /* tenta de novo no próximo ciclo */
        }
      }, 5000);
    };

    const aoEnviar = async (e: Event) => {
      e.preventDefault();
      mostrarErro("");
      const botao = (e as SubmitEvent).submitter as HTMLButtonElement | null;
      if (botao?.dataset.forma) forma = botao.dataset.forma;
      if (!plano || !forma) return mostrarErro("Escolha o plano e a forma de pagamento.");
      const iaPaga = $<HTMLInputElement>("iaPaga");
      if (!iaPaga.checked) {
        const caixa = iaPaga.closest("label");
        caixa?.classList.remove("falta");
        void caixa?.offsetWidth; // reinicia a animação a cada tentativa
        caixa?.classList.add("falta");
        iaPaga.addEventListener("change", () => caixa?.classList.remove("falta"), { once: true });
        iaPaga.closest("label")?.scrollIntoView({ block: "center", behavior: "smooth" });
        return mostrarErro(
          "Marque que você entendeu que precisa ter uma IA conectada (Muse gratuita ou IA paga) para continuar.",
        );
      }
      const enviar = $<HTMLButtonElement>("enviar");
      const enviarPix = $<HTMLButtonElement>("enviarPix");
      enviar.disabled = true;
      enviarPix.disabled = true;
      salvarParcial();
      capturaAtiva = false; // daqui em diante quem grava é a cobrança
      try {
        emailCobranca = $<HTMLInputElement>("email").value.trim().toLowerCase();
        const r = await fetch(`${API}/subscribe`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userEmail: emailCobranca,
            nome: $<HTMLInputElement>("nome").value,
            cpfCnpj: $<HTMLInputElement>("cpf").value.replace(/\D/g, ""),
            productId: plano.id,
            method: forma,
            ...(parcelado() ? { parcelas: maxParcelas() } : {}),
            // Parceiro/afiliado que trouxe o cliente (?origem= na URL ou o que o link do parceiro deixou salvo).
            // A API de Assinaturas grava na cobranca e usa no relatorio de comissoes do Connect.
            ...(() => {
              let origem = "";
              try {
                origem =
                  normalizeOriginCode(new URLSearchParams(window.location.search).get("origem")) ||
                  getStoredSignupOrigin();
              } catch {
                // sem storage: segue sem origem
              }
              return origem ? { origem } : {};
            })(),
            website: raiz.querySelector<HTMLInputElement>("[name=website]")?.value ?? "",
          }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "Não foi possível gerar o pagamento.");
        chargeId = d.chargeId;
        valorCompra = Number(d.valor) || (plano && forma ? Number(plano.prices[forma]) : 0);
        // Evento Meta: gerou a cobrança.
        trackMeta(
          "AddPaymentInfo",
          {
            value: valorCompra,
            currency: "BRL",
            content_name: plano.label,
            content_ids: [String(plano.id)],
            content_type: "product",
          },
          {
            user: {
              email: emailCobranca,
              phone: $<HTMLInputElement>("telefone").value,
              name: $<HTMLInputElement>("nome").value,
            },
          },
        );
        trackCmcEvent("AddPaymentInfo", {
          plano: plano.label,
          valor: String(valorCompra),
          forma: forma || "",
        });
        // Salva o lead no NOSSO banco (best-effort, não trava o checkout).
        void recordCmcCheckout({
          chargeId,
          nome: $<HTMLInputElement>("nome").value,
          email: emailCobranca,
          telefone: $<HTMLInputElement>("telefone").value,
          cpfCnpj: $<HTMLInputElement>("cpf").value.replace(/\D/g, ""),
          productId: plano.id,
          planoLabel: plano.label,
          forma,
          parcelas: parcelado() ? maxParcelas() : null,
          valor: valorCompra,
          status: "iniciado",
        });
        $("form").hidden = true;
        $("pagamento").hidden = false;
        etapa(3);
        raiz.querySelector(".etapas")?.scrollIntoView({ behavior: "smooth", block: "start" });
        if (d.pix) {
          $("pix").hidden = false;
          $<HTMLTextAreaElement>("copia").value = d.pix.copiaecola || "";
          if (d.pix.qrcode) {
            const qr = $<HTMLImageElement>("qr");
            qr.src = `data:image/png;base64,${d.pix.qrcode}`;
            qr.hidden = false;
          }
        }
        if (d.checkoutUrl) {
          $("cartao").hidden = false;
          ($("linkCartao") as HTMLAnchorElement).href = d.checkoutUrl;
          if (d.parcelas)
            $("txtCartao").textContent =
              `Total de ${brl(d.valor)} em ${d.parcelas}x de ${brl(d.valorParcela)}. Abra a página segura de pagamento para informar o cartão. Pagamento único: não renova sozinho.`;
        }
        acompanhar();
      } catch (err) {
        capturaAtiva = true;
        trackCmcEvent("CheckoutErro", {
          erro: err instanceof Error ? err.message.slice(0, 120) : "desconhecido",
        });
        mostrarErro(err instanceof Error ? err.message : "Não foi possível gerar o pagamento.");
      } finally {
        enviar.disabled = false;
        enviarPix.disabled = false;
      }
    };

    const aoCopiar = async () => {
      try {
        await navigator.clipboard.writeText($<HTMLTextAreaElement>("copia").value);
        $("copiar").textContent = "Código copiado";
        setTimeout(() => ($("copiar").textContent = "Copiar código"), 2500);
      } catch {
        $<HTMLTextAreaElement>("copia").select();
      }
    };

    $("form").addEventListener("submit", aoEnviar);
    $("form").addEventListener("input", agendarParcial);
    $("form").addEventListener("change", salvarParcial);
    $("form").addEventListener("focusout", salvarParcial);
    document.addEventListener("visibilitychange", aoEsconder);
    window.addEventListener("pagehide", salvarParcial);
    $("copiar").addEventListener("click", aoCopiar);

    return () => {
      cancelado = true;
      if (timer) clearInterval(timer);
      if (timerParcial) clearTimeout(timerParcial);
      $("form").removeEventListener("submit", aoEnviar);
      $("form").removeEventListener("input", agendarParcial);
      $("form").removeEventListener("change", salvarParcial);
      $("form").removeEventListener("focusout", salvarParcial);
      document.removeEventListener("visibilitychange", aoEsconder);
      window.removeEventListener("pagehide", salvarParcial);
      $("copiar").removeEventListener("click", aoCopiar);
    };
  }, []);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="asn" dangerouslySetInnerHTML={{ __html: HTML }} />
    </>
  );
}

const CSS = String.raw`.asn { --ink:#0F1F1A; --ink2:#2A3B35; --paper:#F3EFE6; --signal:#E8552B; --signal-soft:#FDEBE4; --muted:#5C6B64; --card:#fff; --line:#E2DCCD; --ok:#1B7A46; min-height:100vh; background:var(--paper); color:var(--ink); font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; }
.asn *, .asn *::before, .asn *::after { box-sizing:border-box; }
.asn [hidden] { display:none !important; }
.asn a { color:inherit; }
.asn .topo { background:var(--ink); color:var(--paper); }
.asn .topo .in { max-width:1080px; margin:0 auto; padding:14px 20px; display:flex; align-items:center; justify-content:space-between; gap:12px; }
.asn .marca { font-family:"Space Grotesk",system-ui,sans-serif; font-weight:700; text-decoration:none; letter-spacing:-.01em; }
.asn .marca span { color:var(--signal); }
.asn .seguro { font-size:.85rem; opacity:.85; display:flex; align-items:center; gap:6px; }
.asn .faixa-promo { background:var(--signal); color:#fff; text-align:center; font-weight:700; font-size:.92rem; padding:9px 16px; }

/* Etapas: o processo é sequencial, por isso os números */
.asn .etapas { max-width:1080px; margin:0 auto; padding:26px 20px 6px; }
.asn .etapas ol { list-style:none; margin:0; padding:0; display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
.asn .etapas li { display:flex; align-items:center; gap:10px; font-weight:600; color:var(--muted); font-size:.95rem; }
.asn .etapas li .n { width:30px; height:30px; flex:0 0 30px; border-radius:50%; display:grid; place-items:center; border:2px solid var(--line); background:var(--card); font-size:.85rem; transition:background .35s, border-color .35s, color .35s, transform .35s; }
.asn .etapas li.ativa { color:var(--ink); }
.asn .etapas li.ativa .n { border-color:var(--signal); color:var(--signal); transform:scale(1.08); }
.asn .etapas li.feita .n { background:var(--signal); border-color:var(--signal); color:#fff; }
.asn .barra { height:4px; background:var(--line); border-radius:4px; margin-top:14px; overflow:hidden; }
.asn .barra i { display:block; height:100%; width:16%; background:var(--signal); border-radius:4px; transition:width .6s cubic-bezier(.2,.8,.2,1); }

.asn main { max-width:1080px; margin:0 auto; padding:18px 20px 72px; display:grid; grid-template-columns:minmax(0,1fr) 360px; gap:28px; align-items:start; }
.asn h1 { font-family:"Space Grotesk",system-ui,sans-serif; font-size:clamp(1.6rem,3vw,2.1rem); line-height:1.15; letter-spacing:-.02em; margin:0 0 6px; }
.asn p.sub { color:var(--muted); margin:0 0 22px; max-width:60ch; }
.asn .card { background:var(--card); border:1px solid var(--line); border-radius:18px; padding:24px; margin-bottom:16px; }
.asn h2 { font-size:1.08rem; margin:0 0 4px; display:flex; align-items:center; gap:10px; }
.asn h2 .n { width:24px; height:24px; border-radius:50%; background:var(--ink); color:var(--paper); display:grid; place-items:center; font-size:.78rem; }
.asn .bloco + .bloco { margin-top:26px; padding-top:22px; border-top:1px dashed var(--line); }
.asn .dica { color:var(--muted); font-size:.88rem; margin:2px 0 12px; }

/* Planos como cartões selecionáveis */
.asn .opcao { position:relative; display:grid; grid-template-columns:24px 1fr auto; gap:12px; align-items:center; padding:16px; border:1.5px solid var(--line); border-radius:14px; margin:0 0 10px; cursor:pointer; background:var(--card); transition:border-color .25s, box-shadow .25s, transform .25s, background .25s; }
.asn .opcao:hover { border-color:#cfc6b2; }
.asn .opcao input { appearance:none; width:22px; height:22px; border:2px solid #b9b09c; border-radius:50%; margin:0; display:grid; place-items:center; transition:border-color .2s; }
.asn .opcao input::after { content:""; width:10px; height:10px; border-radius:50%; background:var(--signal); transform:scale(0); transition:transform .25s cubic-bezier(.3,1.6,.5,1); }
.asn .opcao input:checked { border-color:var(--signal); }
.asn .opcao input:checked::after { transform:scale(1); }
.asn .opcao:has(input:checked) { border-color:var(--signal); background:linear-gradient(0deg,var(--signal-soft),var(--signal-soft)) padding-box; box-shadow:0 8px 24px -14px rgba(232,85,43,.6); transform:translateY(-1px); }
.asn .opcao .t { font-weight:700; }
.asn .opcao small { color:var(--muted); display:block; font-weight:400; font-size:.84rem; line-height:1.35; margin-top:2px; }
.asn .opcao .v { text-align:right; font-family:"Space Grotesk",system-ui,sans-serif; font-weight:700; font-size:1.08rem; white-space:nowrap; }
.asn .opcao .v small { font-family:system-ui,sans-serif; }
.asn .opcao input:focus-visible { outline:3px solid rgba(232,85,43,.45); outline-offset:3px; }

.asn label.campo { display:block; font-weight:600; margin:14px 0 6px; font-size:.92rem; }
.asn label.campo small { font-weight:400; color:var(--muted); }
.asn input[type=text], .asn input[type=email], .asn input[type=tel] { width:100%; padding:13px 14px; border:1.5px solid var(--line); border-radius:12px; background:#FBFAF6; color:var(--ink); font:inherit; transition:border-color .2s, box-shadow .2s, background .2s; }
.asn input[type=text]:focus, .asn input[type=email]:focus, .asn input[type=tel]:focus { outline:none; border-color:var(--signal); background:#fff; box-shadow:0 0 0 4px rgba(232,85,43,.15); }
.asn .duas { display:grid; grid-template-columns:1fr 1fr; gap:0 14px; }
.asn button { width:100%; margin-top:18px; padding:15px; border:0; border-radius:12px; background:var(--signal); color:#fff; font:inherit; font-weight:700; font-size:1.02rem; cursor:pointer; transition:transform .15s, box-shadow .2s, opacity .2s; box-shadow:0 10px 24px -12px rgba(232,85,43,.8); }
.asn button:hover { transform:translateY(-1px); }
.asn button:active { transform:translateY(1px); }
.asn button:focus-visible { outline:3px solid rgba(232,85,43,.45); outline-offset:3px; }
.asn button:disabled { opacity:.6; cursor:wait; transform:none; }
.asn button.sec { margin-top:10px; background:transparent; color:var(--ink); border:1.5px solid var(--line); box-shadow:none; }
.asn .erro { color:#B3261E; background:#FDECEA; border-radius:10px; padding:10px 12px; margin-top:12px; font-size:.92rem; }
.asn .hp { position:absolute; left:-9999px; }
.asn .nota { color:var(--muted); font-size:.86rem; margin-top:12px; }
.asn .ia-paga { display:flex; gap:12px; align-items:flex-start; margin:20px 0 4px; padding:14px 16px; background:#FFF4F0; border:1.5px solid #F1B9A6; border-radius:14px; color:var(--ink2); font-weight:500; line-height:1.45; cursor:pointer; transition:box-shadow .3s, border-color .3s; }
.asn .ia-paga strong { color:var(--ink); }
.asn .ia-paga input { width:22px; height:22px; flex:0 0 22px; margin:1px 0 0; accent-color:var(--signal); }
.asn .ia-paga.falta { border-color:#d62d20; box-shadow:0 0 0 4px rgba(214,45,32,.25); animation:asnTreme .4s; }
@keyframes asnTreme { 25% { transform:translateX(-4px) } 75% { transform:translateX(4px) } }

/* Resumo do pedido */
.asn aside { position:sticky; top:18px; }
.asn .resumo { background:var(--ink); color:var(--paper); border-radius:20px; padding:24px; overflow:hidden; position:relative; }
.asn .resumo h3 { margin:0 0 2px; font-size:.95rem; font-weight:600; opacity:.75; }
.asn .resumo .nome { font-family:"Space Grotesk",system-ui,sans-serif; font-size:1.35rem; font-weight:700; line-height:1.2; margin:0 0 14px; }
.asn .resumo .preco { font-family:"Space Grotesk",system-ui,sans-serif; font-size:2.3rem; font-weight:700; line-height:1; letter-spacing:-.02em; }
.asn .resumo .preco small { font-size:.95rem; font-weight:500; opacity:.75; letter-spacing:0; }
.asn .resumo .avista { opacity:.85; margin:6px 0 0; font-size:.92rem; }
.asn .resumo .bonus { display:inline-block; margin-top:12px; background:var(--signal); color:#fff; font-weight:700; font-size:.85rem; padding:5px 10px; border-radius:999px; }
.asn .resumo ul { list-style:none; padding:0; margin:18px 0 0; display:grid; gap:9px; font-size:.92rem; border-top:1px solid rgba(243,239,230,.15); padding-top:16px; }
.asn .resumo li { padding-left:26px; position:relative; line-height:1.4; }
.asn .resumo li::before { content:""; position:absolute; left:0; top:3px; width:16px; height:16px; border-radius:50%; background:var(--signal) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4 8.3l2.4 2.3L12 5' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/12px no-repeat; }
.asn .resumo .troca { animation:asnTroca .45s cubic-bezier(.2,.8,.2,1); }
@keyframes asnTroca { from { opacity:0; transform:translateY(8px) } to { opacity:1; transform:none } }
.asn .garantias { margin-top:14px; display:grid; gap:8px; font-size:.86rem; color:var(--muted); }
.asn .garantias div { display:flex; gap:8px; align-items:center; }

/* Pagamento e confirmação */
.asn .entra { animation:asnTroca .5s cubic-bezier(.2,.8,.2,1); }
.asn textarea { width:100%; height:92px; padding:12px; border:1.5px solid var(--line); border-radius:12px; background:#FBFAF6; color:var(--ink); font:12px/1.4 ui-monospace,monospace; resize:none; }
.asn img.qr { display:block; margin:14px auto; width:220px; height:220px; background:#fff; padding:10px; border-radius:14px; border:1px solid var(--line); }
.asn .aguardando { display:flex; align-items:center; gap:10px; color:var(--muted); font-size:.92rem; margin-top:16px; }
.asn .pulso { width:10px; height:10px; border-radius:50%; background:var(--signal); animation:asnPulso 1.4s infinite; }
@keyframes asnPulso { 0% { box-shadow:0 0 0 0 rgba(232,85,43,.55) } 70% { box-shadow:0 0 0 12px rgba(232,85,43,0) } 100% { box-shadow:0 0 0 0 rgba(232,85,43,0) } }
.asn .passos-pix, .asn .sucesso ol { list-style:decimal; }
.asn .etapas li.feita .n { font-size:0; }
.asn .etapas li.feita .n::after { content:""; width:12px; height:7px; border:solid #fff; border-width:0 0 2.5px 2.5px; transform:translateY(-2px) rotate(-45deg); }
.asn .passos-pix { margin:10px 0 0; padding-left:20px; color:var(--ink2); font-size:.93rem; }
.asn .passos-pix li { margin:4px 0; }
.asn .sucesso { text-align:center; padding:34px 24px; }
.asn .sucesso svg { width:84px; height:84px; }
.asn .sucesso circle { stroke:var(--ok); stroke-width:4; fill:none; stroke-dasharray:240; stroke-dashoffset:240; animation:asnTraco .7s ease-out forwards; }
.asn .sucesso path { stroke:var(--ok); stroke-width:5; fill:none; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:60; stroke-dashoffset:60; animation:asnTraco .45s .55s ease-out forwards; }
@keyframes asnTraco { to { stroke-dashoffset:0 } }
.asn .sucesso h2 { justify-content:center; font-family:"Space Grotesk",system-ui,sans-serif; font-size:1.6rem; margin:12px 0 6px; }
.asn .sucesso ol { text-align:left; max-width:420px; margin:16px auto 0; color:var(--ink2); }

@media (max-width: 880px) {
  .asn main { grid-template-columns:1fr; }
  .asn aside { position:static; order:-1; }
  .asn .garantias { display:none; }
  .asn .resumo ul { display:none; }
  .asn .resumo.aberto ul { display:grid; }
  .asn .ver-itens { display:inline-block !important; }
}
@media (max-width: 560px) {
  .asn .etapas li span.t { display:none; }
  .asn .etapas li.ativa span.t { display:inline; }
  .asn .duas { grid-template-columns:1fr; }
  .asn .card { padding:18px; }
  .asn .opcao { grid-template-columns:22px 1fr; }
  .asn .opcao .v { grid-column:2; text-align:left; }
}
.asn .ver-itens { display:none; margin-top:12px; background:none; border:0; color:var(--paper); text-decoration:underline; font-size:.88rem; padding:0; width:auto; box-shadow:none; }
@media (prefers-reduced-motion: reduce) { .asn *, .asn *::before, .asn *::after { animation:none !important; transition:none !important; } .asn .sucesso circle, .asn .sucesso path { stroke-dashoffset:0; } }
`;

const HTML = String.raw`<div class="topo"><div class="in"><a class="marca" href="/calc-machine-connect">calc machine <span>connect</span></a><div class="seguro"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>Pagamento seguro</div></div></div>
<div class="faixa-promo" role="note">🎁 Plano anual: pague 10 meses e use 12</div>

<nav class="etapas" aria-label="Etapas da assinatura">
  <ol>
    <li data-etapa="1" class="ativa"><span class="n">1</span><span class="t">Plano</span></li>
    <li data-etapa="2"><span class="n">2</span><span class="t">Seus dados</span></li>
    <li data-etapa="3"><span class="n">3</span><span class="t">Pagamento</span></li>
  </ol>
  <div class="barra"><i id="barraEtapa"></i></div>
</nav>

<main>
  <div>
    <h1>Assine o Calc Machine Connect</h1>
    <p class="sub">Escolha o plano, preencha seus dados e pague no Pix ou no cartão. Não precisa de login.</p>

    <p id="avisoOferta" class="card" hidden style="border:1.5px solid var(--signal)"><strong>Procurando o Connect anual ou o Connect + CCT anual?</strong> Eles estão com o valor atualizado na <a href="/oferta" style="color:var(--signal);font-weight:800">página de planos</a>.</p>

    <div id="carregando" class="card">Carregando planos…</div>

    <form id="form" class="card" hidden autocomplete="on">
      <div class="hp" aria-hidden="true"><label>Site <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
      <div class="bloco">
        <h2><span class="n">1</span>Escolha o plano</h2>
        <p class="dica">Você pode trocar de plano antes de pagar.</p>
        <div id="planos"></div>
      </div>
      <div class="bloco">
        <h2><span class="n">2</span>Seus dados</h2>
        <p class="dica">Use o mesmo e-mail da sua conta da Suite. Se ainda não tem conta, crie depois com ele.</p>
        <label class="campo" for="nome">Nome completo</label>
        <input id="nome" type="text" required minlength="3" autocomplete="name">
        <label class="campo" for="email">E-mail</label>
        <input id="email" type="email" required autocomplete="email">
        <div class="duas">
          <div><label class="campo" for="telefone">WhatsApp <small>com DDD</small></label>
          <input id="telefone" type="tel" inputmode="tel" autocomplete="tel" placeholder="(85) 99999-9999"></div>
          <div><label class="campo" for="cpf">CPF ou CNPJ</label>
          <input id="cpf" type="text" required inputmode="numeric" autocomplete="off"></div>
        </div>
        <label class="ia-paga" for="iaPaga"><input id="iaPaga" type="checkbox"> <span><strong>Entendi que preciso ter uma IA conectada</strong>: a <strong>Muse, da Meta (gratuita)</strong>, ou uma IA paga (Claude Pro, ChatGPT Plus ou Gemini). A IA não está inclusa no Connect.</span></label>
        <button id="enviar" type="submit">Continuar</button>
        <button id="enviarPix" class="sec" type="submit" hidden>Continuar no Pix</button>
        <p id="notaPix" class="nota" hidden>No Pix, a assinatura renova sozinha pelo Pix Automático.</p>
        <div id="erro" class="erro" role="alert" hidden></div>
        <p class="nota">Guardamos esses dados para falar com você sobre a assinatura.</p>
      </div>
    </form>

    <section id="pagamento" class="card entra" hidden>
      <div id="pix" hidden>
        <h2><span class="n">3</span>Pague com Pix</h2>
        <ol class="passos-pix"><li>Abra o app do seu banco e escolha Pix.</li><li>Leia o QR Code ou cole o código abaixo.</li><li>Confirme: esta página atualiza sozinha.</li></ol>
        <img id="qr" class="qr" alt="QR Code do Pix" hidden>
        <label class="campo" for="copia">Pix copia e cola</label>
        <textarea id="copia" readonly></textarea>
        <button type="button" id="copiar">Copiar código</button>
      </div>
      <div id="cartao" hidden>
        <h2><span class="n">3</span>Pague com cartão</h2>
        <p id="txtCartao">Abra a página segura de pagamento para informar o cartão.</p>
        <a id="linkCartao" href="#" target="_blank" rel="noopener"><button type="button">Abrir pagamento seguro</button></a>
      </div>
      <div class="aguardando"><span class="pulso"></span><span id="status">Aguardando o pagamento…</span></div>
    </section>

    <section id="fim" class="card sucesso" hidden>
      <svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="38"/><path d="M26 43l11 11 21-23"/></svg>
      <h2>Pagamento confirmado</h2>
      <p>Sua assinatura já está ativa.</p>
      <ol><li>Entre na Suite com este mesmo e-mail (se ainda não tem conta, crie uma grátis com ele).</li><li>Conecte sua IA pelo manual.</li><li>Envie a sentença e receba o .pjc.</li></ol>
      <a id="linkPlataforma" href="#"><button type="button">Ir para a plataforma</button></a>
    </section>
  </div>

  <aside>
    <div class="resumo" id="resumo">
      <h3>Seu plano</h3>
      <div id="resumoCorpo"><p class="nome">Carregando…</p></div>
      <button type="button" class="ver-itens" id="verItens">Ver o que está incluso</button>
    </div>
    <div class="garantias">
      <div>🔒 Pagamento processado pelo Asaas</div>
      <div>⚡ Acesso liberado assim que o pagamento é confirmado</div>
      <div>💬 Dúvidas? <a href="https://wa.me/5585996641461" target="_blank" rel="noopener">Fale no WhatsApp</a></div>
    </div>
  </aside>
</main>
`;
