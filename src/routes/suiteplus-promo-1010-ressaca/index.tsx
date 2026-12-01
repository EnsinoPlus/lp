import { createFileRoute, redirect } from "@tanstack/react-router";

// Página da campanha 10 do 10 desativada: manda para /promocreditos mantendo UTMs e
// demais parâmetros, para não quebrar links já divulgados.
export const Route = createFileRoute("/suiteplus-promo-1010-ressaca/")({
  beforeLoad: ({ location }) => {
    throw redirect({ href: `/promocreditos${location.searchStr}`, statusCode: 301 });
  },
});
