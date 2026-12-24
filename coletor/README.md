# Coletor de eventos

    node coletor/coletar.ts 31

Junta os eventos dos próximos 31 dias em `coletor/agenda.json` e `public/agenda.json`. Se uma fonte falhar, mantém o que ela trouxe da última vez. Precisa de Node 24 ou mais novo.

- As fontes ligadas e desligadas ficam em `coletor/fontes.json`.
- A busca no Google Eventos (SerpApi) só roda quando existe o segredo `SERPAPI_KEY`, no máximo uma vez a cada 20 horas.
