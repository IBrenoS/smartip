# Requisitos acadêmicos — SmartTrip

## Problema central

**Barema oficial — Tema 8, Otimização no cotidiano:** “Resolver um problema real de otimização, identificando uma situação cotidiana que possa ser modelada matematicamente e utilizando derivadas para encontrar uma solução ótima.” O protótipo digital deve permitir alterar parâmetros e observar a solução ótima.

**Problema central do SmartTrip:** Como realizar uma viagem entre dois pontos de Salvador consumindo a menor quantidade possível de combustível ou energia, considerando diferentes trajetos, velocidades e condições de trânsito?

| Conteúdo obrigatório | Milestones responsáveis | Comprovação exigida |
| --- | --- | --- |
| Funções | M02, M03, M08 | Identificar `v`, domínio positivo `v > 0`, intervalo admissível e unidades; exibir `q(v)`, `Q(v)`, `T(v)` e `K(v)` do cenário válido. |
| Construção de modelos matemáticos | M02, M03, M05, M08 | Mostrar origem conceitual de `a`, `bv²` e `c/v`, coeficientes do perfil, `Q = d·q`, composição por trechos e paradas `Q_viagem = Σ dᵢ·q(vᵢ) + Σ c·t_parado`, hipóteses e proveniência. |
| Derivadas | M02, M03, M08 | Aplicar regras de potência a `Q`, apresentar `Q′`, `Q″` e avaliações numéricas do motor. |
| Máximos e mínimos | M02, M03, M08 | Resolver `Q′ = 0` quando aplicável, classificar pelo sinal de `Q″`, comparar fronteiras e demonstrar mínimos interiores e nas fronteiras via ajuste natural da faixa `[v_min, v_max]`. |
| Problemas de otimização | M02, M03, M05, M07, M08 | Formular consumo total como objetivo, impor intervalo, concluir velocidade ótima e economia frente à referência identificada. |
| Interpretação gráfica | M03, M07, M08 | Ler `Q`, `q`, `Q′`, `Q″`, `T` e `K` com eixos e unidades, consulta interativa na curva, ampliação para sala de aula, fronteiras, comparação e ótimo energético identificados. |

**Estado consolidado (M01–M04 homologados; M05 em validação):** `lib/energy.ts` implementa `q(v) = a + bv² + c/v`; `lib/optimization.ts` fornece derivadas analíticas, críticos, classificação, extremos, economia e avaliação pontual; `lib/navigation/trip-math.ts` compõe trechos reais em Salvador e eventos de parada (`Q_parada = c · t_parado`). A rota `/mathematics` organiza a resolução em lousa digital interativa de seis partes com modos de ampliação de gráfico e resolução, mantendo rascunho inválido separado do estudo confirmado e preservando a procedência de trechos importados (identificando alterações como variação do trecho original). Referências PBEV são ciclos de ensaio e não calibram a curva de velocidade constante. Consulte [fundamentação matemática](mathematical-foundation.md), [fundamentação física](physical-foundation.md) e [contrato energético](architecture/energy-model.md).
