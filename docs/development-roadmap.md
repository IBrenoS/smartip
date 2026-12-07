# SmartTrip — roadmap do novo ciclo

**Fonte de verdade do planejamento.** M01, M02 e M03 foram homologados pelo usuário. M04 está **Em validação**, aguardando homologação; M05–M08 são planos, não autorização para implementá-los. Status permitidos: Pendente, Em andamento, Em validação, Homologado, Bloqueado.

| ID | Milestone | Dependências | Status |
| --- | --- | --- | --- |
| M01 | Limpeza e reposicionamento | Nenhuma | Homologado |
| M02 | Motor matemático e otimização | M01 | Homologado |
| M03 | Laboratório matemático interativo | M02 | Homologado |
| M04 | Catálogo e representação veicular | M01, M03 | Em validação |
| M05 | Navegação e modelagem de trajetos | M01, M02 | Em validação |
| M06 | Simulação 3D integrada | M02, M04, M05 | Pendente |
| M07 | Comparação e análise de cenários | M02 a M06 | Pendente |
| M08 | Homologação e apresentação acadêmica | M01 a M07 | Pendente |

## M01 — Limpeza e reposicionamento

**Objetivo:** tornar a experiência atual um laboratório de deslocamentos, preservando a simulação cinemática, os motores, o GLB experimental e Axis. **Tarefas:** M01.01 auditar dependências; M01.02 remover Physics Lab; M01.03 simplificar simulação e veículos; M01.04 internalizar parâmetros; M01.05 alinhar seis ambientes; M01.06 remover código morto; M01.07 consolidar documentação e assets; M01.08 publicar este planejamento e requisitos acadêmicos; M01.09 validar e registrar evidências. **Aceitação:** rotas, controles, consumo/custo, temas, asset e rodas testados; ausência de referências quebradas e erros de console; [relatório M01](validation/milestone-M01.md) revisado. Homologação depende do usuário.

## M02 — Motor matemático e otimização

**Objetivo:** resolver o mínimo de consumo com Cálculo de Uma Variável para distância fixa e condições constantes. **Tarefas:** M02.01–M02.09: auditoria, domínio, funções, derivadas, críticos, extremos, otimização e validação. **Aceitação:** resultados analíticos e numéricos coerentes, com hipóteses e limites explícitos. **Dependência:** M01. **Status:** Homologado; [relatório M02](validation/milestone-M02.md).

## M03 — Laboratório matemático interativo

**Objetivo:** permitir configurar, construir e interpretar a solução matemática. **Tarefas:** M03.01–M03.09: configuração, funções, substituição, derivadas, extremos, gráficos, interpretação, sincronização e conclusão. Os refinamentos M03.R01–M03.R09 permanecem no próprio M03. **Aceitação:** enunciado, passos, gráficos e resultados concordam com o mesmo estudo confirmado inclusive durante edição inválida; casos interiores, fronteiras e degenerações são explicitados; ações de transferência validadas preservam a execução em andamento. **Dependência:** M02. **Status:** Homologado pelo usuário; [relatório M03](validation/milestone-M03.md). O ensaio com leitor de tela real permanece pendente para a homologação final do M08.

## M04 — Catálogo e representação veicular

**Objetivo:** unificar perfis e representações sem atribuir identidade comercial ao GLB experimental. **Tarefas:** M04.01–M04.08: catálogo canônico, quatro perfis, fontes compatíveis, proveniência, assets, seleção, integração e validação. **Aceitação:** associação explícita entre perfil, dados e asset, com limitações identificadas e contratos GLB verificáveis; identidade e estados separados entre ambientes. **Dependências:** M01, M03. **Status:** Em validação, aguardando homologação; [relatório M04](validation/milestone-M04.md).

## M05 — Navegação e modelagem de trajetos

**Objetivo:** representar trajetos entre pontos e condições de circulação. **Tarefas:** M05.01 definir dados de rota e origem; M05.02 modelar segmentos, velocidades e trânsito; M05.03 integrar objetivo matemático; M05.04 testar cenários e ausência de dados. **Aceitação:** distâncias, tempos e hipóteses rastreáveis por trecho, contínuos com cenário, cálculos e resultados; sem simular trânsito real inexistente. **Dependências:** M01, M02. **Status:** Em validação, aguardando homologação; [relatório M05](validation/milestone-M05.md).

## M06 — Simulação 3D integrada

**Objetivo:** relacionar movimento 3D, veículos e trajetos ao cenário matemático. **Tarefas:** M06.01 compor cena; M06.02 sincronizar relógio e resultados; M06.03 validar movimento, câmera e desempenho; M06.04 tratar falhas de asset. **Aceitação:** posição, rodas, tempo e resultados consistentes com o mesmo cenário confirmado, sem edição matemática alterar execução em curso e com desempenho medido. **Dependências:** M02, M04, M05. **Status:** Pendente.

## M07 — Comparação e análise de cenários

**Objetivo:** comparar alternativas de deslocamento. **Tarefas:** M07.01 definir bases comparáveis; M07.02 apresentar consumo, custo e tempo; M07.03 explicar diferenças e limites; M07.04 validar casos equivalentes e distintos. **Aceitação:** comparação reproduzível a partir de cenário e resultados correspondentes, sem equiparar litros e kWh diretamente e sem resultados inventados. **Dependências:** M02 a M06. **Status:** Pendente.

## M08 — Homologação e apresentação acadêmica

**Objetivo:** comprovar o produto e os seis conteúdos da disciplina. **Tarefas:** M08.01 consolidar evidências; M08.02 executar validação funcional, matemática, científica, visual e de acessibilidade, incluindo ensaio com leitor de tela real pendente desde M03; M08.03 preparar apresentação; M08.04 registrar homologação. **Aceitação:** matriz de [requisitos acadêmicos](academic-requirements.md) comprovada com continuidade entre cenário, cálculo e resultado, e limitações documentadas. **Dependências:** M01 a M07. **Status:** Pendente.
