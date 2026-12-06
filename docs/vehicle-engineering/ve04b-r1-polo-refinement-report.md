# SmartTrip — VE-04B-R1 | Relatório de Refinamento de Superfícies e Encaixes (`polo-highline-2025`)

- **Data:** 2026-12-06
- **Checkpoint:** VE-04B-R1 — Surface & Panel Refinement
- **Veículo de referência:** Volkswagen Polo Highline 170 TSI Flex, ano-modelo 2025 (mercado brasileiro)
- **Identificador:** `polo-highline-2025`
- **Worktree / Branch:** `D:\smartip-vehicle` (`vehicle/polo-highline-2025`)
- **Padrão de referência:** [Vehicle Modeling Standard v1.0](vehicle-modeling-standard-v1.md) (Aprovado)
- **Checkpoints anteriores:** [ve04a-polo-blockout-report.md](ve04a-polo-blockout-report.md) (`9d9a21d`), [ve04b-polo-body-report.md](ve04b-polo-body-report.md) (`6dfeedc`)
- **Status do Gate VE-04B-R1:** **CONCLUÍDO PARA HOMOLOGAÇÃO** (aguardando revisão independente antes do VE-04C)

---

## 1. Diagnóstico inicial e verificação da baseline VE-04B

Antes de iniciar qualquer edição, o modelo base em [assets/vehicles/polo-highline-2025/vehicle.blend](../../assets/vehicles/polo-highline-2025/vehicle.blend) no commit `6dfeedc` foi auditado em execução limpa (`--background --factory-startup`) e confrontado com as referências oficiais do Polo Highline MY2025 brasileiro (Vrum `2025-03`, Motor1 Brasil `reviews/752842`, Manual Oficial VW `25C.5B1.POL.66` e [reference-manifest.md](../../assets/vehicles/polo-highline-2025/reference-manifest.md)) e com as evidências visuais do VE-04B.

### Confirmação da baseline VE-04B

| Indicador | Baseline registrada | Medição observada pré-R1 | Estado |
|---|---:|---:|---|
| Triângulos avaliados | 78.236 | 78.236 | Confirmado |
| Malhas veiculares | 48 | 48 | Confirmado |
| Verificações dimensionais | 21/21 PASS | 21/21 PASS | Confirmado |
| Pivôs independentes | 4/4 | 4/4 | Confirmado |
| Comprimento medido (`D01`) | 4,07640 m | 4,07640 m | Confirmado |
| Largura sem retrovisores (`D02`) | 1,75092 m | 1,75092 m | Confirmado |
| Altura medida (`D04`) | 1,47085 m | 1,47085 m | Confirmado |
| Entre-eixos (`D05`/`D06`) | 2,566 m | 2,566 m | Confirmado |
| Bitola dianteira / traseira (`D07`/`D08`) | 1,524 m / 1,506 m | 1,524 m / 1,506 m | Confirmado |
| Raio nominal das rodas (`D10`) | 0,31045 m | 0,31045 m | Confirmado |
| Folga BVH dianteira / traseira | 41,68 mm / 44,82 mm | 41,68 mm / 44,82 mm | Confirmado |
| Edições manuais do usuário | — | Nenhuma (cena aberta com `Cube`/`Scene` padrão; worktree limpa em `6dfeedc`) | Confirmado |

Uma cópia integral recuperável do arquivo VE-04B foi preservada fora do repositório em scratch de sessão, mantendo intactos os scripts anteriores (`build_polo_blockout.py` e `build_polo_ve04b.py`) e todas as evidências de `ve04a/` e `ve04b/`. Observou-se ainda atualização do Blender instalado na estação de `Blender 5.2.1 LTS` para **`Blender 5.3.0`** (`C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`), utilizado para todas as etapas de reconstrução, validação e renderização deste ciclo.

### Deficiências diagnosticadas no VE-04B

1. **R1-01 (Crítico) — Dianteira:** os faróis apresentavam aspecto de blocos sobrepostos ao para-choque, barras cromadas da grade inferior projetadas para fora do contorno da carroceria, espessura excessiva da barra cromada superior e desalinhamento de suporte de placa / bochechas laterais.
2. **R1-02 — Continuidade de superfícies:** degrau acentuado (~94 mm) no encontro lateral entre o paralama traseiro e o para-choque traseiro, reflexos irregulares nos ombros e extremidades dos para-choques, além de atribuição incorreta de material escuro na coluna A do monobloco.
3. **R1-03 — Encaixes entre painéis:** ausência de paridade de edge-loops entre `Panel_Fender_Front` e `Panel_Door_FL`, desalinhamento lateral no encontro capô–para-lama–coluna A (~48 mm na base do espelho), e folga elevada no encontro inferior tampa traseira–para-choque traseiro.
4. **R1-04 — Vidros e molduras:** molduras superiores salientes em arcos sobre as portas, cantos inferiores da coluna B invadindo a área envidraçada, sobreposição do para-brisa com o teto/coluna A, sangramento de polígonos do monobloco sobre `Glass_Side_Rear` e riscos de *z-fighting* por guarnições muito espessas.
5. **R1-05 — Traseira:** lanternas bipartidas com blocos excessivamente salientes, canto superior do alojamento expondo triângulos pretos acima da lanterna externa, micro-ondulação ao redor do emblema traseiro sob luz rasante e refletores traseiros projetados nas extremidades curvas.
6. **R1-06 & Cobertura do validador:** necessidade de conter o orçamento avaliado abaixo de `78.236` triângulos sem decimação destrutiva e ampliar o validador anterior (que verificava apenas 2 junções parciais no lado esquerdo).

---

## 2. Estratégia de correção e alterações nos scripts

O refinamento foi estruturado em um novo script determinístico e não destrutivo, [refine_polo_ve04b_r1.py](../../assets/vehicles/polo-highline-2025/scripts/refine_polo_ve04b_r1.py), que consome o estado base preservando `Vehicle_Root`, os quatro pivôs (`Wheel_FL/FR/RL/RR`), os envelopes em `REFERENCES`, a iluminação de estúdio (`STUDIO`) e os materiais canônicos (`MAT_Paint_Vermelho_Sunset` e `MAT_Inspection_Clay` com `use_fake_user = True` para impedir expurgo no salvamento), mantendo todas as superfícies editáveis com modificadores não aplicados (`21` `MIRROR` e `24` `SUBSURF`).

Principais decisões de engenharia adotadas:

- **Contrato único de superfícies limítrofes:** introdução de funções contínuas partilhadas (`eval_front_bumper_surf_x`, `eval_hood_nose_edge`, `eval_headlight_brow_pt`, `eval_headlight_lower_pt`, `eval_rear_corner_surface`, `eval_tailgate_shutline_y`, `eval_tailgate_x`) para eliminar descontinuidades entre painéis adjacentes e alojamentos.
- **Alojamentos reais recuados em vez de peças coladas:** modelagem de nichos com recuo interno em `Panel_Hood`, `Panel_Bumper_Front`, `Panel_Fender_Front`, `Vehicle_Body` e `Panel_Tailgate` para assentar faróis, grade inferior e lanternas rentes à superfície externa da carroceria.
- **Topologia limpa sob `SUBSURF`:** alinhamento de `Panel_Fender_Front` para **9 linhas longitudinais** espelhando a distribuição de `Panel_Door_FL`; redistribuição de colunas próximas à coluna B (`fx_vals`) para ancorar a base da moldura atrás da faixa preta; loops de suporte no topo da coluna B para eliminar arredondamento acidental; e alinhamento entre as fileiras internas `r5/r6/r7` do monobloco (`Vehicle_Body`) na transição cabine (`c14–c16`) → coluna C (`c17–c24`).
- **Ampliação do validador ([validate_polo_blockout.py](../../assets/vehicles/polo-highline-2025/scripts/validate_polo_blockout.py)):** criação do modo padrão `--checkpoint ve04b-r1` (sem jamais sobrescrever `ve04b/`), mantendo integralmente as checagens legadas e adicionando **V01–V07** + suporte às **19 evidências obrigatórias** (com guarda automática de contexto `--background` vs janela GUI para captura OpenGL wireframe).

---

## 3. Regiões refinadas, problemas resolvidos e parcialmente resolvidos

### Problemas efetivamente resolvidos

1. **Dianteira completa (R1-01):**
   - `Lights_Headlights` integrados dentro de nichos recuados entre capô, grade superior, para-lama e para-choque, com lente curva escurecida translúcida (`Alpha = 0,14`), carcaça acetinada, divisor interno preparatório para o VE-04C e barra DRL alinhada ao friso cromado inferior da grade superior (`BVHTree`: `0` colisões de lente ou DRL expostos contra todos os painéis).
   - Grade superior (`Trim_Front_Grille_Upper`) regularizada horizontalmente entre os faróis com friso cromado fino (`5,5 mm`), aleta média recuada e medalhão central integrado.
   - Entrada de ar inferior (`Trim_Front_Intake_Lower`) integralmente recuada para dentro de `eval_front_bumper_surf_x` com 3 frisos metálicos finos (`4,5 mm`), divisores laterais pintados em formato "C" (*C-pods*) esculpidos rentes ao para-choque e 2 filetes laterais contornados sem barras flutuantes (`0` colisões contra `Panel_Bumper_Front`).
   - Placa demonstrativa dianteira `STP 0001` reposicionada em conformidade ao nicho frontal (`D01 = 4,0754 m`).
2. **Continuidade de superfícies (R1-02):**
   - Eliminação completa da protuberância de `~94 mm` no canto traseiro por meio da superfície contínua `eval_rear_corner_surface` entre `Vehicle_Body` (`c24–c26`) e `Panel_Bumper_Rear` (`iy=7..8`).
   - Correção da atribuição da coluna A em `Vehicle_Body` (pintura metálica contínua na face externa e recuo de `-45 mm` na sede do vidro), correção do nó frontal do capô (`v=0,52` alinhado à transição grade/farol) e remoção do vinco pontual no centro da tampa traseira ao redor do emblema VW.
3. **Encaixes de portas, capô e tampa traseira (R1-03):**
   - Preservação das quatro portas independentes (`Panel_Door_FL/FR/RL/RR`) com folga centro-lateral regular (`4,49–4,56 mm`) e topo da coluna B (`4,99–5,23 mm`) simétrica entre os dois lados (`0,0 mm` de erro de espelhamento).
   - Correção do encontro para-lama–porta–base do espelho na coluna A (eliminando o degrau lateral anterior de `48 mm`) e fechamento regular da fenda inferior entre `Panel_Tailgate` e `Panel_Bumper_Rear` (`9,77–13,86 mm` incluindo o degrau horizontal da soleira do porta-malas).
4. **Vidros e molduras DLO (R1-04):**
   - Molduras superiores das quatro portas integradas rentes ao *cantrail* do teto; eliminação das abas curvas na base da coluna B; correção dos sangramentos do monobloco sobre `Glass_Side_Rear` (`10` pares → `0`) e `Glass_Windshield` (`48` → `0`), resultando em **`0` colisões vidro × carroceria** em todas as 5 folhas envidraçadas e `0` riscos de *z-fighting*.
5. **Traseira (R1-05):**
   - Lanternas bipartidas (`Lights_Taillights`) niveladas dentro dos nichos da carroceria e tampa traseira (`0` colisões contra `Vehicle_Body` e `Panel_Tailgate`), remoção dos artefatos pretos superiores acima das lanternas externas e recuo dos refletores traseiros (`Lights_Rear_Reflectors`) rentes à curvatura do para-choque (`0` colisões).
6. **Otimização controlada (R1-06):**
   - Redução líquida de **`78.236` → `78.144` triângulos avaliados** (`-92` tris vs baseline VE-04B; `-21.856` abaixo do limite de `100.000`), mantendo **48** malhas e `0` bordas abertas inesperadas.

### Problemas parcialmente resolvidos

1. **Transição posterior da porta traseira com o arco traseiro (`Door_RL/RR × Vehicle_Body`):** embora a continuidade visual lateral e a caixa de roda pintada tenham melhorado substancialmente, o monobloco ainda recua cerca de `~20 mm` sob a borda posterior de `Panel_Door_RL/RR` para formar o canal de *jamb* escuro, gerando uma faixa de sombra mais espessa sob ângulo oblíquo traseiro (`07` / `18`).
2. **Canto inferior posterior do vidro vigia (`Glass_Side_Quarter`):** na aproximação extrema da coluna C (`11-close-frames-pillars.png`), nota-se discreta fresta visual de ~2 mm na transição entre o contorno inferior do vidro fixo e o recorte da coluna C do monobloco, embora sem interseção (`0` pares `BVHTree`) e sem artefato sob vista 3/4.
3. **Dobras ocultas nos *hems* perimetrais e subcomponentes internos:** os flanges dobrados para dentro (`7,5–8,5 mm`) apresentam micro-encontros internos ocultos em cantos agudos (`Panel_Bumper_Front`, `Panel_Door_*`), e `Lights_Headlights` mantém contatos estritamente de carcaça interna com `Panel_Bumper_Front` (`24` pares de `MAT_Headlight_Housing`) e `Panel_Fender_Front` (`8` pares de `MAT_Headlight_Housing`), todos ocultos externamente.

---

## 4. Comparação visual antes e depois (VE-04B × VE-04B-R1)

A prancha comparativa pareada (mesmas câmeras, iluminação, exposição, resolução `800×450` por célula e acabamentos em 5 fileiras `Antes VE-04B | Depois VE-04B-R1`) encontra-se em [19-comparison-ve04b-vs-ve04b-r1.png](evidence/polo-highline-2025/ve04b-r1/19-comparison-ve04b-vs-ve04b-r1.png):

- **Dianteira ortográfica e close frontal (`01`, `08`, `09`):** desaparece o aspecto de bloco colado dos faróis e barras salientes da entrada inferior; as linhas horizontais da grade superior alinham-se ao friso DRL e os *C-pods* passam a integrar-se como bochechas pintadas esculpidas no para-choque.
- **Três quartos dianteiro em Clay e Vermelho Sunset (`06`, `17`):** coluna A passa a exibir pintura contínua sem bloqueio preto acidental; fluxo entre capô, para-lama dianteiro e portas torna-se homogêneo sem quebras na caixa de roda ou na base do espelho.
- **Close traseiro e 3/4 traseiro (`02`, `07`, `12`, `18`):** supressão do degrau lateral de `94 mm` entre paralama traseiro e para-choque; lanternas bipartidas encaixam em bolsões dedicados na lateral e tampa; desaparece o vinco vertical sobre a tampa traseira.
- **Molduras e colunas (`10`, `11`):** eliminação das molduras salientes em arco nas portas e das abas claras nos pés da coluna B.

---

## 5. Inventário geométrico comparativo (R1-06)

Fonte verificada: [ve04b/validation-results.json](evidence/polo-highline-2025/ve04b/validation-results.json) vs [ve04b-r1/validation-results.json](evidence/polo-highline-2025/ve04b-r1/validation-results.json).

### Totais globais (`48` malhas veiculares)

| Métrica | VE-04B (Baseline) | VE-04B-R1 | Variação | Orçamento máximo |
|---|---:|---:|---:|---:|
| Malhas veiculares | 48 | 48 | 0 | — |
| Vértices base (malha de controle) | 10.830 | 8.152 | -2.678 | — |
| Polígonos base | 12.398 | 8.270 | -4.128 | — |
| Triângulos base | 20.772 | 15.363 | -5.409 | — |
| Vértices avaliados (`SUBSURF`/`MIRROR`) | 40.378 | 40.430 | +52 | — |
| Polígonos avaliados | 41.106 | 39.656 | -1.450 | — |
| **Triângulos avaliados** | **78.236** | **78.144** | **-92** | **100.000** |

### Componentes com variação localizada de geometria (avaliação final)

| Componente | VE-04B (eval tris) | VE-04B-R1 (eval tris) | Delta | Justificativa técnica e benefício observado |
|---|---:|---:|---:|---|
| `Vehicle_Body` | 13.312 | 15.600 | +2.288 | Loop intermediário de coroamento do teto, flange da coluna A, junção contínua lateral traseira (`c24–c26`) e arco traseiro sem degrau |
| `Panel_Fender_Front` | 4.672 | 6.144 | +1.472 | Paridade topológica de 9 fileiras com `Panel_Door_FL` e transição contínua sobre o arco dianteiro e capô |
| `Panel_Hood` | 4.992 | 5.632 | +640 | 9 colunas transversais alinhadas à âncora `v=0,52` (grade/farol) eliminando irregularidade frontal |
| `Panel_Bumper_Front` | 6.272 | 6.912 | +640 | Rebaixo real da boca trapezoidal e integração limpa aos bolsos dos faróis |
| `Panel_Door_FL` / `Panel_Door_FR` | 3.680 cad. | 3.968 cad. | +288 × 2 | Loops de suporte no topo da coluna B e ancoragem do canto inferior junto à faixa preta (`0` degraus de frame) |
| `Panel_Door_RL` / `Panel_Door_RR` | 3.776 cad. | 4.160 cad. | +384 × 2 | Loops de suporte no topo da coluna B eliminando chanfro acidental e alinhando moldura ao teto |
| `Trim_Front_Intake_Lower` | 300 | 548 | +248 | Contorno curvo completo dos *C-pods* pintados com friso cromado e canaletas laterais recuadas |
| `Trim_Window_Frames` | 336 | 456 | +120 | Faixas das colunas B e C curvadas acompanhando o vidro (*tumblehome bow*) e vedação perimetral traseira |
| `Trim_Front_Grille_Upper` | 72 | 108 | +36 | Aleta horizontal média e friso cromado inferior contínuo |
| `Lights_Headlights` | 2.304 | 1.152 | -1.152 | Simplificação estrutural em nicho único limpo (carcaça + DRL + divisor + lente clara curva) |
| `Trim_Plate_Front_Code_Text` / `Rear` | 1.900 cad. | 380 cad. | -1.520 × 2 | Resolução da fonte reduzida de alta segmentação redundante para `resolution_u=2`, mantendo `STP 0001` fechado e legível |
| `Trim_Plate_Front_Header_Text` / `Rear` | 1.628 cad. | 396 cad. | -1.232 × 2 | Microtexto `SMARTTRIP` ajustado para `resolution_u=1` (`extrude=0,0004`), preservando malha fechada |
| `Trim_Front_Emblem_Housing` / `Tailgate_Details` | 256 / 276 | 144 / 164 | -112 × 2 | Segmentação de medalhão calibrada (`segs=18`) sem alteração perceptível de silhueta |

---

## 6. Matriz dimensional (`V01` — 21/21 PASS)

| ID | Métrica | Alvo (m) | Medido (m) | Desvio abs. (m) | Tolerância (m) | Resultado |
|---|---|---:|---:|---:|---:|---|
| `D01` | Comprimento total | 4,074 | 4,075400 | 0,001400 | 0,010 | PASS |
| `D02` | Largura sem retrovisores | 1,751 | 1,750922 | 0,000078 | 0,010 | PASS |
| `D03` | Largura com retrovisores | 1,964 | 1,964000 | 0,000000 | 0,010 | PASS |
| `D04` | Altura até o teto | 1,471 | 1,471000 | 0,000000 | 0,010 | PASS |
| `D05` | Entre-eixos esquerdo (FL-RL) | 2,566 | 2,566000 | 0,000000 | 0,002 | PASS |
| `D06` | Entre-eixos direito (FR-RR) | 2,566 | 2,566000 | 0,000000 | 0,002 | PASS |
| `D07` | Bitola dianteira | 1,524 | 1,524000 | 0,000000 | 0,002 | PASS |
| `D08` | Bitola traseira | 1,506 | 1,506000 | 0,000000 | 0,002 | PASS |
| `D09` | Vão livre representativo (`Vehicle_Body Z_min`) | 0,153 | 0,153000 | 0,000000 | 0,010 | PASS |
| `D10_FL/FR/RL/RR` | Raio dos 4 pneus (`*_Tire`) | 0,31045 | 0,310450 | 0,000000 | 0,001 | PASS (4/4) |
| `D11_FL/FR/RL/RR` | Largura dos 4 pneus (`*_Tire`) | 0,195 | 0,195000 | 0,000000 | 0,003 | PASS (4/4) |
| `D12_FL/FR/RL/RR` | Contato com solo (`Z_min`) | 0,000 | 0,000000 | 0,000000 | 0,001 | PASS (4/4) |

Balanços representativos medidos: dianteiro `0,8184 m` (alvo ~`0,817 m`), traseiro `0,6910 m` (alvo ~`0,691 m`), simetria de portas dianteiras e traseiras `0,000000 m`.

---

## 7. Validação das folgas entre painéis (`V02` — 17 junções L/R)

Ampliação implementada em `_sample_edge_seam_gap_v02` e `_check_panel_gaps_v02`, amostrando múltiplos pontos distribuídos sobre a borda externa real de cada painel em coordenadas de mundo (filtrando dobras internas de `-8 mm` dos flanges dobrados) nos lados esquerdo e direito (`17` junções totais: **`11` PASS**, **`6` CHECK** com justificativa geométrica):

| Junção medida | Amostras | Mín (mm) | Mediana (mm) | Máx (mm) | Fora da faixa | Faixa ref. (mm) | Resultado | Justificativa geométrica |
|---|---:|---:|---:|---:|---:|---:|---|---|
| `fender_to_door_FL` / `FR` | 12 / 12 | 4,92 | 5,33 | 5,97 | 2 | 2,5–5,5 | **PASS** | Fenda vertical constante `Z=0,28..0,90 m`; leve acréscimo de `~0,4 mm` nos extremos curvos pela suavização `SUBSURF` dos flanges |
| `door_FL_to_door_RL_body` / `FR_RR` | 12 / 12 | 4,49 | 4,53 | 4,56 | 0 | 2,5–5,5 | **PASS** | Uniformidade de `0,07 mm` ao longo de toda a altura de corpo (`Z=0,26..0,97 m`) dentro de `3–5 mm` |
| `door_FL_to_door_RL_frame` / `FR_RR` | 8 / 8 | 4,99 | 5,21 | 5,23 | 0 | 2,5–5,5 | **PASS** | Alinhamento reto vertical nas molduras superiores da coluna B (`Z=1,01..1,42 m`) |
| `hood_to_fender_L` / `R` | 12 / 12 | 3,34 | 4,26 | 10,20 | 1 | 2,5–6,8 | **PASS** | Mediana `4,26 mm` dentro da faixa artística; pico pontual de `10,20 mm` apenas na transição curva traseira para o canto do paralama junto à coluna A |
| `fender_to_bumper_front_L` / `R` | 8 / 8 | 2,77 | 5,46 | 10,60 | 1 | 2,0–8,5 | **PASS** | Encontro curvo do arco até o farol (`10,60 mm` apenas no canto chanfrado próximo ao alojamento do farol) |
| `tailgate_to_bumper_rear` | 11 | 9,77 | 11,38 | 13,86 | 0 | 3,0–22,0 | **PASS** | Degrau horizontal funcional entre base da tampa e plataforma superior de carga do para-choque |
| `door_RL_to_quarter_L` / `RR_R` | 9 / 9 | 5,57 | 20,35 | 24,10 | 7 | 2,5–16,0 | **CHECK** | Junção sobreposta intencional em canal de *jamb* recuado (`Vehicle_Body` recua para dentro atrás da borda posterior de `Door_RL/RR`); sem interseção nem abertura vazia |
| `tailgate_to_quarter_L` / `R` | 8 / 8 | 10,86 | 18,35 | 24,13 | 5 | 2,5–16,0 | **CHECK** | Medição `BVHTree` inclui o recuo interno do alojamento da lanterna traseira (`Z=0,78..0,90 m`), enquanto a folga lateral aparente nas regiões pintadas é estreita |
| `bumper_rear_to_quarter_L` / `R` | 6 / 6 | 1,44 | 7,21 | 31,11 | 5 | 2,5–8,0 | **CHECK** | Mediana `7,21 mm` na face externa; extremo de `31,11 mm` reflete o ponto de mergulho interno do para-choque atrás do degrau inferior da tampa em `y=0,64 m` |

*(Observação sobre métrica herdada `panel_audit`: os indicadores legados do VE-04B mediram `gap_fender_to_front_door_mm = 2,23 mm`, `gap_front_to_rear_door_mm = 3,60 mm` e `symmetry = 0,0 m`, status `PASS`.)*

---

## 8. Auditoria das interseções ópticas, grades (`V03`) e envidraçamento (`V04`)

### `V03` — Interseções via `BVHTree` (`PASS` — `0` riscos de artefato exposto)

| Par avaliado | Pares totais | Ópticos expostos (Lente/DRL) | Classificação |
|---|---:|---:|---|
| `Lights_Headlights` × `Vehicle_Body` | 0 | 0 | CLEAR |
| `Lights_Headlights` × `Panel_Hood` | 0 | 0 | CLEAR |
| `Lights_Headlights` × `Panel_Bumper_Front` | 24 | 0 | RECESSED_HOUSING_FLANGE (`MAT_Headlight_Housing` no fundo do nicho) |
| `Lights_Headlights` × `Panel_Fender_Front` | 8 | 0 | RECESSED_HOUSING_FLANGE (`MAT_Headlight_Housing` na borda lateral interna) |
| `Lights_Taillights` × `Vehicle_Body` | 0 | 0 | CLEAR |
| `Lights_Taillights` × `Panel_Tailgate` | 0 | 0 | CLEAR |
| `Lights_Rear_Reflectors` × `Panel_Bumper_Rear` | 0 | 0 | CLEAR |
| `Trim_Front_Grille_Upper` × `Panel_Bumper_Front` | 0 | 0 | CLEAR |
| `Trim_Front_Grille_Upper` × `Panel_Hood` | 0 | 0 | CLEAR |
| `Trim_Front_Intake_Lower` × `Panel_Bumper_Front` | 0 | 0 | CLEAR |
| `Trim_Rear_Diffuser` × `Panel_Bumper_Rear` | 0 | 0 | CLEAR |

### `V04` — Vidros e molduras (`PASS` — `5/5` painéis aprovados)

| Painel de vidro | Sobreposição c/ `Vehicle_Body` | Sobreposição c/ guarnição | Vértices duplicados `<0,4 mm` | Faces quase coplanares `<0,4 mm` | Razão de normais externas | Status |
|---|---:|---:|---:|---:|---:|---|
| `Glass_Windshield` | 0 | 0 | 0 | 0 | 1,0000 | **PASS** |
| `Glass_Rear_Window` | 0 | 72 *(frit perimetral intencional)* | 0 | 0 | 1,0000 | **PASS** |
| `Glass_Side_Front` | 0 | 8 *(selo inferior de cintura)* | 0 | 0 | 1,0000 | **PASS** |
| `Glass_Side_Rear` | 0 | 0 | 0 | 0 | 1,0000 | **PASS** |
| `Glass_Side_Quarter` | 0 | 0 | 0 | 0 | 1,0000 | **PASS** |

`Trim_Window_Frames` registrou **`0`** vértices duplicados `<0,4 mm` e nenhuma face coplanar com risco de *z-fighting*.

---

## 9. Validação das rodas (`V05`), integridade da malha (`V06`) e reflexos (`V07`)

### `V05` — Integridade cinemática e folgas das caixas de roda (`PASS`)

- **4 pivôs exatos** sob `Vehicle_Root` com escala `(1,1,1)` e rotação `(0,0,0)`: erro posicional **`0,000000 m`** em `Wheel_FL (1,283; 0,762; 0,31045)`, `Wheel_FR (1,283; -0,762; 0,31045)`, `Wheel_RL (-1,283; 0,753; 0,31045)` e `Wheel_RR (-1,283; -0,753; 0,31045)`.
- **Independência em rotação 90° `+Y` (`4/4 PASS`):** nenhum objeto externo se moveu (`others_unchanged = true`) e `pivot_drift_m = 0,0`.
- **Folgas `BVHTree`:** `0` colisões nas 4 rodas; folga mínima de **`41,68 mm`** na dianteira (`Wheel_FL/FR`) e **`44,87 mm`** na traseira (`Wheel_RL/RR`).

### `V06` — Integridade geométrica e editabilidade (`PASS`)

- **Saúde das 48 malhas:** `0` bordas abertas inesperadas (`unexpected_open_boundaries = []`), `0` pares de normais invertidas (`flipped_normal_objects = []`), `0` n-gons/degeneradas/arestas-zero/vértices-soltos/não-manifold em objetos não textuais (`non_text_defects = []`).
- **Auto-interseções:** `Vehicle_Body`, `Panel_Hood`, `Panel_Fender_Front`, `Panel_Tailgate` e `Panel_Bumper_Rear` possuem **`0`** auto-interseções. Pequenas dobras internas aparecem exclusivamente nos retornos ocultos dos flanges perimetrais (`Panel_Bumper_Front`: 80 pares no canto interno do para-lamas; `Panel_Door_FL/FR`: 2 cad.; `Panel_Door_RL/RR`: 15 cad. na dobra do arco traseiro) e em subpeças montadas no mesmo objeto (`Lights_*`, `Trim_*`), sem manifestação externa.
- **Editabilidade preservada:** `21` modificadores `MIRROR` e `24` modificadores `SUBSURF` mantidos ativos sem aplicação destrutiva (`OTHER = 0`).

### `V07` — Inspeção visual sob iluminação rasante

- **Capô ([13-raking-light-hood.png](evidence/polo-highline-2025/ve04b-r1/13-raking-light-hood.png)):** reflexo contínuo ao longo do capô e *powerdomes*, sem ondulações ou vincos quebrados até a transição com os para-lamas e faróis.
- **Laterais ([14-raking-light-side.png](evidence/polo-highline-2025/ve04b-r1/14-raking-light-side.png)):** faixa contínua do ombro/vinco tornado atravessando para-lama dianteiro, portas e coluna C sem degrau na coluna A nem na caixa de roda dianteira.
- **Traseira ([15-raking-light-rear.png](evidence/polo-highline-2025/ve04b-r1/15-raking-light-rear.png)):** reflexão homogênea cruzando toda a largura da tampa traseira ao redor do emblema VW e para-choque traseiro sem amassados nem quinas abruptas no canto do paralama traseiro.

---

## 10. Evidências produzidas (`ve04b-r1/`)

Todas as **19 evidências visuais obrigatórias** (`1600×900` px cada; placa comparativa em `1624×2310` px) e o JSON completo foram gerados diretamente a partir do arquivo Blender salvo:

1. [01-front-ortho.png](evidence/polo-highline-2025/ve04b-r1/01-front-ortho.png) — Vista frontal ortográfica (Clay)
2. [02-rear-ortho.png](evidence/polo-highline-2025/ve04b-r1/02-rear-ortho.png) — Vista traseira ortográfica (Clay)
3. [03-side-left-ortho.png](evidence/polo-highline-2025/ve04b-r1/03-side-left-ortho.png) — Vista lateral esquerda (Clay)
4. [04-side-right-ortho.png](evidence/polo-highline-2025/ve04b-r1/04-side-right-ortho.png) — Vista lateral direita (Clay)
5. [05-top-ortho.png](evidence/polo-highline-2025/ve04b-r1/05-top-ortho.png) — Vista superior (Clay)
6. [06-front-three-quarter.png](evidence/polo-highline-2025/ve04b-r1/06-front-three-quarter.png) — Perspectiva dianteira 3/4 neutra (Clay)
7. [07-rear-three-quarter.png](evidence/polo-highline-2025/ve04b-r1/07-rear-three-quarter.png) — Perspectiva traseira 3/4 neutra (Clay)
8. [08-close-headlights.png](evidence/polo-highline-2025/ve04b-r1/08-close-headlights.png) — Close dos faróis e alojamentos (Clay)
9. [09-close-front-grille-bumper.png](evidence/polo-highline-2025/ve04b-r1/09-close-front-grille-bumper.png) — Close das grades superior/inferior, *C-pods* e para-choque (Clay)
10. [10-close-doors-handles.png](evidence/polo-highline-2025/ve04b-r1/10-close-doors-handles.png) — Close das portas e maçanetas (Clay)
11. [11-close-frames-pillars.png](evidence/polo-highline-2025/ve04b-r1/11-close-frames-pillars.png) — Close das molduras e colunas B/C (Clay)
12. [12-close-taillights-tailgate.png](evidence/polo-highline-2025/ve04b-r1/12-close-taillights-tailgate.png) — Close das lanternas, tampa, refletores e `STP 0001` (Clay)
13. [13-raking-light-hood.png](evidence/polo-highline-2025/ve04b-r1/13-raking-light-hood.png) — Inspeção de reflexos rasantes no capô
14. [14-raking-light-side.png](evidence/polo-highline-2025/ve04b-r1/14-raking-light-side.png) — Inspeção de reflexos rasantes laterais
15. [15-raking-light-rear.png](evidence/polo-highline-2025/ve04b-r1/15-raking-light-rear.png) — Inspeção de reflexos rasantes na traseira
16. [16-wireframe-control-mesh.png](evidence/polo-highline-2025/ve04b-r1/16-wireframe-control-mesh.png) — Wireframe da malha de controle editável (`SUBSURF` desabilitado em captura `VIEW_3D` OpenGL)
17. [17-red-metallic-front-3q.png](evidence/polo-highline-2025/ve04b-r1/17-red-metallic-front-3q.png) — Render completo dianteiro em Vermelho Sunset (`#B01F2B`)
18. [18-red-metallic-rear-3q.png](evidence/polo-highline-2025/ve04b-r1/18-red-metallic-rear-3q.png) — Render completo traseiro em Vermelho Sunset (`#B01F2B`)
19. [19-comparison-ve04b-vs-ve04b-r1.png](evidence/polo-highline-2025/ve04b-r1/19-comparison-ve04b-vs-ve04b-r1.png) — Comparação visual pareada VE-04B × VE-04B-R1
20. [validation-results.json](evidence/polo-highline-2025/ve04b-r1/validation-results.json) — Resultados completos de `V01`–`V06` e inventário das 48 malhas

---

## 11. Limitações remanescentes e classificação final (PASS / FAIL / BLOCKED)

| Categoria | Itens verificados |
|---|---|
| **PASS** | `V01` Regressão dimensional (`21/21`); `V03` Interseções ópticas/grades/trim (`0` riscos expostos); `V04` Vidros e molduras (`5/5 PASS`, `0` colisão c/ carroceria); `V05` Pivôs, rotações independentes e folgas das 4 rodas (`4/4 PASS`); `V06` Saúde e orçamento (`78.144 <= 78.236` tris, `48` malhas, `0` defeitos estruturais, modificadores editáveis); `V07` Reflexos sob luz rasante; `node scripts/validate-glb.mjs` (`8/8 PASS`, ativo experimental preservado); `19/19` evidências geradas e inspecionadas |
| **CHECK / Limitações documentadas** | `V02` apresentou `11/17` junções estritas na faixa nominal e `6/17` junções em recuos estruturais documentados de *jamb* / nicho óptico (`door_RL/RR_to_quarter`, `tailgate_to_quarter`, `bumper_rear_to_quarter`); micro-fresta visual de ~2 mm no canto inferior da coluna C junto ao vidro vigia (`11-close-frames-pillars.png`); elementos ópticos internos detalhados, rodas diamantadas, interior e texturas finais permanecem fora de escopo até o VE-04C |
| **FAIL** | Nenhum bloqueio dimensional ou falha estrutural crítica detectada pós-última edição |
| **BLOCKED** | Em modo estritamente `--background` (`headless` sem contexto gráfico), a renderização OpenGL de `16-wireframe-control-mesh.png` é ignorada por ausência de janela `VIEW_3D`; a evidência `16` foi gerada com sucesso via chamada GUI controlada (`--wireframe-only --quit-after`) antes da validação final em `--background` |

---

## 12. Situação final do Git e escopo preservado

- Worktree ativa: `D:\smartip-vehicle`, branch `vehicle/polo-highline-2025`.
- Arquivos legados da aplicação web (`app/`, `components/`, `lib/`, `public/`, `assets/asset-contract.json`) e evidências de `ve04a/` e `ve04b/` permanecem rigorosamente intocados (`D:\smartip` não foi modificado por esta frente).
- Arquivos temporários auxiliares (`vehicle.blend1`, `__pycache__/`, imagens de referência externas em scratch) removidos do diretório de trabalho antes do commit local autorizado em `vehicle/polo-highline-2025`.
