import { createFileRoute, redirect } from "@tanstack/react-router";

// Endereço antigo da página de créditos: manda para /promocreditos mantendo UTMs e
// demais parâmetros, para não quebrar links já divulgados.
export const Route = createFileRoute("/suiteplus-promo-1010/")({
  beforeLoad: ({ location }) => {
    throw redirect({ href: `/promocreditos${location.searchStr}`, statusCode: 301 });
  },
});
