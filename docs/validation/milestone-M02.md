# M02 — motor matemático e otimização

**Status: Em validação.** Implementado em 06/12/2026 após homologação de M01. A homologação de M02 permanece com o usuário. Nenhuma interface M03, rota, trânsito variável, modelo 3D ou nova dependência foi incluída.

## Contrato e solução

`lib/optimization.ts` exporta `optimizeEnergy`, `evaluateOptimization` (intervalo admissível) e `evaluateMathematicalModel` (`v>0`, mesmo fora do intervalo). Recebe o mesmo `EnergyInput` de `calculateEnergy` e um intervalo fechado `{minKmh,maxKmh}` explícito. Rejeita limites não finitos, velocidade não positiva, ordem invertida, referência fora do intervalo e resultados não finitos. Usa coeficientes e validação física/energética de `calculateEnergy` na referência e nas fronteiras. Parâmetros do perfil permanecem automatizados.

O resultado contém coeficientes, unidades, domínio, intervalo, distância, fonte, perfil, preço, referência, fronteiras, crítico matemático de `q` e admissível, classificação, monotonia de `Q`, concavidade de `q`, mínimo e máximo absolutos de `Q`, conjunto de soluções ótimas, derivadas em cada ponto, economia energética e financeira absoluta e percentual, fundamento e hipóteses. Avaliações pontuais permitem amostragem futura sem refazer fórmulas na interface. O objetivo é consumo `Q=Dq`, para distância fixa; tempo e preço são consequências. Para elétricos, `Q` é kWh da bateria e o custo usa kWh da rede: `K=pQ/η_recarga`. O preço do snapshot é por kWh da rede. Litros e kWh não são comparados.

`q'=2bv−c/v²`, `q''=2b+2c/v³`; as derivadas de `Q`, `T` e `K` são calculadas analiticamente. No caso regular `b,c>0`, `v_c=∛(c/2b)`; `q''(v_c)>0` e `q'` troca de sinal. Candidatos internos e fronteiras são avaliados. Para `b=0` ou `c=0`, a monotonia resolve o caso sem divisão artificial. `b=c=0`, distância zero e intervalo não pontual produzem todas as velocidades como ótimas em consumo. Economia percentual é `null` quando o consumo da referência é zero. Os resultados são estimativas sob parâmetros não calibrados, não medições do GLB ou de ensaio PBEV.

## Ajustes finais de homologação

O mínimo regular passa a ser escolhido pela posição do crítico e pelo sinal de `q'`, sem depender da ordem dos consumos arredondados. O máximo usa o sinal algébrico de `b·v_min·v_max·(v_min+v_max)−c`; apenas igualdade dessa expressão define duas fronteiras máximas. As avaliações da referência, das fronteiras e do crítico continuam disponíveis para comprovação. Diferenças negativas de economia são normalizadas apenas até `16·Number.EPSILON·max(|referência|,|ótimo|)`; valor mais negativo é rejeitado. No caso reproduzido com referência **32,55020663463647 km/h**, a economia energética residual de aproximadamente **−8,88×10⁻¹⁶ L** passa a **0 L**. A economia financeira segue o mesmo critério e é indisponível em percentual quando o custo de referência é zero.

O teste de todas as seis combinações comerciais agora usa os parâmetros físicos do respectivo veículo. Além de consumo, tempo e custo, confronta as primeiras e segundas derivadas de `q`, `Q`, `T` e `K` com diferenças centrais do motor energético, e verifica a solução ótima. Há regressões específicas de intervalo estreito, referência quase ótima, crítico na fronteira, máximo empatado por identidade algébrica, quase empate distinto e preço zero. Um cenário sintético de massa muito elevada produz consumos de fronteira iguais após arredondamento, mas máximos matemáticos distintos; o teste comprova que o contrato não declara empate por igualdade numérica dos consumos. Esse cenário não representa veículo real.

## Resolução reproduzível: Polo Highline 2025, gasolina C

Perfil comercial existente, fonte gasolina C E32, distância **100 km**, preço do snapshot **R$ 6,32/L**, referência **72 km/h**, intervalo de análise explicitamente escolhido **[30,120] km/h**. Esse intervalo ilustra o contrato; não é limite de tráfego ou validade certificada. `calculateEnergy` fornece `a=0,025719679093912224 L/km`, `b=0,000006524109710885442 L·h²/km³`, `c=0,45 L/h`. Logo `q(v)=a+bv²+c/v` e `Q(v)=100q(v)`.

`q'(v)=0,000013048219421770884v−0,45/v²`. A raiz `v_c=∛[0,45/(2b)]` é **32,5502069546 km/h**. Nesse ponto, `q'≈3,25×10⁻¹⁹ L·h/km²` (erro de arredondamento) e `q''=0,0000391446582653 L·h²/km³ > 0`. `Q` decresce de 30 até `v_c` e cresce de `v_c` até 120. A verificação das fronteiras confirma o mínimo absoluto interior:

| Velocidade | Consumo total | Tempo | Custo |
| --- | ---: | ---: | ---: |
| 30 km/h | 4,6591377834 L | 3,3333333333 h | R$ 29,4457507909 |
| 32,5502069546 km/h | 4,6456874435 L | 3,0721770875 h | R$ 29,3607446427 |
| 72 km/h (referência) | 6,5790663835 L | 1,3888888889 h | R$ 41,5796995438 |
| 120 km/h (máximo no intervalo) | 12,3416858931 L | 0,8333333333 h | R$ 77,9994548442 |

Economia contra 72 km/h: **1,9333789400 L (29,38682827%)**. O tempo no mínimo energético é maior que na referência; nenhum objetivo de menor tempo foi otimizado.

Com o mesmo perfil e distância, no intervalo **[80,120] km/h** e referência **80 km/h**, `v_c` permanece 32,5502069546 km/h, mas fica fora do intervalo admissível. `Q` cresce em todo o intervalo; o mínimo restrito é **80 km/h**, com **7,3098981244 L**, **1,25 h** e **R$ 46,1985561459**. A economia ante essa referência é zero.

## Validação

| Verificação | Resultado |
| --- | --- |
| `npm run test:math` | PASS 25/25 após o último ajuste de teste; inclui sete testes de otimização. |
| `npm run typecheck` | PASS após o ajuste do motor; repetido após o último ajuste de teste e restauração dos arquivos gerados. |
| `npm run build` | PASS após o ajuste do motor; dez páginas estáticas geradas, sem novas rotas. O ajuste posterior foi apenas em teste matemático. |
| `npm run test:axis` | PASS 5/5 após o ajuste do motor. |
| `npm run test:browser` | PASS 9/9 sobre o build de produção após o ajuste do motor; o ajuste posterior foi apenas em teste matemático. |

Os testes novos confrontam todos os perfis e fontes comerciais com `calculateEnergy`, derivadas com diferenças centrais independentes, mínimo interior/fronteiras, máximo, degenerações, domínio, distância e preço zero, entradas inválidas e extremos numéricos. Valores diretos usam tolerância relativa de `1e-8`; derivadas por diferenças centrais usam passo de `0,01 km/h`, tolerância relativa de `5e-4` e absoluta de `1e-8`, devido ao erro de truncamento e ao arredondamento amplificado pela subtração. A suíte de navegador preserva fluxos existentes; ainda não há interface de otimização a testar visualmente.

## Checklist

- [x] M02.01 Modelo e contratos existentes auditados; coeficientes reutilizados.
- [x] M02.02 Domínio, intervalo, grandezas e unidades formalizados.
- [x] M02.03 `q`, `Q`, `T` e custo implementados.
- [x] M02.04 Primeiras derivadas analíticas implementadas.
- [x] M02.05 Segundas derivadas analíticas implementadas.
- [x] M02.06 Crítico regular e casos degenerados tratados.
- [x] M02.07 Monotonia, concavidade e extremos classificados.
- [x] M02.08 Resultado estruturado e avaliações pontuais disponíveis.
- [x] M02.09 Testes matemáticos específicos incluídos em `test:math`.

## Limites

O intervalo precisa vir do chamador; o motor não conhece limites legais, trânsito ou regime de validade científica do perfil. Os parâmetros comerciais continuam estimados e sem calibração. A interface matemática, a visualização gráfica e a interpretação interativa pertencem ao M03.
