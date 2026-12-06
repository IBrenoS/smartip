# SmartTrip — fundamentação física

**Estado M01:** consumo e custo estão implementados em [lib/energy.ts](../lib/energy.ts) sob as hipóteses do [contrato energético](architecture/energy-model.md). A calibração comercial permanece pendente.

## Escopo do modelo

**Existente:** a cinemática de deslocamento uniforme em [lib/kinematics.ts](../lib/kinematics.ts), com raio obtido do [contrato do asset](../assets/asset-contract.json). **Hipóteses do modelo energético atual:** pista reta e plana, velocidade positiva constante por cenário, sem vento externo, massa constante, sem acelerações, frenagens, trânsito ou colisões, rolamento ideal sem deslizamento, eficiência de propulsão aproximadamente constante e consumo auxiliar constante por unidade de tempo. Valores de coeficientes e faixa de aplicação ainda exigem origem e validação.

O veículo parado é um caso distinto: não se deve estender automaticamente a ele as equações por distância e as parcelas proporcionais a `1/v`.

## Cinemática existente

Se `v` está em km/h, `u = v/3,6` está em m/s. Para tempo físico simulado `t` em s, `s(t) = ut` em m. Com raio de roda `r > 0` em m, `ω = u/r` em rad/s, a magnitude da rotação acumulada é `θ = s/r` em rad e `RPM = 60ω/(2π)` em rotações/min. O sentido da rotação renderizada depende dos eixos do asset. No contrato atual, avanço em `+X` usa `rotation.z` decrescente, portanto o código guarda ângulo assinado `−s/r`.

O tempo físico simulado é distinto do tempo real de reprodução: a escala temporal multiplica o avanço do primeiro pelo segundo. Pausa interrompe o avanço; a velocidade configurada e a rotação efetiva exibida têm significados diferentes. A representação 3D mantém o veículo próximo da origem e move a pista em `−X`; a distância matemática permanece a percorrida pelo veículo.

## Forças e energia implementadas

| Relação | Grandezas e unidades | Condição |
| --- | --- | --- |
| `F_r = C_rr m g` | `F_r` N; `C_rr` adimensional; `m` kg; `g` m/s² | Aproximação de rolamento constante em pista plana |
| `F_a = ρ C_d A u² / 2` | `F_a` N; `ρ` kg/m³; `C_d` adimensional; `A` m²; `u` m/s | Ar parado no referencial da pista e área de referência compatível com `C_d` |
| `F_total = F_r + F_a` | N | Apenas as duas resistências incluídas neste modelo |
| `F_tração = F_total` | N, magnitudes | Velocidade constante e positiva; sentidos opostos e força longitudinal líquida zero |
| `P = F_total u` | W | Potência mecânica nas rodas; não é potência consumida na fonte energética |
| `W = F_total s` | J | Força constante ao longo da distância `s` em m |

`C_rr`, `C_d`, `ρ`, `A`, massa e eficiência são parâmetros de cenário, não propriedades dedutíveis apenas da aparência do GLB. A conversão da potência nas rodas para consumo de combustível ou bateria exige as eficiências e hipóteses da [fundamentação matemática](mathematical-foundation.md). Não contabilizar duas vezes perdas já incluídas na eficiência.

As forças permanecem no cálculo energético, sem vetores de força, fluxo de ar ou túnel de vento na experiência principal. O conjunto de equações não descreve dinâmica completa, variação de inclinação, vento, ciclos urbanos, recuperação de energia ou transientes do trem de força. Parâmetros e limitações: [contrato energético](architecture/energy-model.md).

## Referências e limites

- [NASA Glenn Research Center — Drag Equation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/): fundamenta a forma quadrática do arrasto e a necessidade de associar `C_d` à área de referência. Não fornece coeficientes do veículo SmartTrip nem valida seu modelo de consumo.
- [FASTSim — Vehicles in FASTSim](https://natlabrockies.github.io/fastsim/vehicle/): referência de organização de parâmetros de massa, carga auxiliar e componentes de propulsão em modelos veiculares. SmartTrip não implementa FASTSim e não herda automaticamente seus parâmetros ou validação.
- [INMETRO — PBE Veicular](https://www.gov.br/inmetro/pt-br/assuntos/regulamentacao/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem/tabelas-de-eficiencia-energetica/veiculos-automotivos-pbe-veicular/): fonte potencial para confrontar indicadores de eficiência. Resultados urbanos e rodoviários não são, por si, medições a velocidade constante nem calibração direta de `C_rr`, `C_d` ou eficiência.
