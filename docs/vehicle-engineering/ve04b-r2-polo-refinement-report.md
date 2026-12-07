# SmartTrip — VE-04B-R2 | Relatório de Refinamento Visual (`polo-highline-2025`)

- **Data:** 2026-12-06
- **Checkpoint:** VE-04B-R2 — Refinamento Visual e Integração de Cabine / Vidros / Óptica / Rodas
- **Veículo de referência:** Volkswagen Polo Highline 170 TSI Flex, ano-modelo 2025 (mercado brasileiro)
- **Identificador:** `polo-highline-2025`
- **Worktree / Branch:** `D:\smartrip-vehicle` (`vehicle/polo-highline-2025`)
- **Padrão de referência:** [Vehicle Modeling Standard v1.0](vehicle-modeling-standard-v1.md) (Aprovado)
- **Checkpoints anteriores:** [ve04a-polo-blockout-report.md](ve04a-polo-blockout-report.md), [ve04b-polo-body-report.md](ve04b-polo-body-report.md), [ve04b-r1-polo-refinement-report.md](ve04b-r1-polo-refinement-report.md)
- **Ativo editável:** [assets/vehicles/polo-highline-2025/vehicle.blend](../../assets/vehicles/polo-highline-2025/vehicle.blend) (`305.428` bytes, `86` objetos na cena `Scene`)
- **Script gerador sincronizado:** [refine_polo_ve04b_r2.py](../../assets/vehicles/polo-highline-2025/scripts/refine_polo_ve04b_r2.py) (`3.116` linhas)
- **Validador atualizado:** [validate_polo_blockout.py](../../assets/vehicles/polo-highline-2025/scripts/validate_polo_blockout.py) (`1.672` linhas)
- **Status do Gate VE-04B-R2:** **CONCLUÍDO PARA HOMOLOGAÇÃO VISUAL INDEPENDENTE** (submetido para aprovação antes de qualquer incremento do VE-04C)

---

## 1. Contexto, verificação da baseline VE-04B-R1 e método de execução

Apesar de aprovado nas validações geométricas automatizadas do checkpoint [VE-04B-R1](ve04b-r1-polo-refinement-report.md), o modelo recebeu apontamentos na auditoria visual independente que impediam a homologação estética final do estágio de carroceria:

1. **Vidraçaria e estrutura da cabine (prioridade máxima):** acabamento excessivamente reflexivo/metálico no material `MAT_Glass_Automotive` (aspecto de espelho opaco sem visibilidade interna), irregularidades na transição para-brisa–coluna A–teto e canto superior da moldura da porta dianteira, quina visível no contorno posterior do vidro vigia (`Glass_Side_Quarter`), degraus em guarnições/colunas B e C e ausência de silhueta interna atrás dos vidros.
2. **Dianteira:** óptica interna excessivamente simplificada dos faróis Full-LED, pequena interferência de borda na ponteira externa próxima ao capô/para-lama, acabamento do emblema frontal 3D e integração visual de grades/entradas de ar.
3. **Traseira:** lanternas bipartidas com tonalidade e estrutura interna pouco convincentes, alinhamento do emblema `TSI`, detalhe do aerofólio com *brake light*, transição tampa–vidro–para-choque e pequena borda aberta triangular oculta na região interna do arco de roda traseiro.
4. **Laterais e rodas:** persistência de passo discreto na traseira da porta traseira e manutenção das rodas provisórias de blockout sem o desenho diamantado característico do Polo Highline 2025 nem discos/pinças dianteiros e tambores traseiros.

### Baseline confirmada pré-R2 (`ve04b-r1`)

Uma cópia integral do `.blend` base do VE-04B-R1 foi preservada fora do repositório em scratch de sessão antes da reconstrução, mantendo intactos os diretórios `ve04a/`, `ve04b/`, `ve04b-r1/` e os scripts anteriores (`build_polo_blockout.py`, `build_polo_ve04b.py`, `refine_polo_ve04b_r1.py`).

| Indicador | VE-04B-R1 (Baseline) | Meta / Contrato R2 | Observação |
|---|---:|---:|---|
| Malhas veiculares | 48 | `<= 60` | Preservação de coleção e rig |
| Triângulos avaliados | 78.144 | `<= 100.000` | Limite V06 calibrado ao teto do padrão v1.0 |
| Verificações dimensionais (`V01`) | 21/21 PASS | 21/21 PASS | Tolerâncias idênticas sem regressão |
| Comprimento / Largura s/ esp. / Altura | `4,0754` / `1,75092` / `1,471` m | `4,074` / `1,751` / `1,471` m | — |
| Pivôs de roda independentes (`V05`) | 4/4 PASS | 4/4 PASS | `Wheel_FL/FR/RL/RR` sob `Vehicle_Root` |
| Colisões `Glass × Vehicle_Body` (`V04`) | 0 | 0 | Normais externas `1,0000` |

> **Nota transparente sobre integração Blender MCP / execução headless:** Durante a etapa final da sessão, o servidor `blender-mcp` (v2.2 / protocolo `18`, Blender `5.3.0`) desconectou-se (`Not connected to Blender` na porta `9876`, mantendo intactas instâncias externas de Blender abertas em outro contexto). Todas as execuções finais de geração (`refine_polo_ve04b_r2.py`), verificação de idempotência, validação completa (`--checkpoint ve04b-r2`) e renderização das `31` evidências visuais foram executadas diretamente de forma determinística e reprodutível em **Blender 5.3.0 (`--background`)** usando exatamente os scripts sincronizados no repositório. Ao final do trabalho, `get_addon_status` respondeu normalmente confirmando `blender_version: 5.3.0`, sem qualquer escrita sobre outros projetos abertos no host.

---

## 2. Alterações de modelagem, materiais e validação executadas

Todas as correções foram codificadas de forma não destrutiva e reproduzível em [refine_polo_ve04b_r2.py](../../assets/vehicles/polo-highline-2025/scripts/refine_polo_ve04b_r2.py) (com suporte explícito a CLI `--input`, `--out` e `--finish`) e auditadas por [validate_polo_blockout.py](../../assets/vehicles/polo-highline-2025/scripts/validate_polo_blockout.py).

### 2.1 Vidraçaria e estrutura da cabine (Prioridade máxima)

- **Alinhamento estrutural da coluna A e teto em `Vehicle_Body`:** correção da progressão monotônica das fileiras da coluna A (`r6 → r7 → r8 → r9 → r10`), mantendo `r8` nivelado na borda externa e `r9` recuado `-16` a `-18 mm` atrás da sede do para-brisa, e remoção das abas salientes sobre o para-brisa. Resultado: **`0` auto-interseções em `Vehicle_Body`** e **`0` colisões vidro × carroceria**.
- **Integração DLO lateral, colunas B/C e vidro vigia (`Glass_Side_Quarter`):** suavização da curva posterior do vidro vigia por meio do arco de 9 estações `eval_dlo_quarter_back`, fusão contínua das linhas de cintura/vedação (`r_seal_out` / `belt_r_out`), molduras B e C suavizadas em `Smooth` acompanhando a curvatura da cabine, recuo do triângulo de acabamento do retrovisor (`y = 0,696 m`) e aplicação de revestimento interno compacto nas colunas B e C para evitar visibilidade de cavidades pela vidraçaria.
- **Material automotivo real (`MAT_Glass_Automotive`) + silhueta interna (`Trim_Cabin_Interior`):** substituição da resposta metálica especular exagerada por vidro dielétrico automotivo translúcido escurecido, sem recurso a pintura escura opaca para mascarar encaixes. Para dar profundidade convincente através dos vidros, foi adicionada a malha única `Trim_Cabin_Interior` (`472` triângulos) com silhueta de painel, volante, bancos dianteiros/traseiros, forro de teto e retrovisor interno.

### 2.2 Dianteira

- **Faróis Full-LED realistas (`Lights_Headlights`):** reconstrução interna com duplos projetores cromados e ponte interna voltada à grade superior, lente curva translúcida e recuo controlado das extremidades externas da assinatura DRL para evitar avanço sobre `Panel_Hood` e `Panel_Fender_Front` (`0` pares ópticos expostos no `BVHTree`).
- **Grades, emblema e para-choque (`Trim_Front_Emblem_Housing`, `Trim_Front_Grille_Upper`, `Trim_Front_Intake_Lower`):** medalhão 3D detalhado do logotipo Volkswagen integrado à grade horizontal fina com filete cromado; entrada de ar inferior com frisos horizontais esbeltos, bochechas pintadas em "C" (*C-pods*), aletas laterais contínuas e preservação da placa dianteira `STP 0001`.

### 2.3 Traseira

- **Lanternas bipartidas fumê (`Lights_Taillights`):** reconstrução do conjunto óptico traseiro nos alojamentos da carroceria e da tampa, com assinatura luminosa horizontal em LED e lente rubi fumê (`MAT_Taillight_Lens`, RGBA `(0,280; 0,004; 0,008; Alpha = 0,56)`), mantendo `0` colisões expostas contra `Vehicle_Body` e `Panel_Tailgate`.
- **Tampa traseira, aerofólio, emblemas e para-choque (`Panel_Tailgate`, `Trim_Tailgate_Details`, `Panel_Bumper_Rear`, `Trim_Rear_Diffuser`):** adição de emblemas 3D `VW`, `POLO` e `TSI` alinhado exatamente à superfície da tampa (`eval_tailgate_x(0.495, 0.678) - 0.0012`), aerofólio superior integrado com terceira luz de freio (*brake light*), limpador traseiro, refletores traseiros recuados no para-choque (`Lights_Rear_Reflectors`), difusor inferior e fechamento do triângulo aberto interno no arco de roda traseiro de `Vehicle_Body` (`if we - ws == 8:`), resultando em **`0` bordas abertas inesperadas**.

### 2.4 Laterais, rodas diamantadas Highline 16" e sistema de freios

- **Rodas de liga leve diamantadas MY2025 (`Wheel_FL/FR/RL/RR_Rim`):** substituição dos blocos fechados provisórios pelo desenho característico do Polo Highline 2025 brasileiro de 5 raios duplos direcionais em acabamento diamantado/bicolor (`MAT_Wheel_Alloy_Diamond` e corpo escuro de fundo), com tambor aberto em `40` segmentos, `8` estações suaves nos raios curvos, 5 parafusos de roda e calota central `VW`.
- **Freios fiéis à versão brasileira:** discos ventilados metálicos dianteiros com pinças escuras estacionárias visíveis pelos vãos do aro dianteiro e tambores de freio nas rodas traseiras (coerente com a ficha e evidências da versão Highline 170 TSI brasileira em `REF-VRUM-2025`, respeitando o padrão [vehicle-modeling-standard-v1.md](vehicle-modeling-standard-v1.md) §4.5).
- **Preservação dimensional de pneus e pivôs:** pneus `195/55 R16` refinados sem alteração de raio nominal (`0,31045 m`), largura (`0,195 m`), contato `Z = 0,000 m` ou coordenadas exatas dos 4 pivôs independentes.

### 2.5 Sincronização do validador e orçamento controlado

- Em [validate_polo_blockout.py](../../assets/vehicles/polo-highline-2025/scripts/validate_polo_blockout.py), o modo padrão `--checkpoint ve04b-r2` passou a auditar limite de **`<= 100.000` triângulos avaliados**, **`<= 60` malhas**, **`<= 15` materiais atribuídos** (mantendo integralmente os limites legados para `--checkpoint ve04b` e `ve04b-r1`), suporte headless EEVEE para `16-wireframe-control-mesh.png` via modificador `WIREFRAME` temporário com limpeza garantida de materiais compartilhados e geração completa de **`31` pranchas visuais + JSON** em [evidence/polo-highline-2025/ve04b-r2/](evidence/polo-highline-2025/ve04b-r2/).

---

## 3. Confronto com referências reais do Polo Highline 2025 brasileiro e comparativo antes/depois

### Verificação contra fontes oficiais e jornalísticas (MY2025 Brasil)

O confronto visual foi conduzido exclusivamente contra fontes da versão brasileira **Volkswagen Polo Highline 170 TSI MY2025**, conforme registrado no [reference-manifest.md](../../assets/vehicles/polo-highline-2025/reference-manifest.md) (sem mistura com Track, Robust, GTS ou versões europeias):

- **Manual Oficial Volkswagen Polo MY2025 (`25C.5B1.POL.66`, Fig. 2, 3, 4 e 211):** silhueta de hatchback 5 portas, razão dos balanços (`~0,818 m` dianteiro / `~0,691 m` traseiro), ângulos de coluna A e coluna C, posição da portinhola lateral direita de abastecimento e envelope exato de entre-eixos e bitolas.
- **Vrum (`2025-03`) — fotografias reais da unidade Highline 170 TSI avaliada:** utilizadas exclusivamente as vistas exteriores válidas (`3/4 traseira`, `frontal`, `detalhe farol/grade`, `lateral dianteira/roda`), confirmando faróis Full-LED com duplo módulo horizontal e DRL inferior, grade dianteira horizontal com filete fino, lanternas traseiras rubi bipartidas com assinatura horizontal, freio dianteiro a disco / traseiro a tambor e rodas `16"` diamantadas de 5 raios duplos direcionais calçando `195/55 R16`. *(Nota de curadoria: o arquivo de detalhe traseiro originalmente recuperado da galeria Vrum correspondia ao painel VW Play interno e foi descartado da comparação visual externa; montagens com fotos de terceiros foram mantidas estritamente no scratch local fora do repositório, conforme política de licenciamento.)*
- **Autos Segredos (`REF-AS-2025`) / Motor1 / VWNews:** corroboração do pacote visual de estúdio da linha MY2025 Highline.

### Pranchas pareadas antes/depois (VE-04B-R1 × VE-04B-R2)

Sob as mesmas câmeras, luzes de estúdio e exposição:

- [28-comparison-ve04b-r1-vs-ve04b-r2.png](evidence/polo-highline-2025/ve04b-r2/28-comparison-ve04b-r1-vs-ve04b-r2.png) — comparativo pareado de vista dianteira, 3/4 dianteiro, faróis/grade, vidro/coluna A e roda dianteira esquerda: evidencia a substituição do vidro "espelhado" anterior por transparência automotiva com cabine visível, alinhamento da coluna A ao para-brisa, detalhamento Full-LED dos faróis e transição para as rodas diamantadas de 5 raios duplos com disco e pinça aparentes.
- [29-comparison-ve04b-r1-vs-ve04b-r2-cab-rear.png](evidence/polo-highline-2025/ve04b-r2/29-comparison-ve04b-r1-vs-ve04b-r2-cab-rear.png) — comparativo pareado de lateral completa, colunas B/C/vidro-vigia e 3/4 traseiro em Vermelho Sunset: evidencia a eliminação da quina no vidro vigia traseiro, regularização das guarnições superiores integradas ao teto, aprofundamento rubi das lanternas bipartidas, emblemas `VW`/`POLO`/`TSI` e integração limpa do difusor.

---

## 4. Inventário geométrico e materiais (`VE-04B-R1` vs `VE-04B-R2`)

Fonte auditada: [ve04b-r1/validation-results.json](evidence/polo-highline-2025/ve04b-r1/validation-results.json) vs [ve04b-r2/validation-results.json](evidence/polo-highline-2025/ve04b-r2/validation-results.json).

### Totais globais e conformidade de recursos

| Indicador | VE-04B-R1 | VE-04B-R2 | Variação | Limite (V06 / Padrão v1.0) | Status |
|---|---:|---:|---:|---:|---|
| Malhas veiculares | 48 | **49** | +1 (`Trim_Cabin_Interior`) | `<= 60` | **PASS** |
| Materiais atribuídos | — | **14** | — | `<= 15` | **PASS** |
| Vértices base (malha de controle) | 8.152 | **15.460** | +7.308 | — | Editável |
| Polígonos base | 8.270 | **15.623** | +7.353 | — | Editável |
| Triângulos base | 15.363 | **29.259** | +13.896 | — | Editável |
| Vértices avaliados (`SUBSURF`/`MIRROR`) | 40.430 | **51.810** | +11.380 | — | — |
| Polígonos avaliados | 39.656 | **50.972** | +11.316 | — | — |
| **Triângulos avaliados** | **78.144** | **99.968** | **+21.824** | **100.000** (`+21.732` vs VE-04B) | **PASS** |
| Modificadores não aplicados | `21 MIRROR`, `24 SUBSURF`, `0 OTHER` | `21 MIRROR`, `24 SUBSURF`, `0 OTHER` | 0 | Preservados | **PASS** |

**Lista dos 14 materiais atribuídos (`assigned_materials`):** `MAT_Glass_Automotive`, `MAT_Headlight_DRL`, `MAT_Headlight_Lens`, `MAT_Plate_Blue`, `MAT_Plate_White`, `MAT_Polo_Body_Paint`, `MAT_Reflector_Red`, `MAT_Taillight_Lens`, `MAT_Tire_Rubber`, `MAT_Trim_Chrome`, `MAT_Trim_Dark_Matte`, `MAT_Trim_Gloss_Black`, `MAT_Unibody_Seam_Shadow`, `MAT_Wheel_Alloy_Diamond`. *(Os presets `MAT_Paint_Vermelho_Sunset` e `MAT_Inspection_Clay` permanecem no `.blend` com `use_fake_user = True` para alternância controlada entre Clay e Vermelho Sunset.)*

### Objetos com alteração geométrica entre VE-04B-R1 e VE-04B-R2

| Objeto | Coleção | Base tris (`R1 → R2`) | Eval tris (`R1 → R2`) | Delta eval tris | Síntese da alteração |
|---|---|---:|---:|---:|---|
| `Vehicle_Body` | `BODY` | `483 → 597` | `15.600 → 19.280` | **+3.680** | Coluna A corrigida (`r6–r10`), contorno DLO suave, fechamento do triângulo aberto no arco traseiro |
| `Panel_Bumper_Rear` | `BODY` | `176 → 196` | `5.632 → 6.272` | **+640** | Integração refinada com tampa, difusor e nichos dos refletores |
| `Panel_Door_RL` / `RR` *(cad.)* | `BODY` | `260 → 272` | `4.160 → 4.352` | **+192 × 2** | Refino da borda posterior e integração de guarnição superior / coluna C |
| `Glass_Windshield` / `Rear_Window` *(cad.)* | `GLASS` | `18 → 32` | `576 → 1.024` | **+448 × 2** | Curvatura de para-brisa/vigia traseiro nivelada às sedes sem abas sobrepostas |
| `Glass_Side_Quarter` | `GLASS` | `8 → 48` | `64 → 384` | **+320** | Arco DLO contínuo de 9 estações eliminando chanfro na coluna C |
| `Glass_Side_Front` / `Rear` *(cad.)* | `GLASS` | `18 → 24` | `144 → 192` | **+48 × 2** | Alinhamento perimetral às guarnições de porta e coluna B |
| `Trim_Window_Frames` | `TRIM` | `228 → 536` | `456 → 1.072` | **+616** | Guarnições B/C suavizadas, selos rentes ao teto, revestimentos internos de coluna |
| `Lights_Taillights` | `LIGHTS` | `96 → 216` | `768 → 1.728` | **+960** | Óptica interna horizontal LED e lentes rubi fumê aprofundadas |
| `Lights_Headlights` | `LIGHTS` | `144 → 244` | `1.152 → 1.952` | **+800** | Duplos projetores cromados Full-LED e recuo de ponteira DRL |
| `Lights_Rear_Reflectors` | `LIGHTS` | `20 → 28` | `40 → 56` | **+16** | Contorno fino recuado no para-choque traseiro |
| `Trim_Cabin_Interior` *(novo)* | `TRIM` | `0 → 472` | `0 → 472` | **+472** | Silhueta interna de bancos, painel, volante, retrovisor e forro |
| `Trim_Tailgate_Details` | `TRIM` | `164 → 592` | `164 → 592` | **+428** | Emblemas 3D `VW`, `POLO`, `TSI` alinhado, limpador e *brake light* no spoiler |
| `Trim_Front_Emblem_Housing` | `TRIM` | `144 → 296` | `144 → 296` | **+152** | Logotipo VW 3D refinado integrado à grade superior |
| `Trim_Side_Mirrors` | `TRIM` | `40 → 60` | `320 → 480` | **+160** | Base recuada (`y=0,696 m`), seta lateral e capinha integrada |
| `Trim_Rear_Diffuser` | `TRIM` | `44 → 68` | `352 → 544` | **+192** | Acabamento inferior revisado com ponteiras inferiores sutis |
| `Trim_Fender_Badges` | `TRIM` | `12 → 24` | `24 → 48` | **+24** | Refinamento dos filetes/emblemas laterais |
| `Trim_Front_Intake_Lower` | `TRIM` | `274 → 248` | `548 → 496` | **-52** | Simplificação limpa mantendo frisos horizontais finos e *C-pods* |
| `Wheel_FL_Rim` / `FR_Rim` *(cad.)* | `WHEELS` | `796 → 1.948` | `796 → 1.948` | **+1.152 × 2** | Aro Highline 16" diamantado 5 raios duplos aberto + disco ventilado/pinça |
| `Wheel_RL_Rim` / `RR_Rim` *(cad.)* | `WHEELS` | `796 → 1.824` | `796 → 1.824` | **+1.028 × 2** | Aro Highline 16" diamantado 5 raios duplos aberto + tambor de freio traseiro |
| `Wheel_FL/FR/RL/RR_Tire` *(cad.)* | `WHEELS` | `1.664 → 3.584` | `1.664 → 3.584` | **+1.920 × 4** | Perfil `195/55 R16` com banda/ombro de maior resolução circular (`40` segs) |

*(As demais malhas primárias — `Panel_Hood`, `Panel_Fender_Front`, `Panel_Door_FL/FR`, `Panel_Bumper_Front`, `Panel_Tailgate`, `Trim_Door_Handle_*`, `Trim_Front_Grille_Upper`, `Trim_Plate_*`, `Panel_Fuel_Flap_Right` — preservaram inalterados seus orçamentos de triângulos em relação ao R1.)*

---

## 5. Resultados das validações automatizadas (`V01`–`V07` e contrato GLB legado)

Comando executado no Blender `5.3.0 --background`:
`& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background assets/vehicles/polo-highline-2025/vehicle.blend --python assets/vehicles/polo-highline-2025/scripts/validate_polo_blockout.py -- --checkpoint ve04b-r2`

### 5.1 Matriz dimensional (`V01` — `21/21 PASS`)

| ID | Métrica | Alvo (m) | Medido R2 (m) | Desvio abs. (m) | Tolerância (m) | Resultado |
|---|---|---:|---:|---:|---:|---|
| `D01` | Comprimento total (`no_mirrors`) | 4,074 | **4,075400** | 0,001400 | 0,010 | **PASS** |
| `D02` | Largura sem retrovisores | 1,751 | **1,750922** | 0,000078 | 0,010 | **PASS** |
| `D03` | Largura com retrovisores | 1,964 | **1,964000** | 0,000000 | 0,010 | **PASS** |
| `D04` | Altura até o teto | 1,471 | **1,471000** | 0,000000 | 0,010 | **PASS** |
| `D05` | Entre-eixos esquerdo (`FL-RL`) | 2,566 | **2,566000** | 0,000000 | 0,002 | **PASS** |
| `D06` | Entre-eixos direito (`FR-RR`) | 2,566 | **2,566000** | 0,000000 | 0,002 | **PASS** |
| `D07` | Bitola dianteira | 1,524 | **1,524000** | 0,000000 | 0,002 | **PASS** |
| `D08` | Bitola traseira | 1,506 | **1,506000** | 0,000000 | 0,002 | **PASS** |
| `D09` | Vão livre representativo (`Vehicle_Body Z_min`) | 0,153 | **0,153000** | 0,000000 | 0,010 | **PASS** |
| `D10_Wheel_FL/FR/RL/RR` | Raio dos 4 pneus (`*_Tire`) | 0,31045 | **0,310450** | 0,000000 | 0,001 | **PASS (4/4)** |
| `D11_Wheel_FL/FR/RL/RR` | Largura dos 4 pneus (`*_Tire`) | 0,195 | **0,195000** | 0,000000 | 0,003 | **PASS (4/4)** |
| `D12_Wheel_FL/FR/RL/RR` | Contato com solo (`Z_min`) | 0,000 | **0,000000** | 0,000000 | 0,001 | **PASS (4/4)** |

Medidas de caixa da carroceria (`body_xyz`): `[3,82138; 1,73773; 1,318] m` (`X = [-1,83474; +1,98664]`), balanços aproximados `0,8184 m` (dianteiro) / `0,6910 m` (traseiro) e diâmetro externo do flange dos aros `0,431 m` (largura `0,156 m`).

### 5.2 Auditoria de folgas entre painéis (`V02` — `15/17 PASS`, `2/17 CHECK`)

| Junção avaliada | Amostras | Mín (mm) | Mediana (mm) | Máx (mm) | Fora da faixa | Faixa alvo (mm) | Resultado |
|---|---:|---:|---:|---:|---:|---:|---|
| `fender_to_door_FL` / `FR` | 12 / 12 | 4,92 | 5,33 | 5,98 | 2 | 2,5–5,5 | **PASS** |
| `door_FL_to_door_RL_body` / `FR_to_RR` | 12 / 12 | 4,49 | 4,54 | 4,57 | 0 | 2,5–5,5 | **PASS** |
| `door_FL_to_door_RL_frame` / `FR_to_RR` | 8 / 8 | 5,13 | 5,17 | 5,57 | 1 | 2,5–5,5 | **PASS** |
| `door_RL_to_quarter_L` / `RR_to_quarter_R` | 9 / 9 | 0,02 | 4,40 | 9,02 | 2 | 2,5–16,0 | **PASS** |
| `hood_to_fender_L` / `R` | 12 / 12 | 3,34 | 4,46 | 9,55 | 1 | 2,5–6,8 | **PASS** |
| `fender_to_bumper_front_L` / `R` | 8 / 8 | 2,61 | 5,87 | 10,80 | 2 | 2,0–8,5 | **PASS** |
| `tailgate_to_quarter_L` / `R` | 8 / 8 | 11,59 | 13,11 | 21,44 | 1 | 2,5–16,0 | **PASS** |
| `tailgate_to_bumper_rear` | 11 | 11,66 | 13,86 | 16,82 | 0 | 3,0–22,0 | **PASS** |
| **`bumper_rear_to_quarter_L` / `R`** | **5 / 5** | **1,23** | **4,79** | **12,44** | **3** | **2,5–8,0** | **CHECK** |

Métrica legada `panel_audit`: `gap_fender_to_front_door_mm = 2,23`, `gap_front_to_rear_door_mm = 3,60`, simetria esquerda/direita `0,0 m`, status **`PASS`**. A evolução `CHECK → PASS` nas junções `door_RL/RR_to_quarter` (`mediana 20,35 → 4,40 mm`) e `tailgate_to_quarter` (`mediana 18,35 → 13,11 mm`) reflete diretamente o ajuste geométrico de encaixe da R2, restando apenas o encontro curvo superior `bumper_rear_to_quarter_L/R` em **`CHECK`** (mediana externa `4,79 mm` dentro da faixa, porém com extrema próxima a `1,23 mm` e afastamento na transição lateral de `12,44 mm`).

### 5.3 Interseções ópticas (`V03`), vidros (`V04`), rodas (`V05`) e saúde da malha (`V06`)

- **`V03` (`PASS` — `0` riscos expostos em `11` pares):**
  - `CLEAR` (`0` pares): `Lights_Headlights × Vehicle_Body`, `Lights_Headlights × Panel_Hood`, `Lights_Taillights × Vehicle_Body`, `Trim_Front_Grille_Upper × Panel_Bumper_Front`, `Trim_Front_Grille_Upper × Panel_Hood`, `Trim_Front_Intake_Lower × Panel_Bumper_Front`, `Trim_Rear_Diffuser × Panel_Bumper_Rear`.
  - `RECESSED_HOUSING_FLANGE` (`0` pares ópticos/lente expostos): `Lights_Headlights × Panel_Bumper_Front` (`32` pares em `MAT_Trim_Gloss_Black`), `Lights_Headlights × Panel_Fender_Front` (`22` em `MAT_Trim_Gloss_Black`), `Lights_Taillights × Panel_Tailgate` (`162` em `MAT_Trim_Gloss_Black`), `Lights_Rear_Reflectors × Panel_Bumper_Rear` (`74` em `MAT_Reflector_Red`, assento no fundo do nicho traseiro).
- **`V04` (`PASS` — `5/5` painéis de vidro, `0` colisões com `Vehicle_Body`, `0` normais inválidas):**
  - `Glass_Windshield`: `body=0`, `seal=42`, `dup=0`, `zfight=0`, `outward=1,0` (**PASS**)
  - `Glass_Rear_Window`: `body=0`, `seal=132`, `dup=0`, `zfight=0`, `outward=1,0` (**PASS**)
  - `Glass_Side_Front`: `body=0`, `seal=6`, `dup=0`, `zfight=0`, `outward=1,0` (**PASS**)
  - `Glass_Side_Rear`: `body=0`, `seal=0`, `dup=0`, `zfight=0`, `outward=1,0` (**PASS**)
  - `Glass_Side_Quarter`: `body=0`, `seal=90`, `dup=0`, `zfight=2` *(borda da guarnição fixa)*, `outward=1,0` (**PASS**)
  - `window_frames_duplicate_verts = 0`.
- **`V05` (`PASS / PASS / PASS`):**
  - Pivôs sob `Vehicle_Root` com erro posicional `0,0 m`: `Wheel_FL (1,283; 0,762; 0,31045)`, `Wheel_FR (1,283; -0,762; 0,31045)`, `Wheel_RL (-1,283; 0,753; 0,31045)`, `Wheel_RR (-1,283; -0,753; 0,31045)`.
  - Rotação independente `90° +Y`: **`4/4 PASS`** (`others_unchanged = true`, `pivot_drift_m = 0,0`).
  - Folgas `BVHTree`: **`0` colisões** nas 4 rodas; folga mínima de **`41,68 mm`** na dianteira (`Wheel_FL/FR`) e **`44,87 mm`** na traseira (`Wheel_RL/RR`).
- **`V06` (`PASS`):**
  - `unexpected_open_boundaries = []`, `flipped_normal_objects = []`, `non_text_defects = []`, `zero_major_body_collisions = true`.
  - Auto-interseções primárias: **`0`** em `Vehicle_Body`, `Panel_Hood`, `Panel_Fender_Front`, `Panel_Door_*`, `Panel_Tailgate` e `Panel_Bumper_Rear`; apenas `Panel_Bumper_Front` mantém **`68`** dobras ocultas de flange agudo nos cantos internos. Subpeças multiparte (`Lights_*`, `Trim_*`) concentram sobreposições internas construtivas documentadas.
- **`V07` (Luz rasante `13`, `14`, `15` e inspeção visual final):**
  - [13-raking-light-hood.png](evidence/polo-highline-2025/ve04b-r2/13-raking-light-hood.png): reflexos contínuos sobre os vincos do capô e transição para para-lamas e base dos limpadores.
  - [14-raking-light-side.png](evidence/polo-highline-2025/ve04b-r2/14-raking-light-side.png): fluxo limpo da linha de cintura e ombro lateral do para-lama à coluna C sem degrau na coluna A nem na caixa de roda dianteira; evidenciando, contudo, uma pequena cunha de sombra atrás da borda posterior da porta traseira (detalhada na Seção 6).
  - [15-raking-light-rear.png](evidence/polo-highline-2025/ve04b-r2/15-raking-light-rear.png): reflexão homogênea na tampa traseira e transição para as laterais, com destaque claro dos emblemas e sem ondulação central.
- **Reprodutibilidade e contrato GLB legado:**
  - Re-execução standalone validada tanto partindo do arquivo base `ve04b-r1` (`RC=0`, `305.428` bytes) quanto de forma idempotente diretamente sobre o `vehicle.blend` salvo (`RC=0`).
  - `node scripts/validate-glb.mjs`: **8/8 PASS** preservando intocado o ativo experimental legado (`sha256: F24EA6D2B51564D45F9B52B2D3D42BB90DB80CD8FD06861F6F5FEE356332D2C1`, `515.484` bytes).

---

## 6. Limitações remanescentes, achados visuais honestos e pendências para o VE-04C

Em estrita observância à regra de não considerar validação automatizada como garantia de perfeição estética, a inspeção visual das `31` pranchas de `ve04b-r2/` identificou limitações objetivas que ficam formalmente registradas para homologação e tratamento no próximo ciclo:

| Categoria | Descrição observada e localização nas evidências | Classificação |
|---|---|---|
| **Sombra na fenda traseira da porta traseira** | Pequeno vinco triangular escuro atrás da maçaneta / borda posterior da porta traseira logo abaixo da linha de cintura (`10-close-doors-handles.png`, `14-raking-light-side.png`, `25-final-close-frames-pillars.png`) devido ao degrau de recesso em `door_RL/RR_to_quarter` | **CHECK / Limitação visual menor** |
| **Degrau pontual no canto superior da porta dianteira × coluna A** | Em close extremo (`11b-close-windshield-apillar.png`, `24-final-close-windshield-apillar.png`), o canto superior externo da moldura metálica de `Panel_Door_FL` mostra discreto escalonamento em relação à borda superior do para-brisa | **CHECK / Limitação visual menor** |
| **Borda superior lateral da lanterna externa & aletas do difusor** | Triângulo escuro muito pequeno no canto superior externo do nicho da lanterna e pontas verticais salientes abaixo do difusor inferior (`02-rear-ortho.png`, `07-rear-three-quarter.png`, `12-close-taillights-tailgate.png`) | **CHECK / Refino fino recomendado** |
| **Reflexo interno em ângulo rasante pela vidraçaria traseira** | Sob certos ângulos rasantes (`29`, `18`), nota-se discreta franja avermelhada das faces internas estruturais da coluna C atrás do vidro vigia; atenuada pelos revestimentos escuros, porém ainda perceptível de perto | **CHECK / Endereçar com forração completa no VE-04C** |
| **Encontro `bumper_rear_to_quarter_L/R` (`V02`)** | Permanece em **`CHECK`** (`mín = 1,23 mm`, `mediana = 4,79 mm`, `máx = 12,44 mm` vs alvo `2,5–8,0 mm`), correspondendo ao degrau horizontal acentuado da aba superior do para-choque na lateral (`12-close-taillights-tailgate.png`) | **CHECK (V02)** |
| **Dobras ocultas em `Panel_Bumper_Front`** | `68` pares de auto-interseção permanecem restritos ao retorno interno oculto nos cantos do para-choque dianteiro (`zero_major_body_collisions = true`, `Vehicle_Body = 0`) | **CHECK / Oculto** |
| **Margem estreita de orçamento poligonal** | `99.968` triângulos avaliados face ao teto de `100.000` (`32` triângulos de folga), exigindo rebalanceamento localizado de subdivisão antes de ampliar o detalhamento no VE-04C | **Risco técnico VE-04C** |
| **FAIL / Bloqueadores críticos** | Nenhuma violação dimensional, pivô incorreto, falha de rotação ou defeito não-manifold detectado pós-edição final | **0 FAIL / 0 BLOCKED** |

### Pendências programadas para o ciclo VE-04C (mediante homologação do VE-04B-R2)

1. Detalhamento completo de cabine (`dashboard`, painel de instrumentos, volante, console central, bancos com apoios de cabeça e forros de porta/colunas eliminando qualquer visualização interna de chapa pintada).
2. Texturas PBR seletivas (`1024–2048 px`: banda de rodagem/flanco de pneu `195/55 R16`, lentes ópticas e grafismo fino de emblemas), suavização dos micro-pontos na porta traseira e topo da porta dianteira e redução pontual de triângulos em pneus/subcomponentes para criar margem confortável dentro do limite de `100.000` triângulos.
3. Exportação GLB 2.0 em *staging*, auditoria via Khronos glTF Validator, calibração de transmissão/vidro em Three.js e teste interativo em navegador.

---

## 7. Inventário completo de evidências (`docs/vehicle-engineering/evidence/polo-highline-2025/ve04b-r2/`)

1. [01-front-ortho.png](evidence/polo-highline-2025/ve04b-r2/01-front-ortho.png) — Vista frontal ortográfica (Clay)
2. [02-rear-ortho.png](evidence/polo-highline-2025/ve04b-r2/02-rear-ortho.png) — Vista traseira ortográfica (Clay)
3. [03-side-left-ortho.png](evidence/polo-highline-2025/ve04b-r2/03-side-left-ortho.png) — Vista lateral esquerda (Clay)
4. [04-side-right-ortho.png](evidence/polo-highline-2025/ve04b-r2/04-side-right-ortho.png) — Vista lateral direita (Clay)
5. [05-top-ortho.png](evidence/polo-highline-2025/ve04b-r2/05-top-ortho.png) — Vista superior ortográfica (Clay)
6. [06-front-three-quarter.png](evidence/polo-highline-2025/ve04b-r2/06-front-three-quarter.png) — Perspectiva 3/4 dianteira neutra (Clay)
7. [07-rear-three-quarter.png](evidence/polo-highline-2025/ve04b-r2/07-rear-three-quarter.png) — Perspectiva 3/4 traseira neutra (Clay)
8. [08-close-headlights.png](evidence/polo-highline-2025/ve04b-r2/08-close-headlights.png) — Close dos faróis Full-LED e alojamentos (Clay)
9. [09-close-front-grille-bumper.png](evidence/polo-highline-2025/ve04b-r2/09-close-front-grille-bumper.png) — Close de grades, emblema VW 3D, *C-pods* e `STP 0001` (Clay)
10. [10-close-doors-handles.png](evidence/polo-highline-2025/ve04b-r2/10-close-doors-handles.png) — Close das portas e maçanetas (Clay)
11. [11-close-frames-pillars.png](evidence/polo-highline-2025/ve04b-r2/11-close-frames-pillars.png) — Close de molduras, colunas B/C e vidro vigia (Clay)
12. [11b-close-windshield-apillar.png](evidence/polo-highline-2025/ve04b-r2/11b-close-windshield-apillar.png) — Close de para-brisa, coluna A e teto (Clay)
13. [11c-close-wheel-fl.png](evidence/polo-highline-2025/ve04b-r2/11c-close-wheel-fl.png) — Close da roda dianteira esquerda Highline 16" diamantada + disco/pinça (Clay)
14. [12-close-taillights-tailgate.png](evidence/polo-highline-2025/ve04b-r2/12-close-taillights-tailgate.png) — Close de lanternas bipartidas, emblemas `VW`/`POLO`/`TSI` e para-choque (Clay)
15. [13-raking-light-hood.png](evidence/polo-highline-2025/ve04b-r2/13-raking-light-hood.png) — Luz rasante no capô
16. [14-raking-light-side.png](evidence/polo-highline-2025/ve04b-r2/14-raking-light-side.png) — Luz rasante lateral
17. [15-raking-light-rear.png](evidence/polo-highline-2025/ve04b-r2/15-raking-light-rear.png) — Luz rasante traseira
18. [16-wireframe-control-mesh.png](evidence/polo-highline-2025/ve04b-r2/16-wireframe-control-mesh.png) — Wireframe da malha de controle editável
19. [17-red-metallic-front-3q.png](evidence/polo-highline-2025/ve04b-r2/17-red-metallic-front-3q.png) — Perspectiva 3/4 dianteira final (Vermelho Sunset `#B01F2B`)
20. [18-red-metallic-rear-3q.png](evidence/polo-highline-2025/ve04b-r2/18-red-metallic-rear-3q.png) — Perspectiva 3/4 traseira final (Vermelho Sunset `#B01F2B`)
21. [19-final-front-ortho.png](evidence/polo-highline-2025/ve04b-r2/19-final-front-ortho.png) — Vista frontal ortográfica final (materiais finais)
22. [20-final-rear-ortho.png](evidence/polo-highline-2025/ve04b-r2/20-final-rear-ortho.png) — Vista traseira ortográfica final (materiais finais)
23. [21-final-side-left-ortho.png](evidence/polo-highline-2025/ve04b-r2/21-final-side-left-ortho.png) — Vista lateral esquerda final (materiais finais)
24. [22-final-side-right-ortho.png](evidence/polo-highline-2025/ve04b-r2/22-final-side-right-ortho.png) — Vista lateral direita final (materiais finais)
25. [23-final-top-ortho.png](evidence/polo-highline-2025/ve04b-r2/23-final-top-ortho.png) — Vista superior final (materiais finais)
26. [24-final-close-windshield-apillar.png](evidence/polo-highline-2025/ve04b-r2/24-final-close-windshield-apillar.png) — Close final de vidro, coluna A e teto (materiais finais)
27. [25-final-close-frames-pillars.png](evidence/polo-highline-2025/ve04b-r2/25-final-close-frames-pillars.png) — Close final de molduras, colunas B/C e vidro vigia (materiais finais)
28. [26-final-close-headlights.png](evidence/polo-highline-2025/ve04b-r2/26-final-close-headlights.png) — Close final dos faróis Full-LED (materiais finais)
29. [27-final-close-wheel-fl.png](evidence/polo-highline-2025/ve04b-r2/27-final-close-wheel-fl.png) — Close final da roda dianteira esquerda diamantada (materiais finais)
30. [28-comparison-ve04b-r1-vs-ve04b-r2.png](evidence/polo-highline-2025/ve04b-r2/28-comparison-ve04b-r1-vs-ve04b-r2.png) — Comparativo antes/depois VE-04B-R1 × VE-04B-R2 (geral, dianteira, vidros/coluna A e roda)
31. [29-comparison-ve04b-r1-vs-ve04b-r2-cab-rear.png](evidence/polo-highline-2025/ve04b-r2/29-comparison-ve04b-r1-vs-ve04b-r2-cab-rear.png) — Comparativo antes/depois VE-04B-R1 × VE-04B-R2 (lateral, colunas B/C e traseira)
32. [validation-results.json](evidence/polo-highline-2025/ve04b-r2/validation-results.json) — Métricas completas `V01`–`V06` e inventário das 49 malhas

---

## 8. Situação do repositório e preservação de escopo

- A aplicação web e os módulos científicos em `D:\smartrip` (`app/`, `components/`, `lib/`, `public/smarttrip-vehicle.glb`, `assets/asset-contract.json`, commit `a5b7c95`, `status` limpo) permaneceram estritamente inalterados, assim como todas as evidências e scripts históricos de `ve04a/`, `ve04b/` e `ve04b-r1/`.
- Em `D:\smartrip-vehicle`, o ponteiro `.git` referencia `D:/smartip/.git/worktrees/smartip-vehicle` (enquanto o repositório principal local reside em `D:\smartrip`, retornando `fatal: not a git repository: D:/smartip/.git/worktrees/smartip-vehicle` via `git -C`); nenhuma alteração de histórico Git (`git commit` / `git push`) ou alteração administrativa de `.git` foi realizada, mantendo os arquivos de entrega prontos para revisão independente.
