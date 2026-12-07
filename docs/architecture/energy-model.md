# Contrato de dados e modelo energético — estado M01

## Estado implementado

`lib/scientific-market-data.ts` é o snapshot local tipado. `MARKET_PRICES` identifica localização, período, unidade, fonte e exclusões tarifárias. `COMMERCIAL_PROFILES` mantém versões MY2025 e parâmetros classificados individualmente. O GLB continua sendo o hatchback experimental em `vehicle-catalog.ts`; selecionar um perfil comercial aplica **somente** parâmetros científicos e mostra essa separação na interface. Não há autenticação, consulta de preço em tempo real, persistência em banco, calibração com telemetria veicular nem modelo 3D comercial.

Os preços editados vivem no `SharedScenarioProvider` durante a sessão. Recarregar a página repõe o snapshot. A seleção e o preço são bloqueados durante Running e Paused; reiniciar devolve Ready. A troca de rota preserva o cenário e pausa o relógio. `calculateEnergy` é puro; `EnergyResults` usa os resultados finais e a fração percorrida do mesmo relógio, sem integração numérica paralela.

## Fontes verificadas em 06/12/2026

| Dado | Origem | Uso |
| --- | --- | --- |
| Gasolina C R$ 6,32/L, etanol R$ 4,60/L, diesel B S10 R$ 7,47/L em Salvador | [ANP, Síntese 49/2026](https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/arquivos-precos/arq-sintese-semanal/2026/sintese-precos-49.pdf), pp. 3, 5, 7 | Snapshot de 29/11 a 05/12/2026; não é cotação atual automática |
| B1 residencial R$ 0,87773/kWh | [Neoenergia Coelba, REH 3.578/2026](https://www.neoenergia.com/documents/d/bahia/01_neoenergia-coelba_tarifas-de-energia-eletrica_abr2026_reh_n-3-578_grupo-b?download=true), p. 1 | TE + TUSD; sem tributos ou bandeiras; vigência 22/04/2026 a 21/04/2027 |
| Corolla XEi, Hilux SRX, Dolphin GS: indicadores de consumo de ciclo; Dolphin 0,42 MJ/km e 291 km | [INMETRO PBEV 2025, 17º ciclo](https://www.gov.br/inmetro/pt-br/assuntos/regulamentacao/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem/tabelas-de-eficiencia-energetica/veiculos-automotivos-pbe-veicular/mascara-pbev-2025-mar-11.pdf/@@download/file), pp. 1, 4 e 12 | Referência contextual; não são pontos de velocidade constante nem calibração |
| Polo Highline MY2025: 12,3/14,6 km/L gasolina e 8,5/10,4 km/L etanol | [Vrum](https://www.vrum.com.br/avaliacoes/2025/03/7081876-volkswagen-polo-highline-continua-bom-mas-nao-brilha-como-antes.html), que atribui os números ao INMETRO | Fonte secundária; a linha específica não consta da tabela PBEV consultada |
| E32 e B15 | [ANP E32](https://www.gov.br/anp/pt-br/canais_atendimento/imprensa/noticias-comunicados/e32-gasolina-com-32-de-etanol-passa-a-valer-temporariamente-a-partir-de-amanha-1-8), [ANP B15](https://www.gov.br/anp/pt-br/assuntos/qualidade-de-produtos/regras-para-usos-voluntarios-de-biodiesel) | Frações volumétricas do snapshot; a obrigatoriedade da E32 é temporária |

## Hipóteses e unidades

Os valores de massa, `Cd`, área frontal, `Crr`, densidade do ar, gravidade, eficiência às rodas, consumo basal ou potência auxiliar e eficiência de recarga são **estimativas de demonstração**. O código guarda para cada parâmetro origem, classificação, unidade e método. Massa e área não são inferidas do GLB. Capacidade de tanque dos três veículos a combustão está indisponível; a capacidade de bateria de 44,9 kWh do Dolphin está cadastrada como estimativa e não participa do cálculo, embora uma ficha da BYD publique o mesmo valor para o Dolphin brasileiro de 2025; a correspondência explícita da sigla GS nessa ficha ainda requer confirmação. Dimensões comerciais não são consumidas pelo motor; medidas geométricas do GLB constam somente do contrato do asset. Valores oficiais do PBEV são exibidos separadamente, sem ajuste das curvas. Divergências de massa e proveniência estão no [relatório M04](../validation/milestone-M04.md).

Para combustível, o conteúdo energético da gasolina C E32 é a média volumétrica assumida `0,68×9,5 + 0,32×6,3 = 8,476 kWh/L`; para diesel B15, `0,85×10,0 + 0,15×9,3 = 9,895 kWh/L`. Os conteúdos dos componentes são estimados e não representam certificado de lote. Etanol hidratado usa 5,88 kWh/L estimados. Alterar a composição obrigatória exige atualizar o snapshot. As eficiências efetivas do Polo/Corolla (0,15), Hilux (0,18) e Dolphin (0,86) são hipóteses em carga parcial, **não calibradas** com pontos PBEV. Comparar a ordem de grandeza com ciclos não transforma a hipótese em medição.

Com `v>0` em km/h e `D≥0` em km, `T=D/v` h; `F_r=Crr·m·g` N; `F_a=ρ·Cd·A·(v/3,6)²/2` N; `W_rodas=(F_r+F_a)·D/3600` kWh. Combustão: `L=W_rodas/(η_f H_f)+q_base T` e `C=pL`. Elétrico: `E_bat=W_rodas/η+P_aux T`, `E_rede=E_bat/η_recarga` e `C=pE_rede`. Coeficientes `a= Crr·m·g/(3600·d)`, `b=ρ·Cd·A/(2·3,6²·3600·d)`, `c=q_base` ou `P_aux`, com `d=η_f H_f` ou `η`. Assim `q(v)=a+bv²+c/v` em L/km ou kWh/km de bateria. O custo elétrico por km divide por `η_recarga` uma única vez. O motor retorna `null` em repouso, zero total para `D=0`, e rejeita parâmetros inválidos ou resultados não finitos.

O modelo só representa deslocamento uniforme em plano sem vento, aceleração, frenagem, rampa, regeneração ou clima variável. Não se deve extrapolar seus resultados para autonomia real, compra de combustível ou comparação homologada entre veículos. Em M02, `lib/optimization.ts` usa os coeficientes retornados por `calculateEnergy` para derivar e otimizar `q(v)` em intervalo explícito; M03 consome o resultado estruturado para a interface matemática. Consulte [fundamentação matemática](../mathematical-foundation.md).

