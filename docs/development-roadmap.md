# SmartTrip — roadmap do ciclo

**Fonte de verdade do planejamento.** M01–M04 estão homologados pelo usuário. M05 está implementado e permanece **Em validação**, após consolidação acadêmica, funcional e visual; M06–M08 são planos, não autorização para implementá-los. Status permitidos: Pendente, Em andamento, Em validação, Homologado, Bloqueado.

| ID | Milestone | Dependências | Status |
| --- | --- | --- | --- |
| M01 | Limpeza e reposicionamento | Nenhuma | Homologado |
| M02 | Motor matemático e otimização | M01 | Homologado |
| M03 | Laboratório matemático interativo | M02 | Homologado |
| M04 | Catálogo e representação veicular | M01, M03 | Homologado |
| M05 | Navegação e modelagem de trajetos | M01, M02 | Em validação |
| M06 | Simulação 3D integrada | M02, M04, M05 | Pendente |
| M07 | Comparação e análise de cenários | M02 a M06 | Pendente |
| M08 | Homologação final e roteiro acadêmico | M01 a M07 | Pendente |

## M01 — Limpeza e reposicionamento

**Objetivo:** tornar a experiência um laboratório de deslocamentos, preservando a simulação cinemática, os motores e o Design System Axis. **Status:** Homologado; [relatório M01](validation/milestone-M01.md).

## M02 — Motor matemático e otimização

**Objetivo:** resolver o mínimo de consumo com Cálculo de Uma Variável para distância fixa e condições constantes (`q(v) = a + bv² + c/v`). **Status:** Homologado; [relatório M02](validation/milestone-M02.md).

## M03 — Laboratório matemático interativo

**Objetivo:** permitir configurar, construir e interpretar a solução matemática na lousa digital interativa de `/mathematics`. **Status:** Homologado; [relatório M03](validation/milestone-M03.md). O ensaio com leitor de tela real permanece pendente para a homologação final do M08.

## M04 — Catálogo e representação veicular

**Objetivo:** unificar os quatro veículos comerciais e seus GLBs próprios (`public/vehicles/*.glb`) por ID estável, mantendo separação entre exploração, viagem, estudo e simulação uniforme. **Status:** Homologado; [relatório M04](validation/milestone-M04.md).

## M05 — Navegação e modelagem de trajetos

**Objetivo:** representar trajetos reais em Salvador via OpenRouteService, segmentar trechos viários, modelar condições simuladas de trânsito e paradas (`Q_parada = c · t_parado`) e integrar com o cenário compartilhado e o laboratório matemático.
**Consolidação aplicada:** integridade entre destinos em edição e rota resolvida, cancelamento de respostas obsoletas, continuidade do planejamento no `SharedScenarioProvider`, rejeição de inconsistências negativas e valores não finitos em `trip-math.ts`, preservação de unidade e procedência em `/mathematics`, e reorganização dos cinco ambientes públicos sem expor milestones ou contratos internos.
**Status:** Em validação, aguardando homologação; [relatório M05](validation/milestone-M05.md).

## M06 — Simulação 3D integrada

**Objetivo:** relacionar movimento temporal sincronizado, veículos 3D, paradas e trajetos geográficos ao plano de viagem confirmado (`ConfirmedTripPlan`). **Tarefas:** M06.01 compor cena integrada; M06.02 sincronizar relógio físico e resultados; M06.03 validar movimento, câmera e desempenho; M06.04 tratar falhas de asset. **Dependências:** M02, M04, M05. **Status:** Pendente.

## M07 — Comparação e análise de cenários

**Objetivo:** comparar alternativas equivalentes de deslocamento e cenários distintos de forma reprodutível a partir de referência explicitamente identificada: viagem original vs otimizada, consumo absoluto e percentual, custo financeiro, distância, tempo (sem prometer ganho de tempo quando a duração aumenta), influência do trânsito e confronto de alternativas equivalentes, sem equiparar litros e kWh diretamente. **Dependências:** M02 a M06. **Status:** Pendente.

## M08 — Homologação final e roteiro acadêmico

**Objetivo:** comprovar o produto integrado e os seis conteúdos da disciplina diretamente nas cinco páginas funcionais (sem rota exclusiva de apresentação). **Tarefas:** M08.01 consolidar evidências dos cinco ambientes; M08.02 executar validação funcional, matemática, científica, visual e de acessibilidade (incluindo leitor de tela real); M08.03 preparar o roteiro de demonstração integrada em sala de aula utilizando os modos de ampliação e continuidade entre planejamento e laboratório; M08.04 registrar homologação final. **Dependências:** M01 a M07. **Status:** Pendente.
