# SmartTrip — fundamentação matemática

**Estado M01:** `q(v)=a+bv²+c/v`, consumo total e custo estão implementados para `v>0` em [lib/energy.ts](../lib/energy.ts). Valores dos perfis são estimados e ainda não calibrados; ver [contrato energético](architecture/energy-model.md). Derivadas, mínimos e objetivo com valor do tempo abaixo estão planejados para M02 e M03.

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

## Laboratório de resolução analítica planejado

A demonstração dinâmica deve: (1) identificar variável e constantes; (2) construir a função; (3) substituir parâmetros; (4) analisar domínio e continuidade; (5) desenvolver a primeira derivada; (6) determinar críticos; (7) analisar crescimento e decrescimento; (8) desenvolver a segunda derivada; (9) classificar críticos e concavidade; (10) verificar extremos; (11) determinar o mínimo absoluto; (12) interpretar o gráfico; (13) concluir matematicamente. Passos, gráficos, simulações e resultados devem vir do mesmo motor matemático, sem demonstrações estáticas desconectadas.

## Validação e pendências

Separar testes de correção matemática (unidades, domínio, derivadas, extremos e precisão) de validação científica (parâmetros medidos, faixa de aplicação e aderência a dados). Os coeficientes não foram calibrados para versões comerciais específicas. Registrar fonte, método de obtenção, condições e incertezas de cada parâmetro. [NASA Glenn](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/) sustenta a forma do arrasto; [FASTSim](https://natlabrockies.github.io/fastsim/vehicle/) oferece referência de estrutura de modelo; [INMETRO PBE Veicular](https://www.gov.br/inmetro/pt-br/assuntos/regulamentacao/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem/tabelas-de-eficiencia-energetica/veiculos-automotivos-pbe-veicular/) permite comparação contextual. Nenhuma das três fontes, isoladamente, valida `q(v) = a + bv² + c/v` ou autoriza tratar resultados urbanos e rodoviários como velocidade constante. Os materiais das sete aulas ainda precisam ser incorporados para referência acadêmica específica.
