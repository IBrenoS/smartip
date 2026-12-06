# DE-05 — Simulation Lab | Relatório de implementação e validação

Data: 06/12/2026. Aplicação ativa: `D:\smartip`. Alterações mantidas apenas no diretório de trabalho, sem staging, commit ou push. Não houve alteração no GLB ou na worktree paralela de Vehicle Engineering. DE-06 não iniciado.

## Entregas

- `lib/scientific-market-data.ts`: snapshot local de preços para Salvador, quatro versões MY2025, fontes compatíveis, indicadores de ciclo, classificação e metodologia individual dos parâmetros físicos/energéticos. Valores de massa, arrasto, área, rolamento, eficiência e cargas basais são estimativas explícitas; não foram apresentados como medições ou propriedades do GLB. O Polo usa fonte secundária para os valores atribuídos ao INMETRO.
- `lib/energy.ts`: motor puro de combustão e elétrico. Devolve consumo específico, total, custo por km e total, tempo físico, trabalho nas rodas, tração, parcela temporal e energia da rede distinta da bateria. Coeficientes `a`, `b`, `c` são derivados das mesmas entradas que o cálculo direto. `v=0` devolve indisponível; `D=0` devolve totais zero; entradas e saídas não finitas são rejeitadas.
- `components/scenario-provider.tsx`: mantém seleção científica, fonte, preço personalizado e parâmetros de energia entre rotas, compartilhando relógio e física existentes. As alterações incompatíveis com experimento iniciado ficam bloqueadas; sair da rota pausa a execução. O GLB do hatchback experimental é identificado como visual ilustrativo ao usar perfil comercial.
- Interface `/simulation`: configuração de veículo/fonte/preço/modelo, HUD de velocidade, estados Ready/Running/Paused/Completed, telemetria prevista/acumulada, fundamentação com operandos efetivos, curvas de distância/consumo/custo e links de origem. O viewport 3D, pista relativa e rodas sincronizadas existentes foram preservados.
- QA-07: vetores Three.js, fluxo, plano frontal e gráficos físicos usam tokens científicos Axis conforme Light/Dark. QA-08: `validateConfig` e `validateCalculatedScenario` rejeitam ângulo, RPM e duração derivados não finitos antes da mutação do cenário.

## Fontes e limites científicos

O [contrato energético](../architecture/energy-model.md) registra fórmulas, unidades, classificação e links das fontes. A [ANP 49/2026](https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/arquivos-precos/arq-sintese-semanal/2026/sintese-precos-49.pdf) confirma os três preços médios de Salvador no período de 29/11 a 05/12/2026. A [tabela Coelba](https://www.neoenergia.com/documents/d/bahia/01_neoenergia-coelba_tarifas-de-energia-eletrica_abr2026_reh_n-3-578_grupo-b?download=true) confirma R$ 0,87773/kWh B1 como TE+TUSD sem tributos/bandeiras. A [tabela INMETRO 2025](https://www.gov.br/inmetro/pt-br/assuntos/regulamentacao/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem/tabelas-de-eficiencia-energetica/veiculos-automotivos-pbe-veicular/mascara-pbev-2025-mar-11.pdf/@@download/file) confirma Corolla XEi, Hilux SRX e Dolphin GS. Para Polo Highline, a referência localizada foi a [Vrum](https://www.vrum.com.br/avaliacoes/2025/03/7081876-volkswagen-polo-highline-continua-bom-mas-nao-brilha-como-antes.html), que atribui os números ao INMETRO; esta proveniência secundária aparece na interface.

As propriedades térmicas das misturas E32 e B15 usam composição volumétrica rastreada, mas valores energéticos de componentes estimados. Nenhuma curva foi ajustada aos indicadores urbanos/rodoviários; esses indicadores representam ensaios, não velocidades constantes. Capacidades de tanque e dimensões das versões comerciais, exceto capacidade de bateria estimada do Dolphin, permanecem indisponíveis no catálogo tipado porque não entram no motor e não foram homologadas por ficha exata. Autonomia real e validade quantitativa dos perfis não foram comprovadas.

## Verificações executadas após a alteração de código final

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm run build` | PASS; 11 páginas estáticas |
| `npx playwright test tests/de05.spec.ts` | PASS; 3/3 após a mudança de HUD |
| `git diff --check` | PASS após revisão final |

## Verificações anteriores ainda válidas

| Comando | Resultado e motivo de validade |
| --- | --- |
| `npm run test:math` | PASS, 18/18 após motores e catálogo finais. As mudanças seguintes foram de provider, HUD, documentação e captura; não alteraram funções matemáticas puras. |
| `npm run test:axis` | PASS, 5/5 após correção dos tokens. Mudanças seguintes não alteraram Axis. |
| `node scripts/validate-glb.mjs` | PASS, 8/8; GLB e contrato não foram alterados. SHA-256 `F24EA6D2B51564D45F9B52B2D3D42BB90DB80CD8FD06861F6F5FEE356332D2C1`. |
| `npx playwright test tests/de05.spec.ts tests/de02.spec.ts tests/de03.spec.ts tests/de04-refinement.spec.ts -g 'DE-05\|parâmetros científicos permanecem\|simulação pausa na saída\|cenário preservado entre rotas\|entradas extremas da Simulation'` | PASS, 7/7. Mudança posterior em `selectEnergyProfile(null)` foi coberta pelo Playwright DE-05 final; HUD não afeta os fluxos DE-02/03/04R. |

## Evidências visuais

| Referência Figma | Implementação renderizada | Avaliação |
| --- | --- | --- |
| [Ready Dark, 1440](evidence/de05/figma-ready-dark-1440.png), frame `15:1096` | [Ready Dark, 1440](evidence/de05/ready-dark-1440.png) | Sidebar, tons e divisão viewport/painel próximos; GLB 3D substitui arte conceitual por requisito funcional. Controles, telemetria e detalhes científicos têm organização mais longa que o frame. |
| [Ready Light, 1440](evidence/de05/figma-ready-light-1440.png), frame `15:1243` | [Ready Light, 1440](evidence/de05/ready-light-1440.png) | Mesmas diferenças de conteúdo; tokens Light aplicados. |
| [Estudo mobile Dark, 390](evidence/de05/figma-ready-dark-390.png), frame `44:744` | [Mobile Dark, 390](evidence/de05/ready-dark-390.png) | Empilhamento responsivo sem overflow horizontal; controles avançados e fundamentação tornam a página substancialmente mais comprida. O estudo mobile é ilustrativo e mostra outro estado. |

Capturas `ready-{light,dark}-{390,834,1440,1920}.png` cobrem oito combinações. `running-electric-dark-1440.png`, `paused-electric-dark-1440.png` e `completed-electric-dark-1440.png` documentam os estados. `profile-*.png` documentam Polo/gasolina, Dolphin/eletricidade, Corolla/etanol e Hilux/diesel. [Vídeo do fluxo](evidence/de05/de05-flow.webm). Capturas `qa07-forces-{light,dark}-1440.png` mostram as cores de força. Os testes verificam ausência de overflow nos quatro tamanhos e dois temas; a revisão visual foi feita nas capturas Ready Dark 1440, Ready Light 390, Running Dark 1440 e forças Dark 1440. Não há prova de fidelidade pixel a pixel ao Figma.

## Pendências reais

- Perfis físicos, eficiências, conteúdos energéticos e capacidade de bateria estimada requerem medição ou ficha técnica exata antes de uso como resultados comerciais homologados. A variabilidade de combustível, carga, clima, terreno e condução não é modelada.
- O layout funcional preserva controles de inspeção anteriores e por isso diverge da composição condensada do Figma, principalmente no mobile. A arte estática dos frames não foi incorporada ao viewport 3D.
- Leitor de tela real, desempenho de GPU e validação científica contra medições de velocidade constante não foram executados. Acessibilidade de teclado e semântica básica foram cobertas por regressões existentes, sem auditoria completa DE-05.
- A suíte Playwright inteira não foi repetida: os sete casos direcionados cobrem os fluxos afetados e evitam regravar evidências históricas de outros incrementos.
