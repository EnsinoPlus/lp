import { createFileRoute, redirect } from "@tanstack/react-router";

// A Black Week terminou em 30/11/2026. Quem abrir o link antigo vai para a oferta geral,
// mantendo UTMs e código de afiliado da URL.
export const Route = createFileRoute("/black-week/")({
  beforeLoad: ({ location }) => {
    throw redirect({ href: `/oferta${location.searchStr}`, statusCode: 302 });
  },
});
