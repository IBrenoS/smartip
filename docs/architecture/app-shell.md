# App Shell e rotas — M01

`app/layout.tsx` mantém `AxisThemeProvider` e `SharedScenarioProvider` acima do grupo `app/(workspace)`. `WorkspaceShell` compõe topbar, sidebar, tema e conteúdo; a rota `/design-system` é o catálogo de desenvolvimento fora do shell.

| URL | Estado atual |
| --- | --- |
| `/` | Visão geral do laboratório de deslocamentos |
| `/vehicles` | Protótipo GLB experimental e informações essenciais |
| `/simulation` | Movimento uniforme, consumo e custo estimados |
| `/mathematics` | Preparatório para M02/M03 |
| `/comparison` | Preparatório para M07 |
| `/presentation` | Preparatório para M08 |
| `/design-system` | Showcase Axis de desenvolvimento |

O Physics Lab independente foi removido em M01; `/physics` não é uma rota. A sidebar usa `usePathname` para seleção, `localStorage` apenas para recolhimento e `AxisThemeProvider` para Light, Dark e System. A preferência de tema não altera o cenário. `public/images/overview-automotive-concept.png` é imagem conceitual original da interface e está rotulada como distinta do GLB experimental.
