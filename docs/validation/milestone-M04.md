# M04 — Catálogo e representação veicular

**Status: Em validação, aguardando homologação.** M01–M03 foram homologados pelo usuário. Este relatório não homologa M04.

## Arquitetura e escopo

`lib/vehicle-catalog.ts` é a entrada canônica dos quatro IDs. Cada registro relaciona fabricante, modelo, versão, ano, categoria, perfil `COMMERCIAL_PROFILES`, fontes compatíveis desse perfil, GLB, contrato, origem visual, fidelidade e configuração cinemática inicial. `scientific-market-data.ts` continua sendo a única fonte dos coeficientes e preços; `energy.ts`, `optimization.ts` e o cálculo M03 não foram modificados. O provider separa veículo explorado, estudo confirmado, configuração energética da simulação e relógio. Seleção no catálogo não altera estudo nem execução; os botões de aplicação validam a transferência.

| ID | Identidade 2025 | Fontes | Geometria e licença |
| --- | --- | --- | --- |
| `polo-highline-2025` | Volkswagen Polo Highline 170 TSI | Gasolina C; etanol | VE-04B-R2, próprio, inspirado; ISC, referências não redistribuídas. |
| `corolla-xei-2025` | Toyota Corolla XEi 2.0 | Gasolina C; etanol | VE-06-COR-B-R2, próprio, inspirado; ISC, referências não redistribuídas. |
| `byd-dolphin-gs-2025` | BYD Dolphin GS | Eletricidade | M04-APROX, próprio, aproximação de hatch elétrico; ISC, sem recursos externos. |
| `hilux-srx-2025` | Toyota Hilux SRX 2.8 cabine dupla | Diesel B S10 | M04-APROX, próprio, aproximação de picape; ISC, sem recursos externos. |

Os dois últimos GLBs são blockouts de categoria e **não** reproduções fiéis dos respectivos veículos comerciais. Seus avisos aparecem na página e seus [manifestos](../../assets/vehicles/byd-dolphin-gs-2025/reference-manifest.md) e [contratos](../../assets/vehicles/hilux-srx-2025/asset-contract.json) detalham origem e limites. Os GLBs existentes do Polo e Corolla não foram substituídos. O GLB experimental, fonte Blender e contrato original continuam preservados sem dependência ativa na aplicação.

## Auditoria científica e de versões

`COMMERCIAL_PROFILES` guarda massa, `Cd`, área, rolamento, ar, gravidade, eficiência de propulsão e consumo basal/potência auxiliar como **estimativas de engenharia ou hipóteses de cenário** com unidade e método. Nenhum parâmetro foi calibrado experimentalmente; nenhum foi alterado no M04. `PBEV` institucional é referência de ciclo e não medição da curva de velocidade constante. O Polo usa uma avaliação editorial secundária para PBEV. Gasolina E32, diesel B15, poderes energéticos estimados e eficiência de recarga 0,90 do Dolphin permanecem como antes. Preços cadastrados da ANP/Coelba, período, localidade e personalização permanecem; não são valores em tempo real. Litros, kWh de bateria, kWh da rede e custo continuam separados.

| Perfil | Massa usada no modelo | Fonte publicada comparada | Situação |
| --- | ---: | ---: | --- |
| Polo Highline | 1.200 kg, estimada | Não confirmada nesta auditoria para a versão exata | Sem calibração. |
| Corolla XEi | 1.370 kg, estimada | [Toyota MY2025, coluna XEi](https://media.toyota.com.br/3323246f-2196-4358-9a12-2c9b95a83dbf.pdf#page=4): 1.415 kg | Divergência de 45 kg; valor homologado foi preservado. Não confundir com 1.410 kg da coluna Altis Premium 2.0. |
| Dolphin GS | 1.560 kg, estimada | [BYD Dolphin Brasil 2025](https://www.byd.com/content/dam/byd-site/br/fichas-t%C3%A9cnicas---update-2025/Ficha_Tecnica_Dolphin_06_2025.pdf#page=2): 1.412 kg | Divergência de 148 kg. A ficha não explicita a sigla GS; confirmar correspondência antes de substituir o perfil. |
| Hilux SRX | 2.160 kg, estimada | [Toyota Hilux cabine dupla MY25, coluna SRX](https://media.toyota.com.br/fca69174-ea34-495c-adc9-c57083f866d0.pdf#page=7): 2.125 kg | Divergência de 35 kg; valor homologado foi preservado. Não usar coluna SRX Plus. |

A mesma ficha BYD informa bateria de 44,9 kWh; o cadastro traz 44,9 kWh como estimativa não usada no cálculo. A correspondência exata da versão GS precisa ser comprovada antes de mudar sua classificação. A calibração científica segue pendente. Não se ajustaram coeficientes para deslocar artificialmente velocidades ótimas.

## Assets e desempenho

| Asset | Tamanho | Triângulos | Raiz, orientação e rodas |
| --- | ---: | ---: | --- |
| Polo | 1.989.764 B | 99.968 | `Vehicle_Root`, frente +X, vertical +Y, quatro pivôs. |
| Corolla | 1.702.820 B | 86.828 | Mesmo contrato de eixos e pivôs. |
| Dolphin aproximado | 109.668 B | 1.992 | Mesmo contrato; entre-eixos 2,700 m, raio 0,320 m. |
| Hilux aproximada | 139.772 B | 2.508 | Mesmo contrato; entre-eixos 3,085 m, raio 0,380 m. |

Antes do M04, os dois GLBs ativos somavam **3.692.584 B**. Após a adição dos dois aproximados, os quatro somam **3.942.024 B**, acréscimo de **249.440 B (6,76%)**. Polo e Corolla permanecem byte a byte inalterados. Esta comparação mede tamanho transferível e complexidade geométrica, **não** FPS ou tempo de quadro. Não havia medição de desempenho de navegador anterior reproduzível na mesma máquina e cenário; ganho ou perda de FPS antes/depois não pode ser afirmado. O carregamento efetivo, temas e responsividade são verificados nos testes de navegador.

`npm run test:glb` valida para os quatro GLBs hash, bytes, inventário, buffers e imagens externos, e Khronos glTF Validator. `npm run test:catalog` carrega cada arquivo no `GLTFLoader` real, verifica dimensões, materiais, orientação, escala, pivôs e raios contra seu contrato e rejeita correspondências cruzadas. Ambos os GLBs novos têm fonte editável `.blend` e gerador Python; os contratos são reproduzidos por `scripts/write-approx-contracts.mjs`. A geometria aproximada não atende a meta de comprimento ±10 mm de reprodução fiel: Dolphin difere 57,5 mm e Hilux 67 mm das fichas. Não há pivôs de esterçamento dianteiro.

## Integração e evidências

A visão geral apresenta identidades distintas para simulação e estudo. Veículos permite explorar os quatro GLBs e acionar aplicação explícita ao estudo ou à simulação. Matemática mantém rascunho local e resultado confirmado; sua seleção válida continua recalculando imediatamente. Simulação só aceita transferência quando pronta e usa ID, fonte, parâmetros e GLB correspondentes. Em execução ou pausada, a aplicação a partir do catálogo é recusada sem alterar o relógio. A mudança incompatível de fonte escolhe uma fonte válida e comunica a troca; preços personalizados da fonte são preservados.

Capturas de produção em [evidence/m04/](evidence/m04/): `catalog-<id>-light.png` e `catalog-<id>-dark.png` para os quatro veículos, `catalog-hilux-mobile-light.png`, `catalog-hilux-mobile-dark.png`, `study-dolphin.png` e `simulation-dolphin.png`. As capturas são evidência de renderização e layout, não prova de fidelidade comercial ou desempenho GPU. A revisão visual identificou blockouts simplificados para Dolphin e Hilux.

## Validação

| Comando | Resultado até esta etapa |
| --- | --- |
| `npm run test:math` | 25/25 aprovados após a integração funcional. |
| `npm run test:axis` | 5/5 aprovados após a integração funcional. |
| `npm run test:catalog` | 3/3 aprovados; quatro GLBs. |
| `npm run test:glb` | Quatro arquivos: hash, inventário e Khronos com 0 erros/0 warnings. |
| `npm run typecheck` | Aprovado após a última alteração funcional. |
| `npm run build` | Aprovado após a última alteração funcional. |
| `npm run test:browser` | 32/32 aprovados no build de produção; depois, M04 direcionado 3/3 após estabilizar capturas. |
| `git diff --check` | Aprovado após o fechamento documental; apenas aviso de normalização CRLF/LF em `energy-model.md`. |

`typecheck`, `test:catalog` e `test:glb` foram executados após a última alteração funcional; `build` e a suíte de navegador foram executados no mesmo estado da aplicação. `test:math` (25/25) e `test:axis` (5/5) foram executados antes das alterações finais de documentação e testes de navegador, que não modificaram os motores nem os tokens Axis; seus resultados permanecem válidos. Não houve migração de banco, alteração de autenticação ou integração externa a validar. Permanecem sem medição comparável o tempo de quadro/FPS anterior e o ensaio com leitor de tela real.

A primeira execução de `test:browser` teve 30/31 aprovados: um teste M01 procurava o texto antigo do link e foi atualizado. A segunda teve 30/31: a asserção de velocidade de um teste Axis foi intermitente antes de confirmar hidratação; o teste isolado passou 3/3 e sua espera foi estabilizada. A terceira teve 31/32: falha transitória do Windows ao abrir um PNG histórico M03; o teste isolado passou. A execução completa seguinte passou 32/32. As capturas históricas M01/M03 regravadas pela suíte foram repostas ao conteúdo anterior; as evidências novas permanecem em `evidence/m04/`.

## Checklist M04

| Item | Estado | Limite |
| --- | --- | --- |
| M04.01 Auditoria e catálogo | Implementado | Coeficientes continuam na fonte energética existente. |
| M04.02 Quatro veículos | Implementado | Dolphin e Hilux com geometria aproximada. |
| M04.03 Fontes energéticas | Implementado | Seis combinações e comunicação de troca incompatível. |
| M04.04 Fundamentação | Auditado | Divergências de massa; sem calibração. |
| M04.05 Representação 3D | Implementado com limite | Fidelidade comercial de dois assets pendente. |
| M04.06 Seleção veicular | Implementado | Inspeção visual desktop/mobile e temas realizada; aguarda homologação. |
| M04.07 Integração | Implementado | Estados separados e transferências validadas. |
| M04.08 Validação | Implementado, Em validação | Sem benchmark GPU anterior comparável. |

**Pendências para homologação do M04:** revisar fidelidade visual desejada de Dolphin e Hilux e as divergências científicas antes de qualquer calibração; medir desempenho GPU em hardware alvo se houver meta quantitativa. O ensaio com leitor de tela real permanece pendente para a homologação final do M08. Nenhum escopo de M05–M08 foi iniciado.

## Arquivos da entrega

- **Criados:** `assets/vehicles/generate-approximations.py`; `vehicle.blend`, `asset-contract.json` e `reference-manifest.md` de Dolphin e Hilux; seus dois GLBs em `public/vehicles/`; `scripts/write-approx-contracts.mjs`; `tests/m04.spec.ts`; este relatório e `evidence/m04/`.
- **Modificados:** `lib/vehicle-catalog.ts`, `components/scenario-provider.tsx`, `vehicle-studio.tsx/.css`, `energy-configuration.tsx`, `mathematics-lab.tsx`, `overview.tsx`, `workspace-shell.tsx`; `scripts/validate-glb.mjs`, `package.json`; testes de catálogo, integração, M01 e Axis; README e documentos oficiais de roadmap, visão, requisitos, fundamentos, arquitetura, padrão veicular e M03.
- **Removidos:** nenhum. O protótipo experimental, os GLBs anteriores, seus contratos e as capturas históricas foram preservados. `next-env.d.ts` já constava modificado no início da tarefa e não integra o M04.
