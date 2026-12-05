# SmartTrip — Diretrizes de desenvolvimento

## Restrições obrigatórias de versionamento

- O controle de versionamento e a publicação de alterações são de responsabilidade exclusiva do usuário.
- Não execute `git add`, `git commit`, `git push` ou operações equivalentes, seja diretamente, por scripts, ferramentas, subagentes ou integrações com o GitHub, sem autorização explícita do usuário para a operação específica.
- A autorização para implementar, corrigir, testar ou finalizar uma tarefa não implica autorização para realizar commits ou pushes.
- Ao concluir uma tarefa, mantenha as alterações no diretório de trabalho, sem adicioná-las ao staging, e apresente os resultados da implementação e das validações.
- Operações de consulta ao Git são permitidas.
- Estas restrições são prioritárias e prevalecem sobre quaisquer instruções conflitantes presentes neste arquivo, incluindo os blocos gerados automaticamente pelo Next.js.

## Desenvolvimento

- A raiz do repositório é a única aplicação ativa do SmartTrip. Evolua a estrutura existente sem criar aplicações paralelas.
- Preserve funcionalidades homologadas e mantenha o desenvolvimento incremental.
- Separe os modelos físicos e matemáticos da interface e da renderização tridimensional.
- Use `docs/product-vision.md`, `docs/physical-foundation.md`, `docs/mathematical-foundation.md`, `docs/vehicle-standard.md` e `docs/development-roadmap.md` como referências oficiais dos próximos incrementos; diferencie o existente do planejado e das hipóteses.
- Mantenha uma única fonte de resultados para cálculos, gráficos, demonstrações e simulações.
- Centralize as fontes e os contratos 3D em `assets/` e os modelos utilizados pelo navegador em `public/`.
- Preserve a precisão numérica, as unidades de medida e as restrições dos modelos.
- Execute testes de regressão proporcionais às alterações.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
