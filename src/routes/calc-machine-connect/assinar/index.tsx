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
// O kit mensal veio cadastrado com a descrição só do Connect; mostra o mesmo texto do kit anual.
const subtituloPlano = (p: Plano) =>
  ehKitCct(p) && !/cct/i.test(p.description || "")
    ? "CALC MACHINE CONNECT e CCT - CLUBE DO CÁLCULO TRABALHISTA"
    : p.description || p.name;

const brl = (v: number) =>
  Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const esc = (s: unknown) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );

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
        l.innerHTML = `<input type="radio" name="plano" value="${esc(p.id)}"><div>${esc(p.label)}<small>${esc(subtituloPlano(p))}</small></div><span class="v">${principal}${aVista}</span>`;
        el.appendChild(l);
      });
      plano = planos.find((p) => String(p.id) === String(preferido)) || planos[0];
      const radio = el.querySelector<HTMLInputElement>(`input[value="${plano?.id}"]`);
      if (radio) radio.checked = true;
      el.onchange = (e) => {
        plano = planos.find((p) => String(p.id) === (e.target as HTMLInputElement).value);
        configurarBotoes();
      };
      configurarBotoes();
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
        iaPaga.closest("label")?.classList.add("falta");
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
        $("copiar").textContent = "Copiado!";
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

const CSS = String.raw`.asn { --ink:#0F1F1A; --paper:#F3EFE6; --signal:#E8552B; --muted:#5C6B64; --card:#fff; --line:#d9d3c4; min-height: 100vh; background: var(--paper); color: var(--ink); font: 16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif; }
@media (prefers-color-scheme: dark) { .asn { --ink:#F3EFE6; --paper:#0F1F1A; --muted:#a9b5af; --card:#16302a; --line:#2b4a42; } }
.asn *, .asn *::before, .asn *::after { box-sizing: border-box; }
.asn .faixa-promo { background:var(--signal); color:#fff; text-align:center; font-weight:800; letter-spacing:.04em; text-transform:uppercase; font-size:.9rem; padding:12px 16px; }
.asn main { max-width:560px; margin:0 auto; padding:32px 16px 64px; }
.asn h1 { font-size:1.6rem; margin:0 0 4px; } .asn p.sub { color:var(--muted); margin:0 0 24px; }
.asn .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:20px; margin-bottom:16px; }
.asn label { display:block; font-weight:600; margin:14px 0 6px; font-size:.92rem; }
.asn input[type=text], .asn input[type=email], .asn input[type=tel], .asn select { width:100%; padding:12px; border:1px solid var(--line); border-radius:10px; background:var(--paper); color:var(--ink); font:inherit; }
.asn .opcao { display:flex; gap:10px; align-items:center; padding:12px; border:1px solid var(--line); border-radius:10px; margin:0 0 8px; cursor:pointer; font-weight:400; font-size:1rem; }
.asn .opcao:has(input:checked) { border-color:var(--signal); box-shadow:0 0 0 1px var(--signal); }
.asn .opcao span.v { margin-left:auto; font-weight:700; }
.asn .opcao small { color:var(--muted); display:block; }
.asn button { width:100%; margin-top:20px; padding:14px; border:0; border-radius:10px; background:var(--signal); color:#fff; font:inherit; font-weight:700; cursor:pointer; }
.asn button:disabled { opacity:.6; cursor:wait; }
.asn button.sec { margin-top:10px; background:transparent; color:var(--ink); border:1px solid var(--line); }
.asn .erro { color:#c0361a; margin-top:12px; } .asn .ok { color:#1b7a46; }
.asn .hp { position:absolute; left:-9999px; }
.asn textarea { width:100%; height:90px; padding:10px; border:1px solid var(--line); border-radius:10px; background:var(--paper); color:var(--ink); font:12px monospace; }
.asn img.qr { display:block; margin:12px auto; width:200px; height:200px; background:#fff; padding:8px; border-radius:10px; }
.asn .nota { color:var(--muted); font-size:.88rem; margin-top:16px; }
.asn [hidden] { display:none !important; }
.asn .ia-paga { display:flex; gap:10px; align-items:flex-start; margin:16px 0 4px; padding:12px 14px; background:#fff0ec; border:2px solid #d62d20; border-radius:10px; color:#b3140a; font-weight:500; line-height:1.4; cursor:pointer; }
.asn .ia-paga input { width:22px; height:22px; flex:0 0 22px; margin:0; accent-color:#d62d20; }
.asn .ia-paga.falta { box-shadow:0 0 0 4px rgba(214,45,32,.35); }
`;

const HTML = String.raw`<div class="faixa-promo" role="note">🎁 Plano anual: pague 10 meses e use 12</div>
<main>
  <h1>Assinar Calc Machine Connect</h1>
  <p class="sub">Informe seus dados para assinar. Não precisa de login.</p>

  <p id="avisoOferta" class="card" hidden style="border:2px solid var(--signal)"><strong>Procurando o Connect anual ou o Connect + CCT anual?</strong> Eles estão com o valor atualizado na <a href="/oferta" style="color:var(--signal);font-weight:800">página de planos</a>.</p>

  <div id="carregando" class="card">Carregando planos…</div>

  <form id="form" class="card" hidden autocomplete="on">
    <div class="hp" aria-hidden="true"><label>Site <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
    <strong>1. Plano</strong>
    <div id="planos" style="margin-top:10px"></div>
    <strong>2. Seus dados</strong>
    <label for="nome">Nome completo</label>
    <input id="nome" type="text" required minlength="3" autocomplete="name">
    <label for="email">E-mail <small style="font-weight:400;color:var(--muted)">(use o mesmo e-mail da sua conta da Suite, ou crie a conta depois com ele)</small></label>
    <input id="email" type="email" required autocomplete="email">
    <label for="telefone">WhatsApp <small style="font-weight:400;color:var(--muted)">(com DDD, para falarmos com você se precisar)</small></label>
    <input id="telefone" type="tel" inputmode="tel" autocomplete="tel" placeholder="(85) 99999-9999">
    <label for="cpf">CPF ou CNPJ</label>
    <input id="cpf" type="text" required inputmode="numeric" autocomplete="off">
    <label class="ia-paga" for="iaPaga"><input id="iaPaga" type="checkbox"> <span><strong>Entendi que preciso ter uma IA conectada</strong>: a <strong>Muse, da Meta (gratuita)</strong>, ou uma IA paga (Claude Pro, ChatGPT Plus ou Gemini). A IA <u>não está inclusa</u> no Connect.</span></label>
    <button id="enviar" type="submit">Continuar</button>
    <button id="enviarPix" class="sec" type="submit" hidden>Continuar no Pix</button>
    <p id="notaPix" class="nota" hidden>No Pix, a assinatura renova sozinha pelo Pix Automático.</p>
    <p class="nota">Os dados preenchidos aqui são salvos para podermos falar com você sobre a assinatura.</p>
    <div id="erro" class="erro" role="alert" hidden></div>
  </form>

  <section id="pagamento" class="card" hidden>
    <div id="pix" hidden>
      <strong>Pague com Pix</strong>
      <img id="qr" class="qr" alt="QR Code do Pix" hidden>
      <label for="copia">Pix copia e cola</label>
      <textarea id="copia" readonly></textarea>
      <button type="button" id="copiar">Copiar código</button>
    </div>
    <div id="cartao" hidden>
      <strong>Pagamento com cartão</strong>
      <p id="txtCartao">Abra a página segura de pagamento para informar o cartão.</p>
      <a id="linkCartao" href="#" target="_blank" rel="noopener"><button type="button">Abrir pagamento seguro</button></a>
    </div>
    <p id="status" class="nota">Aguardando o pagamento…</p>
  </section>

  <section id="fim" class="card" hidden>
    <strong class="ok">Pagamento confirmado!</strong>
    <p>Para usar, entre na plataforma da Suite com este mesmo e-mail (se ainda não tem conta, crie uma gratuitamente com ele). A assinatura já está ativa.</p>
    <a id="linkPlataforma" href="#"><button type="button">Ir para a plataforma</button></a>
  </section>
</main>
`;
