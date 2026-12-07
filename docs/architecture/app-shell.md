# App Shell e rotas — estado consolidado

`app/layout.tsx` mantém `AxisThemeProvider` e `SharedScenarioProvider` acima do grupo `app/(workspace)`. `WorkspaceShell` compõe topbar (com identificação contextual do ambiente ativo), sidebar com os cinco ambientes consolidados, seletor de tema e área principal; `/design-system` permanece como catálogo de desenvolvimento fora do shell.

| URL | Ambiente | Estado atual |
| --- | --- | --- |
| `/` | Visão geral | Problema cotidiano, curva `Q(v)` do estudo ativo e resumo dos cenários da sessão |
| `/vehicles` | Veículos | Catálogo visual dos quatro veículos com miniaturas dos GLBs, visualização 3D, combustíveis e aplicação ao estudo ou viagem |
| `/simulation` | Simulação | Planejamento em Salvador (experiência principal, M05 em validação) e experimento complementar de movimento uniforme |
| `/mathematics` | Matemática | Lousa digital interativa em 6 etapas com gráfico responsivo, ampliação para sala de aula e seção Sobre os cálculos |
| `/comparison` | Comparação | Escopo consolidado com cenário identificado atual; comparação múltipla completa planejada para M07 |
| `/design-system` | Desenvolvimento | Showcase Axis |

A rota preparatória `/presentation` foi removida na consolidação arquitetural; as próprias páginas funcionais (com os modos de ampliação em `/mathematics`) atendem à apresentação acadêmica. `public/images/vehicles/*.png` armazena miniaturas geradas diretamente a partir dos quatro GLBs do catálogo. A imagem conceitual histórica `public/images/overview-automotive-concept.png` não é mais utilizada na Visão geral.
