# SmartTrip — VE-04A | Relatório de Reference Board & Blockout (`polo-highline-2025`)

- **Data:** 2026-12-05
- **Checkpoint:** VE-04A — Reference Board & Blockout
- **Veículo de referência:** Volkswagen Polo Highline 170 TSI Flex, ano-modelo 2025 (mercado brasileiro)
- **Identificador:** `polo-highline-2025`
- **Padrão de referência:** [Vehicle Modeling Standard v1.0](vehicle-modeling-standard-v1.md) (Aprovado)
- **Status do Gate VE-04A:** **CONCLUÍDO PARA REVISÃO** (aguardando homologação antes do VE-04B)

---

## 1. Resumo do trabalho realizado

Foi estruturada a base documental e geométrica do primeiro veículo definitivo do catálogo SmartTrip (`polo-highline-2025`) em worktree e branch isoladas da frente Vehicle Engineering (`D:\smartip-vehicle`, branch `vehicle/polo-highline-2025`), mantendo intactos o repositório principal (`D:\smartip`), a aplicação web e todos os artefatos do hatchback experimental (`smarttrip-spk02.blend`, `smarttrip-spk03.blend`, `asset-contract.json` e `public/smarttrip-vehicle.glb`).

O trabalho contemplou:
1. Incorporação do documento aprovado [vehicle-modeling-standard-v1.md](vehicle-modeling-standard-v1.md) à documentação oficial da frente Vehicle Engineering.
2. Levantamento, inspeção visual e rastreamento completo das referências oficiais e fotográficas do Polo Highline 170 TSI MY2025 brasileiro em [reference-manifest.md](../../assets/vehicles/polo-highline-2025/reference-manifest.md).
3. Configuração de cena métrica no Blender (`Unit Scale = 1.0`, `+X` frente, `+Z` vertical, `+Y` esquerda, solo `Z = 0`, origem no ponto médio entre os eixos) com separação estrita de coleções e guias dimensionais.
4. Modelagem procedural independente da carroceria (`Vehicle_Body`) com malha de controle editável em quads, caixas de roda integradas, envidraçamento (`GLASS`), volumes ópticos indicativos (`LIGHTS`), retrovisores e acabamentos primários (`TRIM`), além dos quatro pivôs independentes de rodas (`WHEELS`) com pneus `195/55 R16` e aros de 16" simplificados.
5. Auditoria dimensional e geométrica programática sobre a geometria avaliada pelo `depsgraph` (`21/21` metas dimensionais aprovadas, `4/4` pivôs aprovados, `4/4` testes de rotação independente aprovados e `4/4` folgas `BVHTree` sem interseções) e geração das 11 evidências visuais obrigatórias.

---

## 2. Versão do Blender e condição da integração

| Item | Valor observado |
|---|---|
| Blender instalado | `Blender 5.2.1 LTS` (build `2026-08-25 02:38:20`, hash `9e2066aef7ef`, Windows 64-bit) |
| Executável | `C:\Program Files\Blender Foundation\Blender 5.2\blender.exe` |
| Integração MCP | Nativa (`source: "native"`), `get_addon_status`, `get_scene_info`, `execute_blender_code`, `look` ativos |
| Estado do add-on MCP | `addon_version: [1, 6]`, `protocol_version: 5` (esperado: `18`, `up_to_date: false`) |
| Política aplicada | Conforme restrição do projeto, o add-on e o Blender **não foram atualizados**; todas as operações e capturas funcionaram normalmente |
| Verificação complementar | Reabertura isolada de `vehicle.blend` via `blender.exe --background --factory-startup` executada com sucesso (`21/21` checks PASS, `4/4` BVH PASS, `4/4` pivôs PASS) |

---

## 3. Referências utilizadas

Todas as referências estão registradas com URL, autoria, data de consulta, finalidade, condições de uso e limitações em [reference-manifest.md](../../assets/vehicles/polo-highline-2025/reference-manifest.md). Síntese das fontes:

- **Manual oficial Volkswagen Polo MY2025 (`25C.5B1.POL.66`):** Fig. 211 (dimensões oficiais e projeções frontal/lateral esquerda, p. 296/297), Fig. 2 (vista frontal, p. 8/9), Fig. 3 (vista lateral direita fechada, p. 9/10) e Fig. 4 (vista traseira, p. 10/11).
- **Portal Vrum (`2025-03-12`, fotos Luiz Forelli / Vrum):** perspectiva dianteira 3/4, traseira 3/4, frontal, detalhe de farol/grade e close da roda/pneu `195/55 R16` (`GitiComfort 228`) e caixa de roda dianteira esquerda do Polo Highline 170 TSI 2025.
- **Autos Segredos (`2024-04-28`, Marlos Ney Vidal):** foto oficial de estúdio VW 3/4 dianteira esquerda do Polo Highline AT 2025 e corroboração de pneus `195/55 R16` e motorização `170 TSI`.
- **Lacuna documentada:** não existe blueprint ortográfico superior completo publicado nas fontes consultadas; não foram utilizadas imagens de Polo Track, Polo Robust, Polo GTS, modelos europeus ou imagens geradas por IA, nem foram redistribuídos bitmaps de terceiros no repositório.

---

## 4. Arquivos criados

| Caminho | Finalidade |
|---|---|
| `docs/vehicle-engineering/vehicle-modeling-standard-v1.md` | Padrão oficial VE-03 incorporado com estado atualizado para `Aprovado` |
| `assets/vehicles/polo-highline-2025/reference-manifest.md` | Manifesto rastreável do Reference Board e alvos dimensionais |
| `assets/vehicles/polo-highline-2025/vehicle.blend` | Arquivo fonte Blender editável com coleções, modificadores não aplicados e cena de estúdio |
| `assets/vehicles/polo-highline-2025/scripts/build_polo_blockout.py` | Script Python (`bpy`/`bmesh`) determinístico de construção e calibração do blockout |
| `assets/vehicles/polo-highline-2025/scripts/validate_polo_blockout.py` | Script de auditoria dimensional, teste de pivôs, checagem `BVHTree` e render das evidências |
| `docs/vehicle-engineering/evidence/polo-highline-2025/ve04a/validation-results.json` | Registro JSON completo das medições e inventário geométrico |
| `docs/vehicle-engineering/evidence/polo-highline-2025/ve04a/01..11-*.png` | Conjunto das 11 evidências visuais obrigatórias do VE-04A |
| `docs/vehicle-engineering/ve04a-polo-blockout-report.md` | Este relatório técnico de entrega do checkpoint VE-04A |

---

## 5. Estratégia de modelagem

A carroceria (`Vehicle_Body`) foi construída de forma independente em `bmesh`, sem deformação do hatchback experimental:

1. **Casca automotiva contínua em meia-seção (`Y ≥ 0`):** grade longitudinal parametrizada em `26` estações (`c00..c25`) da extremidade frontal (`+2,100 m`) à traseira (`−1,974 m`) com `9` linhas de perfil fechadas (`r0..r8`), gerando casca fechada e estanque (`0` arestas de borda, `0` non-manifold).
2. **Caixas de roda integradas em quads:** aberturas circulares radiais de `8` estações (`R_arch = 0,370 m`) centradas nos eixos dianteiro (`X = +1,283 m`) e traseiro (`X = −1,283 m`), com retorno interno e fechamento completo das caixas de roda (`Y_well = 0,530–0,540 m`, `R_well = 0,402 m`) sem triângulos.
3. **Proporções características do Polo Highline 2025:** balanço dianteiro curto (`~0,817 m`), linha de capô inclinada com dois vincos suaves, para-brisa inclinado e *tumblehome* de cabine até o teto em `1,471 m`, spoiler traseiro integrado, coluna C larga com recorte ascendente da janela traseira, vinco lateral contínuo na linha dos ombros, degrau da tampa traseira e para-choque posterior saliente (`~0,691 m` de balanço traseiro).
4. **Vão livre representativo (`0,153 m`) e soleira:** soleira lateral visível em `Z ≈ 0,195 m` coerente com as vistas laterais do manual VW, combinada com bandeja/assoalho inferior central em `Z = 0,153 m` (`Z_min(Vehicle_Body) = 0,1530 m`).
5. **Subconjuntos separados em blocos indicativos:** envidraçamentos (`GLASS`) conformados à superfície avaliada via `BVHTree` + `Shrinkwrap` para eliminar qualquer penetração; faróis e lanternas bipartidas indicativas (`LIGHTS`); retrovisores, grade frontal, entrada inferior, coluna B e difusor traseiro (`TRIM`).
6. **Conjunto roda/pneu (`195/55 R16`):** pneu revolucionado em `64` segmentos com raio externo exato `0,31045 m` e largura `0,195 m` tangente a `Z = 0`; aro de 16" simplificado com assento do talão em `Ø 0,4064 m` (`R = 0,2032 m`) e flange externo visível em `Ø 0,4310 m` (`R = 0,2155 m`), `5` raios, cubo central e tambor/disco interno escuro.
7. **Calibração local pós-Subsurf:** deslocamento controlado apenas dos vértices extremos da gaiola base (`Vehicle_Body` e `Blockout_Side_Mirrors`) para compensar a retração do `Subsurf`, preservando `scale = (1,0, 1,0, 1,0)` em todos os objetos.

---

## 6. Organização das coleções

Cena única `Polo_Highline_2025` com separação completa entre veículo, referências e estúdio:

- **`BODY`:** `Vehicle_Root` (EMPTY), `Vehicle_Body` (MESH).
- **`GLASS`:** `Blockout_Windshield`, `Blockout_Rear_Window`, `Blockout_Side_Windows`.
- **`LIGHTS`:** `Blockout_Headlights`, `Blockout_Taillights`.
- **`TRIM`:** `Blockout_Side_Mirrors`, `Blockout_Front_Grille`, `Blockout_Rear_Diffuser`, `Blockout_B_Pillar_Trim`.
- **`WHEELS`:** `Wheel_FL` (`Wheel_FL_Tire`, `Wheel_FL_Rim`), `Wheel_FR` (`Wheel_FR_Tire`, `Wheel_FR_Rim`), `Wheel_RL` (`Wheel_RL_Tire`, `Wheel_RL_Rim`), `Wheel_RR` (`Wheel_RR_Tire`, `Wheel_RR_Rim`).
- **`REFERENCES`:** `Ref_Envelope_Body`, `Ref_Envelope_Mirrors`, `Ref_Clearance_Z0153`, `Ref_Axles_And_Tracks`, `Ref_Target_Wheel_FL/FR/RL/RR`, `Ref_Silhouette_Side_Calibrated` (`hide_render = True` por padrão).
- **`STUDIO`:** `Ground_Platform` (`80×80×0,10 m`, topo em `Z = 0,0`), `Studio_Key_Area`, `Studio_Fill_Area`, `Studio_Overhead_Soft`, `Studio_Rim_Area` e `8` câmeras técnicas/3/4.
- *(Nota: a coleção `INTERIOR` não foi criada neste checkpoint por não haver geometria interna no escopo VE-04A, conforme instrução de utilizar somente as coleções necessárias.)*

---

## 7. Modificadores utilizados (preservados editáveis)

| Objeto(s) | Modificadores ativos | Observações |
|---|---|---|
| `Vehicle_Body` | `Mirror_Y` (`MIRROR`, eixo Y, `use_clip = True`), `Subsurf` (`SUBSURF`, níveis `2/2`, `PRESERVE_CORNERS`) | Vincos controlados via `crease_edge` na linha de cintura, ombro, soleira, arcos e caixas de roda |
| `Blockout_Windshield`, `Blockout_Rear_Window`, `Blockout_Side_Windows` | `Mirror_Y`, `Subsurf` (`2/2`), `Shrinkwrap_Body` (`NEAREST_SURFACEPOINT`, `ABOVE_SURFACE`, `offset = 0,004 m`) | Garante `0` pares de interseção com `Vehicle_Body` |
| `Blockout_Side_Mirrors` | `Mirror_Y`, `Subsurf` (`2/2`) | Calibrado para `1,964 m` de largura total |
| `Blockout_Headlights`, `Blockout_Taillights`, `Blockout_Front_Grille`, `Blockout_Rear_Diffuser` | `Mirror_Y`, `Subsurf` (`1/1`) | Tampas simétricas em `Y = 0` abertas em grade/difusor para evitar pinçamento |
| `Blockout_B_Pillar_Trim` | `Mirror_Y`, `Subsurf` (`0/0`) | Conformado `8 mm` acima da casca em superfície normal |
| `Wheel_*_Tire`, `Wheel_*_Rim` | Nenhum | Geometria direta de revolução/extrusão limpa sem escala negativa |

---

## 8. Inventário geométrico preliminar

Medições extraídas de [validation-results.json](evidence/polo-highline-2025/ve04a/validation-results.json) (excluindo `REFERENCES` e `STUDIO`):

| Objeto | Coleção | Vértices (Base / Aval.) | Polígonos (Base / Aval.) | Triângulos (Aval.) | N-gons / Non-manifold / Deg. (Aval.) |
|---|---|---:|---:|---:|---|
| `Vehicle_Body` | `BODY` | 222 / 6.210 | 194 / 6.208 | 12.416 | `0 / 0 / 0` (0 borda) |
| `Blockout_Windshield` | `GLASS` | 16 / 325 | 9 / 288 | 576 | `0 / 0 / 0` (72 borda — folha aberta) |
| `Blockout_Rear_Window` | `GLASS` | 16 / 325 | 9 / 288 | 576 | `0 / 0 / 0` (72 borda — folha aberta) |
| `Blockout_Side_Windows` | `GLASS` | 36 / 858 | 24 / 768 | 1.536 | `0 / 0 / 0` (176 borda — folha aberta) |
| `Blockout_Headlights` | `LIGHTS` | 16 / 116 | 14 / 112 | 224 | `0 / 0 / 0` |
| `Blockout_Taillights` | `LIGHTS` | 16 / 116 | 14 / 112 | 224 | `0 / 0 / 0` |
| `Blockout_Side_Mirrors` | `TRIM` | 16 / 452 | 14 / 448 | 896 | `0 / 0 / 0` |
| `Blockout_Front_Grille` | `TRIM` | 24 / 148 | 18 / 144 | 288 | `0 / 0 / 0` |
| `Blockout_Rear_Diffuser` | `TRIM` | 12 / 74 | 9 / 72 | 144 | `0 / 0 / 0` |
| `Blockout_B_Pillar_Trim` | `TRIM` | 16 / 32 | 14 / 28 | 56 | `0 / 0 / 0` |
| `Wheel_FL_Tire`..`RR_Tire` (×4) | `WHEELS` | 832 / 832 cad. | 832 / 832 cad. | 1.664 cad. | `0 / 0 / 0` |
| `Wheel_FL_Rim`..`RR_Rim` (×4) | `WHEELS` | 412 / 412 cad. | 442 / 442 cad. | 796 cad. | `0 / 0 / 0` |
| **Total do veículo (18 malhas)** | — | **5.366 / 13.632** | **5.415 / 13.564** | **26.776** | **`0` n-gons / `0` non-manifold / `0` deg. / `0` vértices soltos** |

---

## 9. Matriz dimensional

Todas as medidas foram obtidas via Python/Blender (`depsgraph.evaluated_get`) em coordenadas de mundo, excluindo `REFERENCES` e `STUDIO`:

| ID | Grandeza | Alvo (m) | Obtido (m) | Desvio abs. (m) | Tolerância (m) | Resultado |
|---|---|---:|---:|---:|---:|---|
| `D01` | Comprimento total (carroceria `X ∈ [−1,974; +2,100]`) | `4,07400` | `4,074000` | `0,000000` | `±0,01000` | **PASS** |
| `D02` | Largura sem retrovisores (carroceria `Y ∈ [−0,8755; +0,8755]`) | `1,75100` | `1,751000` | `0,000000` | `±0,01000` | **PASS** |
| `D03` | Largura com retrovisores (`Blockout_Side_Mirrors`) | `1,96400` | `1,964000` | `0,000000` | `±0,01000` | **PASS** |
| `D04` | Altura até o teto (`Vehicle_Body Z_max`) | `1,47100` | `1,470868` | `0,000132` | `±0,01000` | **PASS** |
| `D05` | Entre-eixos esquerdo (`Wheel_FL − Wheel_RL`) | `2,56600` | `2,566000` | `0,000000` | `±0,00200` | **PASS** |
| `D06` | Entre-eixos direito (`Wheel_FR − Wheel_RR`) | `2,56600` | `2,566000` | `0,000000` | `±0,00200` | **PASS** |
| `D07` | Bitola dianteira (`Wheel_FL − Wheel_FR`) | `1,52400` | `1,524000` | `0,000000` | `±0,00200` | **PASS** |
| `D08` | Bitola traseira (`Wheel_RL − Wheel_RR`) | `1,50600` | `1,506000` | `0,000000` | `±0,00200` | **PASS** |
| `D09` | Vão livre representativo (`Vehicle_Body Z_min`) | `0,15300` | `0,153000` | `0,000000` | `±0,01000` | **PASS** |
| `D10` | Raio das 4 rodas (`FL, FR, RL, RR`) | `0,31045` | `0,310450` | `0,000000` | `±0,00100` | **PASS** |
| `D11` | Largura dos 4 pneus (`FL, FR, RL, RR`) | `0,19500` | `0,195000` | `0,000000` | `±0,00300` | **PASS** |
| `D12` | Contato dos 4 pneus com o solo (`Z_min`) | `0,00000` | `0,000000` | `0,000000` | `±0,00100` | **PASS** |

### Medidas discriminadas e checagens complementares

- **Diâmetro do aro 16":** assento nominal do talão `0,40640 m` (`16 × 25,4 mm`); diâmetro exterior do flange visível `0,43100 m` (largura do aro `0,15600 m`).
- **Balanços aproximados:** dianteiro `~0,817 m` (`X_max − X_diant`), traseiro `~0,691 m` (`X_tras − X_min`), centro geométrico da carroceria em `X = +0,063 m`.
- **Folgas `BVHTree` pneu ↔ carroceria:** `0` sobreposições nas 4 rodas; folga mínima de `44,94 mm` nas dianteiras (`FL/FR`) e `45,19 mm` nas traseiras (`RL/RR`) — **PASS**.
- **Antena de teto:** omitida no VE-04A (diferida para VE-04C) para preservar a medição direta da cota de altura até o teto (`1,471 m`).

---

## 10. Coordenadas dos pivôs

| Pivô | Alvo (X, Y, Z) m | Obtido (X, Y, Z) m | Escala | Rotação repouso | Pai | Filhos | Independência (+90° Y) |
|---|---|---|---|---|---|---|---|
| `Vehicle_Root` | `(0,000; 0,000; 0,000)` | `(0,000; 0,000; 0,000)` | `(1, 1, 1)` | `(0, 0, 0)` | `—` | 14 filhos diretos | — |
| `Wheel_FL` | `(1,283; 0,762; 0,31045)` | `(1,283; 0,762; 0,31045)` | `(1, 1, 1)` | `(0, 0, 0)` | `Vehicle_Root` | `Wheel_FL_Rim`, `Wheel_FL_Tire` | **PASS** (`drift = 0,0`) |
| `Wheel_FR` | `(1,283; −0,762; 0,31045)` | `(1,283; −0,762; 0,31045)` | `(1, 1, 1)` | `(0, 0, 0)` | `Vehicle_Root` | `Wheel_FR_Rim`, `Wheel_FR_Tire` | **PASS** (`drift = 0,0`) |
| `Wheel_RL` | `(−1,283; 0,753; 0,31045)` | `(−1,283; 0,753; 0,31045)` | `(1, 1, 1)` | `(0, 0, 0)` | `Vehicle_Root` | `Wheel_RL_Rim`, `Wheel_RL_Tire` | **PASS** (`drift = 0,0`) |
| `Wheel_RR` | `(−1,283; −0,753; 0,31045)` | `(−1,283; −0,753; 0,31045)` | `(1, 1, 1)` | `(0, 0, 0)` | `Vehicle_Root` | `Wheel_RR_Rim`, `Wheel_RR_Tire` | **PASS** (`drift = 0,0`) |

---

## 11. Evidências visuais

Todas as 11 evidências obrigatórias foram geradas no Blender `5.2.1 LTS` (`1600×900` nos renders EEVEE/OpenGL e `1920×1057` na captura do Outliner), inspecionadas visualmente e salvas em `docs/vehicle-engineering/evidence/polo-highline-2025/ve04a/`:

- **Condições de iluminação e câmera:** mundo neutro cinza `(0,24; 0,25; 0,27)` força `0,85`, quatro luzes `AREA` neutras (`Studio_Key_Area` `650 W`, `Studio_Fill_Area` `420 W`, `Studio_Overhead_Soft` `500 W`, `Studio_Rim_Area` `360 W`), material de inspeção fosco neutro `MAT_Blockout_Body`, render `BLENDER_EEVEE` (`64` amostras) para vistas ortográficas e perspectivas 3/4, `render.opengl` para wireframe de controle e pivôs, e `screen.screenshot_area` para o Outliner.

| # | Evidência obrigatória | Arquivo | Método / Câmera |
|---:|---|---|---|
| 1 | Vista frontal ortográfica | [01-front-ortho.png](evidence/polo-highline-2025/ve04a/01-front-ortho.png) | `Camera_Front_Ortho` (`ortho_scale = 2,55`), EEVEE 64 |
| 2 | Vista traseira ortográfica | [02-rear-ortho.png](evidence/polo-highline-2025/ve04a/02-rear-ortho.png) | `Camera_Rear_Ortho` (`ortho_scale = 2,55`), EEVEE 64 |
| 3 | Vista lateral esquerda ortográfica | [03-side-left-ortho.png](evidence/polo-highline-2025/ve04a/03-side-left-ortho.png) | `Camera_Side_Left_Ortho` (`ortho_scale = 4,65`), EEVEE 64 |
| 4 | Vista lateral direita ortográfica | [04-side-right-ortho.png](evidence/polo-highline-2025/ve04a/04-side-right-ortho.png) | `Camera_Side_Right_Ortho` (`ortho_scale = 4,65`), EEVEE 64 |
| 5 | Vista superior ortográfica | [05-top-ortho.png](evidence/polo-highline-2025/ve04a/05-top-ortho.png) | `Camera_Top_Ortho` (`ortho_scale = 4,65`), EEVEE 64 |
| 6 | Perspectiva dianteira 3/4 | [06-front-three-quarter.png](evidence/polo-highline-2025/ve04a/06-front-three-quarter.png) | `Camera_Front_3Q` (`lens = 50 mm`), EEVEE 64 |
| 7 | Perspectiva traseira 3/4 | [07-rear-three-quarter.png](evidence/polo-highline-2025/ve04a/07-rear-three-quarter.png) | `Camera_Rear_3Q` (`lens = 50 mm`), EEVEE 64 |
| 8 | Wireframe da malha de controle | [08-wireframe-control-mesh.png](evidence/polo-highline-2025/ve04a/08-wireframe-control-mesh.png) | `Camera_Front_3Q`, OpenGL Solid + Wireframe (Subsurf viewport desligado para exibir gaiola base) |
| 9 | Outliner com organização da cena | [09-outliner-hierarchy.png](evidence/polo-highline-2025/ve04a/09-outliner-hierarchy.png) | `screen.screenshot_area` na área `OUTLINER` expandida (`1920×1057`) |
| 10 | Vista dos 4 pivôs e guias dimensionais | [10-pivots-and-guides.png](evidence/polo-highline-2025/ve04a/10-pivots-and-guides.png) | `Camera_Pivots_Guides` (`lens = 45 mm`), OpenGL X-Ray + eixos + guias `REFERENCES` |
| 11 | Comparação lateral com a referência calibrada | [11-side-reference-comparison.png](evidence/polo-highline-2025/ve04a/11-side-reference-comparison.png) | `Camera_Side_Left_Ortho` com sobreposição das guias calibradas da Fig. 211 / Fig. 3 (bitmaps proprietários da VW não redistribuídos no Git) |

---

## 12. Aproximações geométricas

- **Balanços individuais:** aproximados proporcionalmente pelas linhas de projeção da Fig. 211 do manual VW (`~0,817 m` dianteiro e `~0,691 m` traseiro, soma exata `1,508 m`); não devem ser apresentados como especificações oficiais publicadas pelo fabricante.
- **Planta superior (`top`):** por ausência de blueprint ortográfico superior oficial, o afunilamento do capô, para-lamas, teto e para-choques foi inferido das cotas ortográficas frontais/traseiras e das perspectivas 3/4.
- **Subconjuntos indicativos:** faróis, lanternas, grades, difusor e retrovisores são blocos volumétricos primários para validação proporcional, sem recortes de painéis, refletores internos ou detalhamento definitivo.

---

## 13. Problemas identificados e resolvidos durante a construção

1. **Vértices soltos (`12`) e tampas simétricas:** corrigida a criação de vértices intermediários na linha `r0` dentro dos vãos de roda e removidas tampas iniciais em `Y = 0` da grade frontal e difusor traseiro, eliminando pinçamentos centrais (`0` vértices soltos).
2. **N-gons (`4`) nos aros:** substituídas tampas poligonais dos cilindros internos do aro/freio por leques triangulares limpos (`0` n-gons).
3. **Recorte de vidros na coluna C e coluna B:** aplicado `Shrinkwrap_Body` (`ABOVE_SURFACE`, `0,004 m`) após `Subsurf` nas três folhas de `GLASS` e ajustada a projeção da coluna B, reduzindo as interseções `BVHTree` entre vidros e carroceria de `140+` pares para **`0`**.
4. **Folga interna das caixas de roda traseiras (`BVHTree`):** ampliado `ARCH_RADIUS` de `0,362 m` para `0,370 m`, expandido o poço interno (`R_well = 0,402 m`, `Y_well = 0,530–0,540 m`), removido cruzamento de vértices nas bordas inferior/dianteira dos arcos e reforçado `crease_edge = 0,90` no poço interno, eliminando todas as `46` colisões traseiras e elevando as folgas para `44,94 mm` (dianteira) e `45,19 mm` (traseira).

---

## 14. Pendências e limitações

- **Pendente para VE-04B (Body & Surface Modeling):** refinamento da curvatura de superfície da carroceria, recortes de portas/capô/tampa, vincos definidos da grade e entrada inferior frontal (atualmente com leve ondulação na borda superior da abertura inferior na vista frontal), transição inferior das colunas A/C e modelagem definitiva dos retrovisores.
- **Pendente para VE-04C/D:** conjuntos ópticos com refletores internos, interior simplificado, desenho específico das rodas diamantadas 16" de 5 raios duplos, antena de teto, freios a tambor traseiros / disco dianteiro, materiais PBR finais e exportação GLB em staging.
- **Validação de integridade do experimental preservada:** `node scripts/validate-glb.mjs` executado na worktree confirmou `8/8 PASS` e SHA-256 idêntico (`F24EA6D2B51564D45F9B52B2D3D42BB90DB80CD8FD06861F6F5FEE356332D2C1`) para `public/smarttrip-vehicle.glb`.

---

## 15. Situação final do Git

- **Repositório principal (`D:\smartip`):** preservado intacto sem alterações desta frente.
- **Worktree isolada:** `D:\smartip-vehicle`
- **Branch:** `vehicle/polo-highline-2025` (criada a partir do commit `76456df`)
- **Escopo de commit:** restrito exclusivamente aos arquivos do VE-04A em `assets/vehicles/polo-highline-2025/` e `docs/vehicle-engineering/`, sem push nem integração unilateral com `main`.
