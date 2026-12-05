# Physics Lab — contrato experimental v1

O contrato executável é `lib/physics.ts` (`PhysicalScenario`, `validatePhysicalScenario`). É independente de `assets/asset-contract.json`, que descreve somente geometria, e do GLB. Valores abaixo são **hipotéticos e não calibrados**, sem associação a veículo comercial. A origem é o perfil experimental solicitado para este incremento; não há medição, incerteza estimada ou faixa de validade científica comprovada.

| Campo | Unidade | Valor inicial | Limite matemático | Limitação |
| --- | --- | ---: | --- | --- |
| `massKg` | kg | 1500 | finito e > 0 | Massa constante; não inclui variação de carga |
| `rollingCoefficient` | adimensional | 0,01 | finito e ≥ 0 | Constante com velocidade, piso e pneu |
| `dragCoefficient` | adimensional | 0,325 | finito e ≥ 0 | Vinculado à área frontal de referência; sem calibração |
| `frontalAreaM2` | m² | 2,00 | finito e > 0 | Parâmetro do cenário; plano 3D é só referência visual |
| `airDensityKgM3` | kg/m³ | 1,20 | finito e > 0 | Constante; clima e altitude não modelados |
| `gravityMs2` | m/s² | 9,81 | finito e > 0 | Constante |
| `speedKmh` | km/h | 36 | finito e ≥ 0 | Única velocidade do cenário cinemático; 0 fica fora do modelo de equilíbrio em movimento |
| `totalDistanceM` | m | 100 | finito e ≥ 0 | Distância do mesmo cenário cinemático; trabalho usa a distância efetivamente percorrida |

A faixa **experimental da interface** para as curvas é 1–180 km/h, estendida até a velocidade configurada quando esta excede 180 km/h. Ela não é limite matemático, legal, de segurança ou faixa cientificamente validada. Os campos da interface aplicam os limites matemáticos acima. Aceitar coeficientes nulos permite cenários ideais; se a soma das resistências for zero, as participações percentuais são exibidas como zero.

Hipóteses: velocidade constante e positiva, pista reta e plana, ausência de vento, massa e coeficientes constantes. Forças e potência usam SI. `Ftração = Frolamento + Farrasto`, `Flíquida = 0`, `P = Ftração·u` e `W = Ftração·s` são relações válidas somente nesse domínio. Em 0 km/h o resultado é `stationary`, sem inferência de tração estática, força líquida ou trabalho por distância. O tempo de reprodução não integra a física: apenas determina quanto tempo real leva para percorrer a mesma distância simulada.

Escala visual 3D: 250 N por metro, limitada a 2,5 m de comprimento. A limitação é apenas gráfica; `userData.forceN` e os indicadores preservam os números reais. O vetor de rolamento é uma única resultante junto à região dos pneus. Avanço e tração estão em +X; as resistências estão em −X. Fluxo de ar ilustrativo acompanha a velocidade pelo número de linhas, sem representar CFD, pressão ou turbulência. A área do plano de referência acompanha `frontalAreaM2`, sem afirmar correspondência com a silhueta do GLB.

Tolerância absoluta dos testes matemáticos: `1e-9` para casos de referência e propriedades; os testes cinemáticos existentes usam tolerâncias próprias (`1e-8` e `1e-7` em integrações de frames). Arredondamento ocorre somente na apresentação.
