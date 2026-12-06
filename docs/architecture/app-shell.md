# DE-02 — App Shell e rotas

O `app/layout.tsx` mantém `AxisThemeProvider` e `SharedScenarioProvider` acima das rotas. O route group `app/(workspace)` aplica `WorkspaceShell` à Overview e aos ambientes sem alterar os endereços. `/design-system` permanece fora desse group e continua como catálogo interno. O layout do grupo persiste entre suas páginas; os providers globais não remontam durante a navegação por `next/link`/App Router.

| URL | Conteúdo neste incremento |
| --- | --- |
| `/` | Overview definitiva |
| `/simulation` | Experiência experimental existente, com motores e GLB preservados |
| `/vehicles`, `/physics` | Estado preparatório; funcionalidades existentes permanecem acessíveis em `/simulation` |
| `/mathematics`, `/comparison`, `/presentation` | Estado preparatório explícito |
| `/design-system` | Showcase Axis, independente do shell |

O shell compõe `AxisWorkspaceTopbar`, `AxisWorkspaceSidebar`, `AxisNavigationItem` e `AxisButton`. A seleção lateral deriva exclusivamente de `usePathname`; a preferência de recolhimento usa `localStorage` (`smarttrip-sidebar-collapsed`) com fallback em memória. O tema usa somente `AxisThemeProvider`, com Light, Dark e System. O botão Apresentar abre o estado preparatório da rota correspondente, sem simular DE-08.

Em desktop, a topbar de 56 px e a sidebar de 224/64 px seguem os componentes Axis. Abaixo de 1100 px, a navegação vai para uma faixa horizontal. Abaixo de 600 px, os seis destinos ocupam duas linhas de três itens, como o estudo de 390 px; o controle de tema permanece acessível. A área central rola com o documento. O `Studio` legado continua encapsulado em `.studio` para evitar conflito entre seus estilos antigos e os tokens Axis.

Referências Figma consultadas diretamente: Overview Dark `33:5374`, Light `33:5496`, mobile `44:10`, tablet `44:210`, Workspace Patterns `2:432` (filhos `6:132`, `6:140`), Design QA `2:435` (filhos responsivos) e handoff `46:549`. As páginas `2:432` e `2:435` não retornaram contexto de design diretamente porque são canvases sem seleção; seus metadados e os frames filhos foram usados. Os estudos responsivos não representam todos os estados de produto. A topbar móvel preserva tema e apresentação, controles funcionais adicionais aos estudos visuais. O simulador conserva deliberadamente seu visual legado até o incremento próprio.

O asset do hero é a imagem original `f118e43331ea2ea3bf412bb452be6655012e39d3` exportada pelo Figma do nó `33:5420` e armazenada em `public/images/overview-automotive-concept.png`. `next/image` otimiza a entrega por largura. O rótulo visível informa que a imagem é conceitual e não representa o GLB ativo.

## Evolução posterior das rotas

O estado preparatório de `/vehicles` foi substituído pelo Vehicle Studio no DE-03. O DE-04 substituiu o estado preparatório de `/physics` pelo Physics Lab com três modos e análise complementar, preservando o mesmo `WorkspaceShell`, `SharedScenarioProvider` e sistema de tema. O quadro acima descreve o estado histórico do DE-02; a implementação e a validação atuais de `/physics` estão em [de04-report.md](../validation/de04-report.md).
