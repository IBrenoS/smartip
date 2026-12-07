# M03 — Laboratório matemático interativo

**Status: Homologado pelo usuário em 07/12/2026.** M01 e M02 também estão homologados. As evidências abaixo pertencem ao fechamento de M03. O ensaio com leitor de tela real continua pendente para a homologação final do M08; M04 foi iniciado separadamente.

## Correções e comprovação

| Problema da auditoria | Correção observável | Verificação e evidência |
| --- | --- | --- |
| Rascunho inválido misturava BYD com resultado do Polo | `draft` alimenta apenas controles; `mathStudy.input` e `result` alimentam enunciado, resolução, unidade, gráfico e conclusão. | `M03: rascunho inválido...`; [captura do rascunho inválido](evidence/m03/final-invalid-confirmed-1440.png). |
| Erros genéricos e presets que descartavam edição inválida | Erros por campo no `AxisScientificNumberInput` para distância, velocidades, faixa, comparação e preço; erro de faixa numérica; aviso de preset separado. Presets recusam edição inválida sem alterar os campos. | `M03: erros específicos...`, `M03: rascunho inválido...`; teste de preço `1e308` sinaliza o campo. |
| Álgebra comprimida e notação difícil | Sete etapas A–G, frações, expoentes, raiz, substituições de Q, Q′ e Q″, avaliação numérica do motor e tabela de candidatos. Aproximações são marcadas; coeficientes internos não são arredondados. Um crítico fora da faixa calculável não derruba a resolução. | `M03: erros específicos...`; [resolução mobile completa](evidence/m03/final-light-390-full.png). |
| Casos especiais incorretos | Distância zero torna Q constante sem tornar q constante; intervalo pontual dá mínimo e máximo restritos; preço zero zera K; elétrico separa bateria, rede e eficiência de recarga. | `M03: seis perspectivas...`, `M03: energia elétrica...`, `npm run test:math`; [elétrico](evidence/m03/final-electric-1440.png). |
| Leitura gráfica fixa para seis curvas | Grupos visíveis Consumo, Derivadas, Tempo e custo; interpretação e unidades dependem de Q, q, Q′, Q″, T ou K. Consulta vem de `evaluateOptimization`; derivadas rotulam a linha zero. | `M03: seis perspectivas...`; [derivada](evidence/m03/final-derivative-1440.png). |
| Marcadores coincidentes ou ambíguos | Fronteira, comparação, ótimo energético, máximo e consulta têm formas ou contornos próprios e lista visível de significados por velocidade. Máximos empatados são percorridos a partir de `maximumSpeeds`. | Teste de intervalo pontual verifica os rótulos coincidentes; `npm run test:math` verifica o empate algébrico dos máximos. |
| Hierarquia longa e gráfico mobile rolável | Workspace desktop com configuração lateral, resumo no topo e gráfico imediatamente abaixo; comparação e resolução ficam abaixo. Mobile mostra resumo, configuração e gráfico em sequência, também na ordem do DOM; curva inteira cabe na largura. | [desktop 1440 × 900](evidence/m03/final-light-1440-viewport.png), [mobile 390 × 844](evidence/m03/final-light-390-viewport.png), capturas completas e temas abaixo. |
| Tema selecionado cedo podia voltar a Sistema | O seletor de tema do shell fica desabilitado até o snapshot do Axis estar hidratado; depois a escolha é aplicada e persistida. | Falha intermitente inicial 20/21; correção verificada pelos testes direcionados de temas 2/2 e pela suíte final 24/24. |
| Identidade e preço pouco claros | Controles indicam edição; enunciado e resultados indicam cenário confirmado. Preço confirmado distingue referência de personalizado, preserva localidade, período e limite de atualidade. | Captura inválida; `M03: rascunho inválido...` e `M03: energia elétrica...`. |
| Velocidade de comparação confundida com deslocamento | O estudo nomeia sua referência como velocidade de comparação; simulação e visão geral usam velocidade de deslocamento e distância da viagem, inclusive nos controles acessíveis. | `test:browser` final inclui os testes M01, Axis e M03 com os nomes atualizados. |
| Ambientes sem transferência explícita | Provider importa simulação compatível e aplica comparação ou ótimo à simulação após validar perfil, fonte, preço, física e cinemática. Execução pausada ou em andamento é preservada; o GLB permanece experimental. | `M03: importação e aplicação explícitas...`; navegação entre ambientes no build de produção. |
| Marcos internos expostos ao público | Visão geral e rotas preparatórias descrevem disponibilidade sem IDs de milestones. | Inspeção de texto das rotas e `npm run test:browser`. |

## Organização final

Em desktop, a coluna lateral contém parâmetros e presets; a coluna principal mostra solução resumida e gráfico na primeira tela de 1440 × 900. A comparação numérica e a conclusão seguem o gráfico. No mobile, solução, parâmetros, curva integral, comparação e resolução formam uma sequência vertical. O gráfico não exige rolagem horizontal. As etapas A–G têm navegação por âncoras acessível por teclado; a tabela de candidatos forma cartões na largura de 390 px sem omitir candidatos.

As seis curvas usam o mesmo `OptimizationResult` confirmado. O gráfico chama `evaluateOptimization` para amostras e ponto consultado; o botão **Voltar à comparação** distingue consulta da referência. Marcadores múltiplos na mesma velocidade mantêm os significados na lista e na sobreposição de formas. O ótimo energético nunca é apresentado como mínimo de T ou Q′.

## Exemplo acadêmico verificado

No Polo com gasolina C, `d=100 km`, comparação `80 km/h` e faixa `[20,140] km/h`, o motor calcula mínimo em aproximadamente `32,55 km/h`, `Q≈4,6457 L`, contra `Q≈7,3099 L` na comparação. A economia é `≈2,6642 L`. `Q′(80)≈0,09735451 L/(km/h)` e `Q″(v_c)≈0,00391447 L/(km/h)²`. A interface mostra as substituições, compara fronteiras e crítico, classifica o mínimo e responde ao enunciado. Esses números são resultados do modelo estimado, não medições do veículo.

## Contrato entre ambientes

`mathStudy` conserva entrada numérica confirmada e resultado correspondente. O rascunho é local à página; entradas inválidas não substituem o resultado. A importação da simulação exige perfil comercial e velocidade positiva e só confirma após `evaluateStudy`. A aplicação à simulação exige estado `ready` e valida o conjunto completo antes da atualização. Se toda a faixa minimiza Q, o botão de ótimo informa que não há condição isolada. Navegação preserva ambos os estados durante a sessão; recarregar inicia novos estados. O asset 3D é o hatchback experimental, mesmo com hipóteses energéticas de um perfil comercial. Ver [contrato compartilhado](../architecture/shared-scenario.md).

## Matriz do barema oficial — Tema 8

| Conteúdo | Comprovação na experiência | Verificação |
| --- | --- | --- |
| Funções | Variável `v`, domínio, intervalo, `q`, `Q`, `T`, `K`, unidades e fonte. | Etapas A, B e G; teste das seis perspectivas. |
| Construção de modelos matemáticos | Origem de `a`, `bv²`, `c/v`, coeficientes e expansão de `Q=dq`. | Etapa B; captura completa da resolução. |
| Derivadas | Constante, potência, `cv⁻¹`, fator `d`, `Q′`, `Q″` e avaliações numéricas. | Etapas C e E; teste numérico; `test:math`. |
| Máximos e mínimos | Equação crítica vertical, sinal de `Q″`, mínimo interior ou de fronteira, tabela de candidatos e máximo empatado. | Etapas D–F; presets nos seis pares; empate no `test:math`. |
| Problemas de otimização | Enunciado de deslocamento, objetivo Q, restrição, cenário de comparação e conclusão com economia. | Cabeçalho, solução e etapa G; teste do cenário confirmado. |
| Interpretação gráfica | Seis funções, monotonia, sinal, concavidade, tempo, custo, consulta, extremos e linha zero. | Teste das perspectivas; capturas da curva e derivada. |

## Validação executada após a última alteração funcional

| Comando | Resultado |
| --- | --- |
| `npm run test:math` | 25/25 aprovados. |
| `npm run test:axis` | 5/5 aprovados. |
| `npm run test:browser` | 24/24 aprovados no build de produção. |
| `npm run typecheck` | Aprovado. |
| `npm run build` | Aprovado, Next.js 16.5.0. |

Antes da correção de hidratação do seletor de tema, uma execução de `test:browser` passou 20/21: a preferência escolhida imediatamente após a navegação foi sobrescrita pelo estado inicial. Após a correção, `npx playwright test tests/m03.spec.ts --grep 'energia elétrica, teclado|evidências desktop'` passou 2/2. Nesta rodada de encerramento, a primeira suíte passou 22/24 por duas asserções novas incorretas (contagem de atributos SVG e velocidade decimal); os dois testes corrigidos passaram 2/2 e a suíte completa passou 24/24. `test:math` passou 25/25, `test:axis` 5/5, typecheck e build foram aprovados. O typecheck também passou após restaurar `next-env.d.ts` ao conteúdo anterior, que o build havia regravado automaticamente. As seis capturas antigas de M01 regravadas pelos testes foram restauradas ao conteúdo anterior.

**Evidência visual de produção:** [desktop claro](evidence/m03/final-light-1440-viewport.png), [desktop escuro](evidence/m03/final-dark-1440-viewport.png), [mobile claro](evidence/m03/final-light-390-viewport.png), [mobile escuro](evidence/m03/final-dark-390-viewport.png), [resolução completa no mobile](evidence/m03/final-light-390-full.png), [derivada](evidence/m03/final-derivative-1440.png), [fronteira](evidence/m03/final-boundary-1440.png), [fronteira mobile](evidence/m03/final-boundary-390-full.png) e [transferência à simulação](evidence/m03/final-transfer-simulation-1440.png). Capturas completas dos dois temas e tamanhos estão no mesmo diretório.

## Ajustes pontuais de encerramento (07/12/2026)

- O gráfico calcula coordenadas em escala normalizada, evitando overflow ao acrescentar margem à curva de custo com preço `1,1 × 10³⁰⁷ R$/L`. Coordenadas SVG só são emitidas quando finitas; caso contrário, o gráfico apresenta mensagem legível. O teste de navegador confirmou 101+ pontos e ausência de `NaN` e `Infinity` no SVG em produção. [Captura do custo extremo](evidence/m03/closing-extreme-price-1440.png).
- O resumo exibe velocidade ótima, consumo mínimo e economia absoluta e percentual. Intervalo pontual é descrito como mínimo e máximo restritos; Q constante informa ausência de mínimo isolado, inclusive no cruzamento entre distância zero e intervalo pontual. A interpretação de Q informa intervalos numéricos de monotonia do motor. Marcadores trazem símbolos visuais, distinguem extremos de Q das demais curvas e, quando aplicável, identificam o mínimo próprio de q mesmo para distância zero.
- A notação científica usa mantissa pt-BR. A conclusão explicita aumento ou redução do tempo. A simulação rotula o perfil como modelo energético de referência e a fonte como combustível ou energia; o aviso sobre GLB experimental permanece. A resposta da importação aparece junto ao botão correspondente.
- Em 390 px, a tabela F apresenta todos os candidatos em cartões. Solução e configuração seguem a mesma ordem visual e de leitura no mobile. [Captura da tabela](evidence/m03/closing-candidates-390.png). A ordem lateral do desktop continua definida pelo grid CSS; seus controles seguem a ordem natural de foco.

## Limitações reais

- Os coeficientes comerciais são hipóteses estimadas, sem calibração experimental; a correção matemática não prova consumo real ou velocidade de direção recomendada.
- A composição de fórmulas usa HTML/CSS e Unicode, sem MathML ou leitura validada em leitor de tela real. A navegação por teclado foi verificada no navegador, mas não houve ensaio com tecnologia assistiva.
- O caso de máximos empatados foi verificado no motor e a interface percorre todos os valores de `maximumSpeeds`; não há controle de coeficientes na página para reproduzir esse empate em teste visual do navegador.
- A impossibilidade de avaliar numericamente Q″ em um crítico fora da faixa finita é tratada na interface, mas não foi reproduzida em teste de navegador com os perfis comerciais atuais.
- A importação da simulação requer perfil comercial. O hatchback experimental sozinho não tem curva de consumo comercial. O estudo persiste apenas na sessão de navegação.
- Comparação entre múltiplos estudos, apresentação acadêmica, navegação urbana e catálogo 3D definitivo permanecem indisponíveis.
