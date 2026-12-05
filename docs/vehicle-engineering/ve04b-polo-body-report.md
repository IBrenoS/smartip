# SmartTrip — VE-04B | Relatório de Body & Surface Modeling (`polo-highline-2025`)

- **Data:** 2026-12-05
- **Checkpoint:** VE-04B — Body & Surface Modeling
- **Veículo de referência:** Volkswagen Polo Highline 170 TSI Flex, ano-modelo 2025 (mercado brasileiro)
- **Identificador:** `polo-highline-2025`
- **Padrão de referência:** [Vehicle Modeling Standard v1.0](vehicle-modeling-standard-v1.md) (Aprovado)
- **Checkpoint anterior:** [ve04a-polo-blockout-report.md](ve04a-polo-blockout-report.md) (preservado no histórico Git em `9d9a21d`)
- **Status do Gate VE-04B:** **CONCLUÍDO PARA REVISÃO** (aguardando homologação antes do VE-04C)

---

## 1. Resumo do trabalho realizado

Partindo da fundação dimensional, dos quatro pivôs independentes de rodas e da cena de estúdio aprovados no checkpoint VE-04A (`D:\smartip-vehicle`, branch `vehicle/polo-highline-2025`), o blockout anterior excessivamente arredondado foi transformado em uma carroceria em múltiplos painéis reconhecível como o **Volkswagen Polo Highline 170 TSI Flex MY2025 brasileiro**.

Antes de qualquer alteração geométrica, confirmou-se ausência de edições manuais do usuário no arquivo salvo e na cena aberta, preservou-se integralmente o script original [build_polo_blockout.py](../../assets/vehicles/polo-highline-2025/scripts/build_polo_blockout.py) e manteve-se intacta a árvore principal (`D:\smartip`), a aplicação web e o asset experimental (`public/smarttrip-vehicle.glb` e `assets/asset-contract.json`).

As principais entregas do VE-04B foram:

1. **Arquitetura multipainel em malha quad-dominante com costuras compartilhadas (`HALF_GAP = 1,8 mm`, folgas nominais ~`3,3–3,6 mm`) e flanges rebatidos para dentro:** `Vehicle_Body` (monobloco estanque com berço estrutural frontal/traseiro e vão interno das caixas de roda), `Panel_Hood`, `Panel_Fender_Front`, `Panel_Door_FL`, `Panel_Door_FR`, `Panel_Door_RL`, `Panel_Door_RR`, `Panel_Fuel_Flap_R` (assimétrica no paralama traseiro direito), `Panel_Bumper_Front`, `Panel_Tailgate` e `Panel_Bumper_Rear`.
2. **Remodelagem dianteira característica do Polo Highline MY2025:** capô completo estendendo-se acima dos faróis com dois vincos longitudinais (*powerdomes*) e recorte semicircular para o emblema central; faróis angulosos estreitos com lente translúcida (`Alpha = 0,15`), projetor interno e assinatura diurna metálica horizontal em "L" contínuo pela barra cromada inferior da grade; entrada inferior trapezoidal ampla com três barras horizontais, filetes laterais e divisores pintados em formato de "C" (*C-pods*).
3. **Recortes laterais das 4 portas, linha de cintura e coluna C:** quatro portas independentes alinhadas sobre curvas contínuas compartilhadas (`eval_side_pt`), vinco principal superior da linha dos ombros (*tornado crease*) atravessando para-lama, portas e coluna C sem degraus sob iluminação rasante, vinco inferior positivo acima das soleiras, maçanetas embutidas nos quatro vãos, retrovisores facetados, colunas B e C em acabamento preto e envidraçamento de 5 folhas (`GLASS`) sem sangramento do monobloco.
4. **Refinamento traseiro característico:** tampa traseira delimitada com spoiler discreto superior e *third brake light*, limpador traseiro, medalhão central, lanternas angulosas **bipartidas** cruzando a fenda da tampa (`Lights_Taillights`), nicho trapezoidal recuado da placa no para-choque, refletores traseiros planos nas extremidades e difusor inferior em dois tons escuros.
5. **Dual finish preservado + placas demonstrativas:** acabamento metálico preliminar **Vermelho Sunset** (`#B01F2B` sRGB → linear `(0,434154; 0,013702; 0,024158)`) com verniz (*clearcoat*) alternável de forma não destrutiva para o material de inspeção **Neutral Clay** (`MAT_Inspection_Clay`), além de placas estáticas inspiradas no padrão Mercosul (`SMARTTRIP` / `STP 0001`).

---

## 2. Versão do Blender, preservação e integridade da cena

| Item | Valor observado |
|---|---|
| Blender instalado | `Blender 5.2.1 LTS` (build `2026-08-25 02:38:20`, hash `9e2066aef7ef`) |
| Executável | `C:\Program Files\Blender Foundation\Blender 5.2\blender.exe` |
| Integração MCP | Nativa (`source: "native"`), add-on versão `[1, 6]`, protocolo `5` (mantida sem atualizações automáticas) |
| Cena preservada | Cena única `Polo_Highline_2025` (`79` objetos totais; cena inicial `Scene` removida) |
| Script VE-04A original | `assets/vehicles/polo-highline-2025/scripts/build_polo_blockout.py` preservado **sem alterações** |
| Checagem isolada (`factory-startup`) | Reabertura de `vehicle.blend` via `blender.exe --background --factory-startup` executada com `21/21` cotas PASS, `panel_audit = PASS`, `0` bordas inesperadas, `0` normais invertidas e `0` defeitos em não-texto |
| Integridade do legado web | `node scripts/validate-glb.mjs` na worktree confirmou `8/8 PASS` (`SHA-256: F24EA6D2B51564D45F9B52B2D3D42BB90DB80CD8FD06861F6F5FEE356332D2C1`) |

---

## 3. Referências utilizadas no VE-04B

Todas as proporções e detalhes característicos seguiram estritamente referências do **Polo Highline 170 TSI MY2025 brasileiro** (sem mistura com Polo Track, Polo Robust, Polo GTS ou variantes europeias), registradas em [reference-manifest.md](../../assets/vehicles/polo-highline-2025/reference-manifest.md) e consultadas adicionalmente neste incremento:

- **Manual Oficial Volkswagen Polo MY2025 (`25C.5B1.POL.66`):** Fig. 2 (dianteira), Fig. 3 (lateral direita), Fig. 4 (traseira) e Fig. 211 (dimensões oficiais e vista lateral esquerda).
- **Portal Vrum (`2025-03-12`):** avaliação do Polo Highline 170 TSI 2025 (`img_6883`, `img_6889`, `img_6911`, `img_6912`, `img_6914`) utilizada para calibrar a assinatura dos faróis/grade, os *C-pods* da tomada de ar inferior, o vinco lateral, as maçanetas e o conjunto óptico traseiro bipartido.
- **Motor1 Brasil (`reviews/752842`) e Original VW (`novo-polo-2025/highline`):** inspeção complementar do para-choque dianteiro, transição capô-para-lama, coluna C, limpador/logo traseiro e nicho da placa posterior no para-choque.
- *(Nota de acesso: a URL `vwnews.com.br/news/1621` retornou apenas shell SPA sem conteúdo fotográfico estático acessível; nenhuma imagem gerada por IA ou bitmap de terceiros foi embutida no Git ou `.blend`.)*

---

## 4. Arquivos criados e atualizados

| Caminho | Tipo | Finalidade |
|---|---|---|
| [assets/vehicles/polo-highline-2025/vehicle.blend](../../assets/vehicles/polo-highline-2025/vehicle.blend) | Atualizado | Arquivo fonte Blender VE-04B (`79` objetos, `48` malhas, modificadores editáveis, acabamento padrão `Vermelho Sunset`) |
| [assets/vehicles/polo-highline-2025/scripts/build_polo_ve04b.py](../../assets/vehicles/polo-highline-2025/scripts/build_polo_ve04b.py) | Novo | Script procedural determinístico VE-04B com curvas Class-A compartilhadas, costuras, painéis, envidraçamento, luzes, acabamentos e placas |
| [assets/vehicles/polo-highline-2025/scripts/validate_polo_blockout.py](../../assets/vehicles/polo-highline-2025/scripts/validate_polo_blockout.py) | Atualizado | Validador adaptado à arquitetura multipainel: cotas, pivôs, `BVHTree`, fendas de portas/paralamas, classificação de bordas/normais e geração das 16 evidências |
| [docs/vehicle-engineering/evidence/polo-highline-2025/ve04b/validation-results.json](evidence/polo-highline-2025/ve04b/validation-results.json) | Novo | Registro completo das medições avaliadas e inventário das 48 malhas |
| [docs/vehicle-engineering/evidence/polo-highline-2025/ve04b/](evidence/polo-highline-2025/ve04b/) (`01..15-*.png`) | Novos | Conjunto completo das **16 evidências visuais** em Clay, Wireframe, Raking Light, Vermelho Sunset, Comparativo e Pivôs/Guias |
| [docs/vehicle-engineering/ve04b-polo-body-report.md](ve04b-polo-body-report.md) | Novo | Este relatório técnico do checkpoint VE-04B |

---

## 5. Estratégia de modelagem da carroceria e separação dos painéis

1. **Curvas Class-A e contratos de costura compartilhados (`eval_side_pt`):** todas as estações laterais (para-lama dianteiro, porta dianteira, porta traseira e coluna C do monobloco) derivam da mesma família de curvas PCHIP longitudinais (`PTS_Z/Y_SILL`, `PTS_Z/Y_DOOR_BOT`, `PTS_Z/Y_LOW_CREASE`, `PTS_Y_MID`, `PTS_Z/Y_UNDERCUT`, `PTS_Z/Y_TORNADO`, `PTS_Z/Y_BELT`). Os contornos limítrofes capô–para-lama (`HOOD_FENDER_SEAM_ANCHORS`), para-lama–para-choque (`FENDER_BUMPER_SEAM_ANCHORS`), para-lama–porta (`X_FENDER_DOOR_SEAM_*`) e coluna B/C são partilhados com deslocamento simétrico `±HALF_GAP` (`±1,8 mm`).
2. **Flanges rebatidos reais em vez de linhas pintadas:** os painéis exteriores estampados (`Panel_*`) recebem flange perimetral interno de `8,0–8,5 mm` via `_add_perimeter_hem_flange`, preservando bordas vivas controladas (`crease_edge`) sob `SUBSURF` e produzindo sombras físicas reais nas fendas.
3. **Empilhamento em camadas no DLO (*Daylight Opening*):** o monobloco estrutural (`Vehicle_Body`) recua na região das janelas (`jamb` escuro `-18..36 mm`), os vidros (`Glass_*`) possuem curvatura convexa (*tumblehome bow* de `16–24 mm`) sobre o vão recuado, e as molduras superiores das portas (`Panel_Door_FL/FR/RL/RR`) e guarnições (`Trim_Window_Frames`) assentam externamente sem interseção nem vazamentos.
4. **Materiais e acabamento dual:**
   - `MAT_Polo_Body_Paint`: gerenciado por `set_body_finish("vermelho" | "clay")`. Em modo `vermelho`, utiliza `MAT_Paint_Vermelho_Sunset` (`Base Color = #B01F2B` sRGB convertida para linear `(0,434154; 0,013702; 0,024158; 1,0)`, `Metallic = 0,65`, `Roughness = 0,25`, `Coat Weight = 0,80`, `Coat Roughness = 0,12`). Em modo `clay`, espelha `MAT_Inspection_Clay` (`Base Color = (0,24; 0,25; 0,27)`, `Metallic = 0,10`, `Roughness = 0,33`, `Coat Weight = 0,18`).
   - Materiais auxiliares dedicados para vidros, guarnições foscas e *black piano*, cromado, conjunto óptico frontal/traseiro e placa Mercosul (`MAT_Plate_Blue = #003399`, `MAT_Plate_White = #ECEEEF`, `MAT_Plate_Ink_Black`).

---

## 6. Organização das coleções e hierarquia (`79` objetos)

Todo o modelo editável permanece sob `Vehicle_Root` (`(0,000; 0,000; 0,000)`, escala `(1, 1, 1)`), dividido em `7` coleções na cena `Polo_Highline_2025`:

- **`BODY` (`12` objetos):** `Vehicle_Root`, `Vehicle_Body`, `Panel_Hood`, `Panel_Fender_Front`, `Panel_Door_FL`, `Panel_Door_FR`, `Panel_Door_RL`, `Panel_Door_RR`, `Panel_Fuel_Flap_R`, `Panel_Bumper_Front`, `Panel_Tailgate`, `Panel_Bumper_Rear`.
- **`GLASS` (`5` objetos):** `Glass_Windshield`, `Glass_Rear_Window`, `Glass_Side_Front`, `Glass_Side_Rear`, `Glass_Side_Quarter`.
- **`LIGHTS` (`4` objetos):** `Lights_Headlights`, `Lights_Taillights`, `Lights_Rear_Reflectors`, `Lights_High_Mount_Stop`.
- **`TRIM` (`20` objetos):** `Trim_Front_Grille_Upper`, `Trim_Front_Emblem_Housing`, `Trim_Front_Intake_Lower`, `Trim_Door_Handle_FL/FR/RL/RR`, `Trim_Side_Mirrors`, `Trim_Window_Frames`, `Trim_Fender_Badges`, `Trim_Rear_Diffuser`, `Trim_Tailgate_Details`, `Trim_Plate_Front` (`_Mount`, `_Header_Text`, `_Code_Text`) e `Trim_Plate_Rear` (`_Mount`, `_Header_Text`, `_Code_Text`).
- **`WHEELS` (`12` objetos — preservados do VE-04A):** `Wheel_FL/FR/RL/RR` + `_Tire` + `_Rim`.
- **`REFERENCES` (`9` objetos — preservados do VE-04A, `hide_render = True`):** envelopes dimensionais, linhas de entre-eixos/bitolas, vão livre `Z = 0,153 m`, círculos das rodas e silhueta calibrada.
- **`STUDIO` (`17` objetos):** plataforma `Ground_Platform`, 4 luzes `AREA` do VE-04A e `12` câmeras (`8` herdadas do VE-04A + `Camera_Close_Front`, `Camera_Close_Doors`, `Camera_Close_Rear`, `Camera_Raking_Side`).

---

## 7. Modificadores utilizados e inventário geométrico completo (`48` malhas)

Todos os modificadores estruturais permanecem **não aplicados e editáveis** no `vehicle.blend`. Os números abaixo foram extraídos diretamente de [validation-results.json](evidence/polo-highline-2025/ve04b/validation-results.json) (excluindo `REFERENCES` e `STUDIO`):

| Objeto | Coleção | Modificadores ativos | Classificação de borda | Vértices (Base / Aval.) | Polígonos (Base / Aval.) | Triângulos (Aval.) | N-gons / Non-Manifold / Flip |
|---|---|---|---|---:|---:|---:|---|
| `Vehicle_Body` | `BODY` | `MIRROR`, `SUBSURF(2)` | `closed_manifold` (`0` bordas) | 232 / 6.658 | 210 / 6.656 | 13.312 | `0 / 0 / 0` |
| `Panel_Hood` | `BODY` | `MIRROR`, `SUBSURF(2)` | `intentional_open_sheet` (`176`) | 95 / 2.585 | 78 / 2.496 | 4.992 | `0 / 0 / 0` |
| `Panel_Fender_Front` | `BODY` | `MIRROR`, `SUBSURF(2)` | `intentional_open_sheet` (`224`) | 88 / 2.450 | 73 / 2.336 | 4.672 | `0 / 0 / 0` |
| `Panel_Door_FL` | `BODY` | `SUBSURF(2)` | `intentional_open_sheet` (`176`) | 137 / 1.928 | 115 / 1.840 | 3.680 | `0 / 0 / 0` |
| `Panel_Door_FR` | `BODY` | `SUBSURF(2)` | `intentional_open_sheet` (`176`) | 137 / 1.928 | 115 / 1.840 | 3.680 | `0 / 0 / 0` |
| `Panel_Door_RL` | `BODY` | `SUBSURF(2)` | `intentional_open_sheet` (`184`) | 141 / 1.980 | 118 / 1.888 | 3.776 | `0 / 0 / 0` |
| `Panel_Door_RR` | `BODY` | `SUBSURF(2)` | `intentional_open_sheet` (`184`) | 141 / 1.980 | 118 / 1.888 | 3.776 | `0 / 0 / 0` |
| `Panel_Fuel_Flap_R` | `BODY` | `SUBSURF(1)` | `intentional_open_sheet` (`24`) | 28 / 97 | 21 / 84 | 168 | `0 / 0 / 0` |
| `Panel_Bumper_Front` | `BODY` | `MIRROR`, `SUBSURF(2)` | `intentional_open_sheet` (`208`) | 117 / 3.241 | 98 / 3.136 | 6.272 | `0 / 0 / 0` |
| `Panel_Tailgate` | `BODY` | `MIRROR`, `SUBSURF(2)` | `intentional_open_sheet` (`216`) | 85 / 2.158 | 64 / 2.048 | 4.096 | `0 / 0 / 0` |
| `Panel_Bumper_Rear` | `BODY` | `MIRROR`, `SUBSURF(2)` | `intentional_open_sheet` (`192`) | 106 / 2.913 | 88 / 2.816 | 5.632 | `0 / 0 / 0` |
| `Glass_Windshield` | `GLASS` | `MIRROR`, `SUBSURF(2)` | `intentional_open_sheet` (`72`) | 16 / 325 | 9 / 288 | 576 | `0 / 0 / 0` |
| `Glass_Rear_Window` | `GLASS` | `MIRROR`, `SUBSURF(2)` | `intentional_open_sheet` (`72`) | 16 / 325 | 9 / 288 | 576 | `0 / 0 / 0` |
| `Glass_Side_Front` | `GLASS` | `MIRROR`, `SUBSURF(1)` | `intentional_open_sheet` (`48`) | 16 / 98 | 9 / 72 | 144 | `0 / 0 / 0` |
| `Glass_Side_Rear` | `GLASS` | `MIRROR`, `SUBSURF(1)` | `intentional_open_sheet` (`48`) | 16 / 98 | 9 / 72 | 144 | `0 / 0 / 0` |
| `Glass_Side_Quarter` | `GLASS` | `MIRROR`, `SUBSURF(1)` | `intentional_open_sheet` (`32`) | 9 / 50 | 4 / 32 | 64 | `0 / 0 / 0` |
| `Lights_Headlights` | `LIGHTS` | `MIRROR`, `SUBSURF(1)` | `closed_manifold` (`0` bordas) | 142 / 1.168 | 154 / 1.152 | 2.304 | `0 / 0 / 0` |
| `Lights_Taillights` | `LIGHTS` | `MIRROR`, `SUBSURF(1)` | `closed_manifold` (`0` bordas) | 56 / 400 | 48 / 384 | 768 | `0 / 0 / 0` |
| `Lights_Rear_Reflectors` | `LIGHTS` | `MIRROR` | `closed_manifold` (`0` bordas) | 12 / 24 | 10 / 20 | 40 | `0 / 0 / 0` |
| `Lights_High_Mount_Stop` | `LIGHTS` | `MIRROR` | `closed_manifold` (`0` bordas) | 8 / 12 | 5 / 10 | 20 | `0 / 0 / 0` |
| `Trim_Front_Grille_Upper` | `TRIM` | `MIRROR` | `closed_manifold` (`0` bordas) | 24 / 40 | 18 / 36 | 72 | `0 / 0 / 0` |
| `Trim_Front_Emblem_Housing` | `TRIM` | — | `closed_manifold` (`0` bordas) | 130 / 130 | 160 / 160 | 256 | `0 / 0 / 0` |
| `Trim_Front_Intake_Lower` | `TRIM` | `MIRROR` | `closed_manifold` (`0` bordas) | 96 / 172 | 75 / 150 | 300 | `0 / 0 / 0` |
| `Trim_Door_Handle_FL/FR/RL/RR` (×4) | `TRIM` | `SUBSURF(1)` | `closed_manifold` (`0` bordas) | 24 / 84 cad. | 20 / 80 cad. | 160 cad. | `0 / 0 / 0` |
| `Trim_Side_Mirrors` | `TRIM` | `MIRROR`, `SUBSURF(1)` | `closed_manifold` (`0` bordas) | 24 / 168 | 20 / 160 | 320 | `0 / 0 / 0` |
| `Trim_Window_Frames` | `TRIM` | `MIRROR` | `closed_manifold` (`0` bordas) | 100 / 192 | 84 / 168 | 336 | `0 / 0 / 0` |
| `Trim_Fender_Badges` | `TRIM` | `MIRROR` | `closed_manifold` (`0` bordas) | 8 / 16 | 6 / 12 | 24 | `0 / 0 / 0` |
| `Trim_Rear_Diffuser` | `TRIM` | `MIRROR`, `SUBSURF(1)` | `closed_manifold` (`0` bordas) | 28 / 180 | 22 / 176 | 352 | `0 / 0 / 0` |
| `Trim_Tailgate_Details` | `TRIM` | — | `closed_manifold` (`0` bordas) | 142 / 142 | 170 / 170 | 276 | `0 / 0 / 0` |
| `Trim_Plate_Front` + `Mount` | `TRIM` | — | `closed_manifold` (`0` bordas) | 24 / 24 | 18 / 18 | 36 | `0 / 0 / 0` |
| `Trim_Plate_Front_Header_Text` + `_Code_Text` | `TRIM` | — | `closed_manifold` (`0` bordas) | 1.780 / 1.780 | 2.638 / 2.638 | 3.528 | `0 / 0 / 0` |
| `Trim_Plate_Rear` + `Mount` | `TRIM` | — | `closed_manifold` (`0` bordas) | 24 / 24 | 18 / 18 | 36 | `0 / 0 / 0` |
| `Trim_Plate_Rear_Header_Text` + `_Code_Text` | `TRIM` | — | `closed_manifold` (`0` bordas) | 1.780 / 1.780 | 2.638 / 2.638 | 3.528 | `0 / 0 / 0` |
| `Wheel_FL_Tire`..`RR_Tire` (×4) | `WHEELS` | — | `closed_manifold` (`0` bordas) | 832 / 832 cad. | 832 / 832 cad. | 1.664 cad. | `0 / 0 / 0` |
| `Wheel_FL_Rim`..`RR_Rim` (×4) | `WHEELS` | — | `closed_manifold` (`0` bordas) | 412 / 412 cad. | 442 / 442 cad. | 796 cad. | `0 / 0 / 0` |
| **Total do veículo (48 malhas)** | — | — | **`0` bordas inesperadas** | **10.830 / 40.378** | **12.398 / 41.106** | **78.236** | **`0` n-gons / `0` non-man. / `0` flip / `0` deg.** |

---

## 8. Matriz dimensional, pivôs e validação de painéis (`21/21 PASS`)

Todas as medições foram avaliadas via `depsgraph` em coordenadas de mundo pelo [validate_polo_blockout.py](../../assets/vehicles/polo-highline-2025/scripts/validate_polo_blockout.py):

| ID | Grandeza | Alvo (m) | Obtido (m) | Desvio abs. (m) | Tolerância (m) | Resultado |
|---|---|---:|---:|---:|---:|---|
| `D01` | Comprimento total (carroceria + placa dianteira) | `4,07400` | `4,076400` | `0,002400` | `±0,01000` | **PASS** |
| `D02` | Largura sem retrovisores | `1,75100` | `1,750920` | `0,000080` | `±0,01000` | **PASS** |
| `D03` | Largura com retrovisores (`Trim_Side_Mirrors`) | `1,96400` | `1,964000` | `0,000000` | `±0,01000` | **PASS** |
| `D04` | Altura até o teto (`Vehicle_Body Z_max`) | `1,47100` | `1,470850` | `0,000150` | `±0,01000` | **PASS** |
| `D05` | Entre-eixos esquerdo (`Wheel_FL − Wheel_RL`) | `2,56600` | `2,566000` | `0,000000` | `±0,00200` | **PASS** |
| `D06` | Entre-eixos direito (`Wheel_FR − Wheel_RR`) | `2,56600` | `2,566000` | `0,000000` | `±0,00200` | **PASS** |
| `D07` | Bitola dianteira (`Wheel_FL − Wheel_FR`) | `1,52400` | `1,524000` | `0,000000` | `±0,00200` | **PASS** |
| `D08` | Bitola traseira (`Wheel_RL − Wheel_RR`) | `1,50600` | `1,506000` | `0,000000` | `±0,00200` | **PASS** |
| `D09` | Vão livre representativo (`Vehicle_Body Z_min`) | `0,15300` | `0,153000` | `0,000000` | `±0,01000` | **PASS** |
| `D10` | Raio das 4 rodas (`FL, FR, RL, RR`) | `0,31045` | `0,310450` | `0,000000` | `±0,00100` | **PASS** |
| `D11` | Largura dos 4 pneus (`FL, FR, RL, RR`) | `0,19500` | `0,195000` | `0,000000` | `±0,00300` | **PASS** |
| `D12` | Contato dos 4 pneus com o solo (`Z_min`) | `0,00000` | `0,000000` | `0,000000` | `±0,00100` | **PASS** |

### Checagens complementares do VE-04B

- **Fendas e simetria dos painéis (`panel_audit`):**
  - Fenda `Panel_Fender_Front ↔ Panel_Door_FL` (`Z ∈ [0,54; 0,59] m`): **`3,31 mm`** (**PASS**, alvo `3–5 mm`).
  - Fenda `Panel_Door_FL ↔ Panel_Door_RL` (`Z ∈ [0,54; 0,59] m`): **`3,58 mm`** (**PASS**, alvo `3–5 mm`).
  - Erro de simetria L/R nas portas dianteiras (`symmetry_front_doors_m`) e traseiras (`symmetry_rear_doors_m`): **`0,0 m`** em ambos os pares (**PASS**).
- **Folgas `BVHTree` pneus ↔ painéis/monobloco:** `0` sobreposições nas `4` rodas contra todos os painéis adjacentes (`Vehicle_Body`, `Panel_Fender_Front`, `Panel_Bumper_Front`, `Panel_Door_FL/FR/RL/RR`, `Panel_Bumper_Rear`), com folga mínima de **`41,68 mm`** nas dianteiras (`FL/FR`) e **`44,82 mm`** nas traseiras (`RL/RR`) — **PASS**.
- **Pivôs e independência (`+90° Y`):** os `4` pivôs (`Wheel_FL/FR/RL/RR`) mantiveram exatamente as mesmas coordenadas do VE-04A (`pos_error_m = 0,0`, escala `(1, 1, 1)`, rotação repouso `(0, 0, 0)`, `drift = 0,0 m`, `others_unchanged = True`) — **PASS**.
- **Balanços aproximados medidos no exterior:** dianteiro `~0,8194 m` (com placa dianteira; para-choque em `+2,100 m` ≈ `0,817 m`), traseiro `~0,691 m`.

---

## 9. Evidências visuais (`16` capturas)

Todas as `16` evidências foram geradas pelo `validate_polo_blockout.py` no Blender `5.2.1 LTS` em `docs/vehicle-engineering/evidence/polo-highline-2025/ve04b/` (`1600×900` individuais e `1636×1860` no comparativo `4×2`), inspecionadas diretamente após o build final:

| # | Evidência | Arquivo | Modo / Câmera |
|---:|---|---|---|
| 1 | Vista frontal ortográfica | [01-front-ortho.png](evidence/polo-highline-2025/ve04b/01-front-ortho.png) | Neutral Clay (`MAT_Inspection_Clay`), `Camera_Front_Ortho`, EEVEE 48 |
| 2 | Vista traseira ortográfica | [02-rear-ortho.png](evidence/polo-highline-2025/ve04b/02-rear-ortho.png) | Neutral Clay, `Camera_Rear_Ortho`, EEVEE 48 |
| 3 | Vista lateral esquerda ortográfica | [03-side-left-ortho.png](evidence/polo-highline-2025/ve04b/03-side-left-ortho.png) | Neutral Clay, `Camera_Side_Left_Ortho`, EEVEE 48 |
| 4 | Vista lateral direita ortográfica (portinhola) | [04-side-right-ortho.png](evidence/polo-highline-2025/ve04b/04-side-right-ortho.png) | Neutral Clay, `Camera_Side_Right_Ortho`, EEVEE 48 |
| 5 | Vista superior ortográfica | [05-top-ortho.png](evidence/polo-highline-2025/ve04b/05-top-ortho.png) | Neutral Clay, `Camera_Top_Ortho`, EEVEE 48 |
| 6 | Perspectiva dianteira 3/4 | [06-front-three-quarter.png](evidence/polo-highline-2025/ve04b/06-front-three-quarter.png) | Neutral Clay, `Camera_Front_3Q`, EEVEE 48 |
| 7 | Perspectiva traseira 3/4 | [07-rear-three-quarter.png](evidence/polo-highline-2025/ve04b/07-rear-three-quarter.png) | Neutral Clay, `Camera_Rear_3Q`, EEVEE 48 |
| 8 | Wireframe da malha de controle | [08-wireframe-control-mesh.png](evidence/polo-highline-2025/ve04b/08-wireframe-control-mesh.png) | OpenGL Solid + Wireframe (Subsurf viewport desligado) |
| 9 | Detalhe aproximado da dianteira | [09-close-front-fascia.png](evidence/polo-highline-2025/ve04b/09-close-front-fascia.png) | Neutral Clay, `Camera_Close_Front`, EEVEE 48 |
| 10 | Detalhe aproximado das portas e maçanetas | [10-close-doors-handles.png](evidence/polo-highline-2025/ve04b/10-close-doors-handles.png) | Neutral Clay, `Camera_Close_Doors`, EEVEE 48 |
| 11 | Detalhe aproximado da traseira e lanternas | [11-close-rear-fascia.png](evidence/polo-highline-2025/ve04b/11-close-rear-fascia.png) | Neutral Clay, `Camera_Close_Rear`, EEVEE 48 |
| 12 | Reflexos com luz rasante (*Raking Light*) | [12-raking-light-reflections.png](evidence/polo-highline-2025/ve04b/12-raking-light-reflections.png) | Acabamento semibrilho + luz `AREA` alongada `1600 W`, `Camera_Raking_Side` |
| 13 | Acabamento Vermelho Sunset metálico (3/4 diant.) | [13-red-metallic-vermelho-sunset.png](evidence/polo-highline-2025/ve04b/13-red-metallic-vermelho-sunset.png) | `MAT_Paint_Vermelho_Sunset` (`#B01F2B`), `Camera_Front_3Q`, EEVEE 64 |
| 13b | Acabamento Vermelho Sunset metálico (3/4 tras.) | [13b-red-metallic-rear-3q.png](evidence/polo-highline-2025/ve04b/13b-red-metallic-rear-3q.png) | `MAT_Paint_Vermelho_Sunset` (`#B01F2B`), `Camera_Rear_3Q`, EEVEE 48 |
| 14 | Comparativo Antes × Depois (VE-04A × VE-04B) | [14-comparison-ve04a-vs-ve04b.png](evidence/polo-highline-2025/ve04b/14-comparison-ve04a-vs-ve04b.png) | Prancha `4×2` lado a lado (Frontal, 3/4 diant., Lateral esq., 3/4 tras.) |
| 15 | Pivôs e guias dimensionais preservados | [15-pivots-and-guides.png](evidence/polo-highline-2025/ve04b/15-pivots-and-guides.png) | OpenGL X-Ray com pivôs das 4 rodas e guias `REFERENCES` |

---

## 10. Comparação objetiva VE-04A × VE-04B

Os dados do VE-04A provêm de [ve04a-polo-blockout-report.md](ve04a-polo-blockout-report.md) (`9d9a21d`) e os do VE-04B de [validation-results.json](evidence/polo-highline-2025/ve04b/validation-results.json):

| Aspecto | VE-04A (Blockout) | VE-04B (Body & Surface Modeling) |
|---|---|---|
| Arquitetura da carroceria | Casca única `Vehicle_Body` (sem recortes móveis) | Monobloco `Vehicle_Body` + `10` painéis independentes (`Panel_Hood`, `Panel_Fender_Front`, `Panel_Door_FL/FR/RL/RR`, `Panel_Fuel_Flap_R`, `Panel_Bumper_Front`, `Panel_Tailgate`, `Panel_Bumper_Rear`) |
| Contagem de malhas (`BODY..WHEELS`) | `18` malhas | `48` malhas (`79` objetos totais com câmeras/luzes/guias) |
| Polígonos / Triângulos (Base → Avaliado) | `5.415` → `13.564` políg. (`26.776` tris) | `12.398` → `41.106` políg. (`78.236` tris) |
| Dianteira | Volumes primários arredondados e grade oval simples | Capô com *powerdomes* e entalhe de emblema, faróis angulosos com projetor/DRL, grade horizontal + alojamento central e entrada trapezoidal com *C-pods* |
| Laterais, portas e DLO | Contorno contínuo único sem divisões de portas | 4 portas divididas (`3,31 mm` para-lama–porta / `3,58 mm` coluna B), flanges rebatidos, maçanetas embutidas, `Panel_Fuel_Flap_R`, retrovisores em quads e 5 vidros sem vazamento |
| Traseira | Traseira lisa com blocos indicativos simples | Tampa delimitada com spoiler superior, *third brake light*, limpador, emblema, lanternas bipartidas, nicho de placa e difusor esculturado |
| Acabamentos e placas | Material único fosco neutro `MAT_Blockout_Body` | Acabamento dual `MAT_Paint_Vermelho_Sunset` (`#B01F2B`) + `MAT_Inspection_Clay` + placas `SMARTTRIP / STP 0001` |
| Cotas dimensionais / Pivôs / `BVHTree` | `21/21` PASS / `4/4` PASS / `0` colisões (`44,94` e `45,19 mm`) | `21/21` PASS / `4/4` PASS / `0` colisões (`41,68` e `44,82 mm`) |

Comparativo visual lado a lado disponível em [14-comparison-ve04a-vs-ve04b.png](evidence/polo-highline-2025/ve04b/14-comparison-ve04a-vs-ve04b.png).

---

## 11. Problemas resolvidos, limitações e pendências

### Problemas resolvidos antes da entrega VE-04B

1. **Alinhamento milimétrico de costuras (`Panel_Hood` ↔ `Panel_Fender_Front` ↔ `Panel_Door_FL`):** unificação das arestas limítrofes por curvas PCHIP compartilhadas e passo longitudinal exato `sx_vals`, elevando a fenda paralama–porta de `0,87 mm` para **`3,31 mm`** (além de `3,58 mm` na coluna B).
2. **Eliminação de sangramento no DLO e na janela espia traseira (`Glass_Side_Quarter`):** adição de arqueamento convexo (*tumblehome bow*) nos vidros laterais e recuo de `-18..36 mm` no *jamb* interno de `Vehicle_Body`, removendo toda interseção com o monobloco e o salto escuro acima do teto.
3. **Fechamento de bordas abertas inesperadas (`8 → 0`):** tampado o anteparo frontal `c=0` de `Vehicle_Body`, tampadas as faces traseiras dos medalhões em `_add_cylinder_medallion` (`Lights_Headlights`, `Trim_Front_Emblem_Housing`, `Trim_Tailgate_Details`) e fundidos os vértices dos textos extrudados das placas (`remove_doubles(1e-5)`), resultando em **`0` bordas inesperadas em todas as 48 malhas**.
4. **Topologia pura em quads nos retrovisores:** remoção de faces pentagonais em `Trim_Side_Mirrors` (`0` n-gons em todas as malhas de não-texto e texto).

### Limitações e itens deliberadamente adiados para VE-04C / VE-04D

- **Rodas de 5 raios simples mantidas:** conforme escopo VE-04B, as rodas de 5 raios simples do VE-04A foram mantidas intactas; o desenho diamantado direcional de 5 raios duplos do Highline 2025, pinças/discos e tambores ficam para **VE-04C**.
- **Conjuntos ópticos internos avançados, emblema VW em relevo e antena *shark/haste*:** faróis e lanternas já estão bem delineados exteriormente (incluindo projetor e barra DRL), enquanto refletores multicâmara completos, desenho interno detalhado do logotipo, escapamento, palhetas dianteiras e antena ficam para **VE-04C**.
- **Exportação `.glb` e integração com a aplicação web:** nenhuma modificação foi feita em `public/` ou no contrato `asset-contract.json` nesta etapa (`VE-04D`).

---

## 12. Situação final do Git

- **Repositório principal (`D:\smartip`):** intacto, sem arquivos alterados por esta frente.
- **Worktree isolada:** `D:\smartip-vehicle`
- **Branch:** `vehicle/polo-highline-2025`
- **Commit autorizado do checkpoint VE-04B:** restrito aos artefatos de `assets/vehicles/polo-highline-2025/` e `docs/vehicle-engineering/`, sem `push`, `merge`, `rebase` ou alterações em `VE-04C`.
