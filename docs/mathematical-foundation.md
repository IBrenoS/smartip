# SmartTrip — fundamentação matemática

**Estado atual:** M02 e M03 foram homologados; M04 preserva os coeficientes matemáticos. `q(v)=a+bv²+c/v`, consumo total e custo são calculados em [lib/energy.ts](../lib/energy.ts). [O motor de otimização](../lib/optimization.ts) fornece derivadas, críticos e extremos para consumo com distância fixa. A rota `/mathematics` apresenta a resolução de Q; o objetivo com valor do tempo `J` abaixo é apenas extensão teórica, não implementada. Valores dos perfis são estimados e ainda não calibrados; ver [contrato energético](architecture/energy-model.md).

## Estado, domínio e unidades

**Modelo de consumo implementado, ainda não calibrado:** para velocidade `v` em km/h e `v > 0`, o consumo específico por distância é `q(v) = a + bv² + c/v`. Assumem-se inicialmente `a > 0`, `b > 0`, `c ≥ 0`. Os parâmetros são constantes durante uma resolução. `a` representa parcela por distância, `bv²` a parcela associada ao arrasto e `c/v` uma parcela por tempo convertida em parcela por distância. Esta família é uma **hipótese científica**; correção algébrica não prova representatividade de veículos reais.

## Relação com o modelo físico

Para elétricos, `q` é medido em kWh/km. Com `m` kg, `g` m/s², `ρ` kg/m³, `A` m², `η` adimensional (`0 < η ≤ 1`) e `P_aux` em kW:

```text
a = C_rr m g / (3600 η)
b = ρ C_d A / (2 × 3,6² × 3600 η)
c = P_aux
```

O fator `3600` converte o trabalho por quilômetro em kWh. `a` tem unidade kWh/km, `b` tem kWh·h²/km³ e `c` tem kW (`kWh/h`), de modo que `c/v` tem kWh/km. A igualdade `c = P_aux` pressupõe que `P_aux` é a potência **retirada da bateria**, ou que suas perdas já foram incorporadas. Se for potência útil de outro subsistema, a conversão deve ser explicitada antes do uso. `η` representa eficiência da bateria às rodas para a parcela de tração; a eficiência de recarga, quando houver, deve ser identificada separadamente ao calcular energia e preço na tomada.

Para gasolina, etanol ou diesel, `q` é medido em L/km. Com eficiência efetiva combustível às rodas `η_f` e conteúdo energético `H_f` em kWh/L:

```text
a = C_rr m g / (3600 η_f H_f)
b = ρ C_d A / (2 × 3,6² × 3600 η_f H_f)
c = q_base
```

`q_base` tem L/h e representa taxa equivalente de consumo dependente do tempo. Exige calibração e não equivale automaticamente a consumo em marcha lenta. Não duplicar perdas já incluídas em `η_f`. Os valores de `η`, `η_f`, `H_f` e `q_base` e seus regimes de validade são estimativas documentadas no snapshot e sua calibração permanece pendente.

## Grandezas de viagem e objetivos

Para distância `D > 0` em km, preço unitário constante `p > 0` em R$/L ou R$/kWh e valor do tempo `w ≥ 0` em R$/h:

```text
Q(v) = D q(v)                         [L ou kWh]
T(v) = D/v                            [h]
C(v) = p Q(v)                         [R$]
J(v) = C(v) + w T(v)                  [R$]
     = D [pa + pbv² + (pc+w)/v]
```

`wT` é um valor atribuído ao tempo, não uma despesa cobrada. Para elétricos, `p` deve indicar se remunera energia retirada da bateria ou energia da rede; no segundo caso, explicitar a eficiência de recarga e ajustar a base de `Q` ou o preço efetivo sem dupla contagem. Objetivos previstos: mínimo consumo, mínimo custo financeiro e compromisso entre custo e valor do tempo. Com preço positivo e constante, os dois primeiros têm a mesma velocidade ótima.

## Derivadas e mínimo restrito

```text
J'(v)  = D [2pbv − (pc+w)/v²]
J''(v) = D [2pb + 2(pc+w)/v³]
J'(v) = 0  ⇔  2pbv³ = pc+w
v_c = ∛[(pc+w)/(2pb)]                 quando pc+w > 0
```

Com `D > 0`, `p > 0`, `b > 0`, `c ≥ 0` e `w ≥ 0`, `J''(v) > 0` em `v > 0`; logo `J` é estritamente convexa. Se `pc+w > 0`, existe um único crítico positivo e o sinal de `J'` muda de negativo para positivo. Se `c = w = 0`, não há crítico positivo e `J` cresce no domínio.

Para restrição `0 < v_min ≤ v_max`, o mínimo absoluto está em `v_min` quando `v_c < v_min`, em `v_c` quando admissível, ou em `v_max` quando `v_c > v_max`. No caso `c = w = 0`, está em `v_min`. A regra decorre da convexidade **desta** família e não deve ser aplicada sem análise a funções não convexas. A faixa deve ser definida para o cenário e para a validade científica dos parâmetros; limites de tráfego não são inferidos automaticamente.

## Contrato analítico implementado em M02

`optimizeEnergy(input)` recebe `EnergyInput` e `{minKmh,maxKmh}` explícito, finito, fechado e positivo. A velocidade de referência do cenário deve estar no intervalo. Os coeficientes e as validações físicas vêm de `calculateEnergy`; não há nova origem de consumo. O domínio matemático é `v>0`; `evaluateMathematicalModel` avalia esse domínio, e `evaluateOptimization` restringe a avaliação ao intervalo admissível. Cada ponto retorna `q`, `Q`, `T`, custo e derivadas primeira e segunda. `Q=Dq`, `T=D/v`; para combustíveis `K=pQ`, e para elétricos o preço `p` é de rede e `K=pQ/η_recarga`. Assim o motor distingue kWh de bateria de kWh faturado na rede. Derivadas do custo multiplicam as derivadas de `Q` pelo mesmo preço efetivo.

`q'=2bv−c/v²`, `q''=2b+2c/v³`; `Q'=Dq'`, `Q''=Dq''`, `T'=−D/v²`, `T''=2D/v³`. Se `b,c>0`, o único crítico matemático de `q` é `∛(c/2b)`, com `q''>0` e sinal de `q'` mudando de negativo para positivo. Se `b=0,c>0`, `q` decresce; se `b>0,c=0`, cresce; se ambos são zero, é constante. A monotonia retornada descreve `Q`, a concavidade descreve `q` e a solução ótima minimiza `Q`. Para `D=0`, `Q=0` em todo o intervalo mesmo quando `q` possui crítico isolado. O motor avalia fronteiras e crítico interior, mas escolhe o mínimo pelo sinal analítico da derivada, evitando uma escolha errada por arredondamento de consumos quase iguais. O máximo compara as fronteiras pela identidade `q(v_max)−q(v_min)=(v_max−v_min)[b(v_max+v_min)−c/(v_min v_max)]`; um empate exige a igualdade algébrica correspondente, não apenas consumos arredondados iguais.

A economia energética é `Q_ref−Q_min`; a financeira é `K_ref−K_min`, ambas com valores absolutos e percentuais no resultado. Percentual é `null` se o denominador da respectiva referência é zero. Uma diferença negativa é normalizada para zero somente se sua magnitude não exceder `16·Number.EPSILON·max(|referência|,|ótimo|)`, margem relativa para arredondamento na avaliação e subtração; diferenças negativas maiores geram erro. Para `D=0`, toda velocidade admissível minimiza `Q=0`. Preço zero não altera o objetivo energético e torna o percentual financeiro indisponível. O máximo absoluto restrito pode estar em ambas as fronteiras e não é chamado de máximo local interior. A avaliação do domínio positivo continua sujeita à faixa finita calculável.

## Laboratório de resolução analítica M03, homologado

A rota `/mathematics` usa `Q(v)=Dq(v)` como objetivo e organiza a resolução em sete etapas: formulação, construção, primeira derivada, ponto crítico, segunda derivada, extremos absolutos e resultado. Frações, potências e raiz cúbica são compostas em HTML/CSS com notação científica legível; não há nova dependência de renderização. As avaliações pontuais vêm do motor, enquanto a expansão de `Dq(v)` é substituição algébrica dos coeficientes confirmados. Para `D=0`, Q é constante, mas q pode variar e ter seu próprio crítico. No intervalo pontual, a velocidade única é mínimo e máximo restritos, sem tornar Q constante no domínio. Preço zero zera K; para elétricos, `K=pQ/η_recarga` distingue bateria de rede. O gráfico lê `evaluateOptimization` nas seis perspectivas, rotula a linha zero nas derivadas e mantém visíveis extremos coincidentes. O estudo confirmado persiste na navegação e ações explícitas transferem configurações compatíveis sem controlar uma execução em andamento. Consulte o [relatório M03](validation/milestone-M03.md) para validação e limitações.

## Validação e pendências

Separar testes de correção matemática (unidades, domínio, derivadas, extremos e precisão) de validação científica (parâmetros medidos, faixa de aplicação e aderência a dados). Os coeficientes não foram calibrados para versões comerciais específicas. Registrar fonte, método de obtenção, condições e incertezas de cada parâmetro. [NASA Glenn](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/) sustenta a forma do arrasto; [FASTSim](https://natlabrockies.github.io/fastsim/vehicle/) oferece referência de estrutura de modelo; [INMETRO PBE Veicular](https://www.gov.br/inmetro/pt-br/assuntos/regulamentacao/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem/tabelas-de-eficiencia-energetica/veiculos-automotivos-pbe-veicular/) permite comparação contextual. Nenhuma das três fontes, isoladamente, valida `q(v) = a + bv² + c/v` ou autoriza tratar resultados urbanos e rodoviários como velocidade constante. Os materiais das sete aulas ainda precisam ser incorporados para referência acadêmica específica.
