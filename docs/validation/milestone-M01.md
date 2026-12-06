# M01 — limpeza, consolidação e reposicionamento

**Status: Homologado pelo usuário em 06/12/2026.** O texto abaixo preserva o registro histórico da execução e das verificações de M01; M02 foi iniciado posteriormente. Alterações permanecem no diretório de trabalho, sem staging, commit ou push.

## Auditoria e decisão aplicada

| Classe | Dependências e responsabilidade verificadas | Ação M01 |
| --- | --- | --- |
| Preservar | `lib/kinematics.ts`, `lib/physics.ts`, `lib/energy.ts`, `lib/scientific-market-data.ts` alimentam relógio, forças internas, consumo e custo; `lib/asset.ts`, `assets/asset-contract.json`, `public/smarttrip-vehicle.glb` e `components/vehicle.tsx` sustentam a cena e as rodas; Axis fornece tokens, temas e componentes. | Motores, fontes, contrato, GLB e Design System mantidos. Testes matemáticos e Axis preservados. |
| Simplificar | `studio`, `control-panel`, `inspector-panel`, `energy-configuration`, `energy-results`, `vehicle-studio`, Overview e shell eram orientados a inspeção automotiva. | Controles de percurso, perfil/fonte/preço, câmera e reprodução; resultados de velocidade, distância, tempo, progresso, consumo e custo; seis destinos no shell. |
| Refatorar | O cenário compartilhado guardava URL externa, ângulos manuais e overrides de parâmetros internos; `vehicle.tsx` aplicava wireframe e seleção. | Estado reduzido; GLB fixo e experimental; parâmetros internos vêm de perfis/hipóteses. Preço é a única edição energética manual. |
| Restringir a desenvolvimento | `window.__smarttrip` expõe cena e renderer para inspeção técnica. `/design-system` é catálogo Axis. | Gancho apenas em `NODE_ENV !== production` e `?diagnostics=1`; sem controles de diagnóstico na experiência principal. |
| Remover | Rota Physics Lab, vetores/fluxo/túnel de vento, painéis de potência/tração, camadas de inspeção, URL de GLB, controle manual de rodas, FPS e hierarquia na UI; testes e evidências ligados a esses fluxos. | Módulos excluídos, testes de motores conservados, testes de navegador M01 adicionados. |

## Arquivos e volume

**Removidos do diretório de trabalho:** 194 arquivos rastreados. São 15 de código/rotas/testes: `app/(workspace)/physics/page.tsx`; seis componentes (`physics-lab.tsx`, `physics-lab.css`, `physics-panel.tsx`, `physics-effects.tsx`, `diagnostics.tsx`, `performance-monitor.tsx`); oito testes de interface e inspeção (`de02`, `de03`, `de04`, `de04-refinement`, `evidence`, `motion`, `physics`, `vehicle` `.spec.ts`). O teste local não versionado `de05.spec.ts`, que dependia de controles físicos descartados, foi substituído pela cobertura relevante de `m01.spec.ts` e `m01-dev.spec.ts`. Os outros 179 rastreados são evidências e relatórios históricos: 123 em `docs/validation/evidence/`, 33 em `docs/technical-research/04-web-integration/` e `05-motion-simulation/`, 11 relatórios em `docs/validation/`, 11 em `evidence/` e `performance-report.json`. Todos os 179 estavam versionados e recuperáveis pelo Git antes da exclusão. Nenhum teste ou script ativo os consumia após a adaptação.

**Modificados:** `app/style.css`, páginas preparatórias, `components/{studio,control-panel,inspector-panel,scenario-provider,vehicle,vehicle-studio,overview,workspace-shell,workspace-icons,preparatory-workspace}`, showcase Axis, `lib/studio-types.ts`, `package.json`, `package-lock.json`, `playwright.config.ts`, `scripts/validate-glb.mjs`, `.gitignore`, `README.md` e documentos oficiais em `docs/`. **Criados:** `components/{energy-configuration,energy-results,simulation-lab.css}`, `lib/{energy,scientific-market-data}.ts`, `tests/{energy.test,m01.spec,m01-dev.spec}.ts`, `docs/academic-requirements.md`, `docs/architecture/energy-model.md` e este relatório. Parte dos arquivos de energia e seus testes já existia como alteração local não versionada antes do M01; foi preservada e integrada, sem reivindicar sua criação original como trabalho deste milestone.

O inventário com `rg --files -g '!node_modules'` passou de **345 arquivos antes** para **164 depois** (redução de 181, cerca de 52%). A contagem inclui arquivos locais não versionados e as seis capturas M01; exclui saídas ignoradas como `.next` e `test-results`. Os 21 arquivos não versionados de `docs/validation/evidence/de05/` e o relatório `de05-report.md` foram preservados porque sua recuperação pelo Git não estava garantida. `assets/smarttrip-spk02.blend` continua como entrada de `assets/smarttrip_spk03.py`; `assets/smarttrip-spk03.blend` é o editável atual; `asset-contract.json` e o GLB ativo permanecem. Nenhum deles foi excluído.

## Documentação consolidada

`docs/development-roadmap.md` é a fonte do ciclo M01–M08 e mantém M01 **Em validação**. `docs/academic-requirements.md` mapeia os seis conteúdos da disciplina. `product-vision.md`, fundamentos físico/matemático, padrão veicular, arquitetura de shell/cenário/energia e `README.md` distinguem estado atual, hipóteses e planejamento. O registro do Axis permanece histórico e explicitamente identificado como tal. Relatórios antigos versionados continuam acessíveis pelo histórico Git; as fontes científicas e metodologia do modelo energético permanecem no contrato e no snapshot tipado. `AGENTS.md` e suas restrições de versionamento não foram alterados. Saídas de Playwright e inspeção GLB agora vão para `test-results/`; a evidência M01 usa nomes fixos em `docs/validation/evidence/m01/`.

## Validações

| Comando/verificação | Resultado | Relação com a versão final |
| --- | --- | --- |
| `npm run typecheck` | PASS | Executado após a última alteração de código e testes; repetido após restauração do arquivo gerado `next-env.d.ts`. |
| `npm run build` | PASS; sete rotas de página mais 404 e ícone, sem `/physics` | Executado após simplificação final de Veículos. |
| `npm run test:math` | PASS 18/18 | Anterior à limpeza final de CSS/documentos/Veículos; motores e testes matemáticos não foram alterados depois. |
| `npm run test:axis` | PASS 5/5 | Anterior à limpeza final de CSS da simulação; tokens e contrato Axis não mudaram. |
| `npm run test:browser` | PASS 8/8 | Executado após a última alteração da aplicação; cobre navegação, GLB visível, perfil/fonte/preço, consumo/custo, pausa/reinício, cenário compartilhado, temas, responsividade e ausência de erro de console no fluxo testado. |
| `SMARTTRIP_BROWSER_DEV=1 npx playwright test tests/m01-dev.spec.ts` | PASS 1/1 | Verificou quatro rodas e distância, pausa e reinício no servidor de desenvolvimento, com instrumentação indisponível em produção. A primeira tentativa usando `127.0.0.1` falhou por bloqueio de origem do servidor existente; `localhost` passou. |
| `node scripts/validate-glb.mjs` | PASS 8/8 | Hash, bytes, nós, meshes, triângulos, vértices, materiais e buffers externos iguais ao contrato após mudança do destino de saída. |
| Links relativos dos documentos oficiais, `git diff --check` e inspeção visual | PASS | Links conferidos após este relatório; capturas realmente abertas e inspecionadas. |

**Evidência visual atualizada:** [Overview escura 1440 px](evidence/m01/overview-dark-1440.png), [Simulação clara 390 px](evidence/m01/simulation-light-390.png), [Simulação escura 1440 px](evidence/m01/simulation-dark-1440.png), [Veículos escuro 390 px](evidence/m01/vehicles-dark-390.png). A suíte também gerou Simulação clara 1440 px e escura 390 px. A inspeção confirmou GLB visível, disclosure da imagem conceitual, seis destinos legíveis e ausência de overflow horizontal nos tamanhos testados. O teste Axis cobre 390, 834, 1440 e 1920 px em claro/escuro para o showcase; a simulação M01 foi inspecionada visualmente em 390 e 1440 px.

## Ajuste final de homologação — validação energética (06/12/2026)

`components/scenario-provider.tsx` agora valida cada cenário candidato com `validateConfig`, `validateCalculatedScenario` e, quando há perfil comercial, `calculateEnergy` antes de alterar perfil, fonte, preço ou configuração de percurso. A checagem inclui preço finito e não negativo; preço zero continua aceito. Uma rejeição mantém os parâmetros e resultados anteriores. `components/energy-configuration.tsx` apresenta a causa em um alerta; o cálculo feito durante a renderização também é protegido contra exceções, exibindo erro em vez de derrubar a página. As equações em `lib/physics.ts` e `lib/energy.ts` não foram alteradas.

Regressões em `tests/energy.test.ts` reproduzem o Polo a 36 km/h, 100.000 m e preço `1e308`, além do preço zero. `tests/m01.spec.ts` verifica no navegador a rejeição do preço extremo e negativo, a preservação do resultado válido, a aceitação de zero, a troca de fonte e a ausência de erro de página.

| Validação desta correção | Resultado |
| --- | --- |
| `npm run typecheck` | PASS, após a alteração de código; repetido após restaurar `next-env.d.ts` gerado pelo build. |
| `npm run build` | PASS, incluindo TypeScript e geração das dez páginas estáticas. |
| `npm run test:math` | PASS 18/18. |
| `npm run test:axis` | PASS 5/5. |
| `npm run test:browser` | PASS 9/9 na execução final. Duas tentativas anteriores falharam apenas por expectativas incorretas no teste novo: seletor `role=alert` ambíguo com o anunciador do Next.js e formatação real `R$ 0`; as expectativas foram corrigidas sem alterar a aplicação. |
| `npx playwright test tests/m01.spec.ts -g "rejeita preço extremo"` | PASS 1/1 antes da execução final da suíte. |

O M01 permanece **Em validação**, aguardando homologação do usuário. Nenhum staging, commit ou push foi executado.

## Pendências e limitações

- A homologação do M01 cabe ao usuário. Nenhum dos milestones posteriores foi iniciado.
- Perfis comerciais são estimativas não calibradas; o GLB é um protótipo sem identidade comercial. Preços são snapshot local, não cotação em tempo real.
- A simulação permanece uniforme e plana. Não há rotas, trânsito, derivadas executáveis, ótimo calculado, comparação ou apresentação funcional.
- A verificação de console cobre os fluxos exercitados pelo teste de navegador, não todas as combinações possíveis. Leitor de tela real, desempenho GPU e calibração científica não foram medidos neste milestone.
- `docs/validation/de05-report.md` e suas evidências locais não versionadas foram preservados para não perder dados pré-existentes; são históricos, não a fonte atual do planejamento.

## Checklist M01

- [x] M01.01 Auditoria e classificação aplicadas à limpeza.
- [x] M01.02 Physics Lab independente e visualizações de força removidos.
- [x] M01.03 Simulação e Veículos simplificados, com cinemática preservada.
- [x] M01.04 Parâmetros internos automatizados e proveniência mantida.
- [x] M01.05 Seis ambientes alinhados e estados preparatórios atualizados.
- [x] M01.06 Código, estados, estilos, testes e artefatos órfãos removidos.
- [x] M01.07 Documentos e assets auditados; fontes e modelos preservados.
- [x] M01.08 Roadmap e requisitos acadêmicos registrados.
- [x] M01.09 Testes, build, GLB e inspeção visual executados.
- [x] Homologação do usuário em 06/12/2026.
