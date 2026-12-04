# SmartTrip — SPK-02: Relatório Técnico do Protótipo Veicular 3D

**Data:** 2026-12-04  
**Escopo:** Technical Spike SPK-02 — Protótipo 3D de automóvel hatchback compacto com modelagem procedural nativa, pivôs independentes de rodas, materiais compatíveis com glTF/GLB e validação técnica/visual completa.  
**Referência preservada:** `spikes/01-blender-integration/` (todos os 8 artefatos do SPK-01 verificados por SHA-256 antes e depois da execução, sem alterações).

---

## 1. Diagnóstico Inicial e Ambiente

| Item | Valor Observado |
| :--- | :--- |
| Aplicação | Blender `5.2.1 LTS` (`2026-08-25`, hash `9e2066aef7ef`, Python `3.13.13`) |
| Mecanismo de Integração | MCP nativo (`source: "native"`), `get_addon_status`, `get_scene_info`, `execute_blender_code`, `look` |
| Estado do Add-on MCP | `addon_version: [1, 6]`, `protocol_version: 5` (esperado: `18`, `up_to_date: false`) |
| Cena Isolada | `SmartTrip_SPK02` (sistema `METRIC`, `scale_length = 1.0`, `length_unit = 'METERS'`, Z vertical, +X frente, +Y esquerda) |
| Coleções | `ST_SPK02_VEHICLE`, `ST_SPK02_ENVIRONMENT`, `ST_SPK02_LIGHTING` |
| Preservação | Add-on não atualizado; nenhuma dependência externa instalada; arquivos do SPK-01 integralmente preservados |

---

## 2. Estratégia de Modelagem Utilizada

Em evolução direta ao blockout de primitivas do SPK-01, o protótipo foi construído integralmente com recursos nativos do Blender (`bmesh` procedural + modificadores `Mirror_Y` e `Subsurf`) sem uso de assets externos nem booleanos destrutivos:

1. **Carroceria Esculpida (`Vehicle_Body`) com Topologia Quad Limpa e Caixas de Roda Integradas:**
   - Construção em meia-casca simétrica (`Y >= 0`) espelhada no eixo `Y` (`Mirror_Y`, `use_clip=True`) com suavização por `Subsurf` (nível 2) e vincos controlados (`crease_edge`) nos lábios dos para-lamas, linha de cintura, capô e trilho de teto.
   - **Caixas de roda dedicadas:** Cada baia de roda utiliza anéis radiais de 10 segmentos (`R_arch = 0,395 m`, centrado em `(1,25, 0,32)` na dianteira e `(-1,35, 0,32)` na traseira) conectados em 100% quads aos painéis laterais e fechados internamente com caixas de roda em plástico escuro (`Y_well = 0,56 m`).
   - **Casca fechada e estanque:** As aberturas de para-brisa, vidros laterais e vidro traseiro são fechadas internamente por painéis escuros recuados (`MAT_Plastic_Trim`), eliminando frestas e resultando em malha fechada (`boundary_edges = 0`, `non_manifold_edges = 0`, volume positivo `5,833 m³`).
2. **Vidros (`Windshield`, `Rear_Window`, `Side_Windows`):**
   - Superfícies curvas independentes moldadas sobre a curvatura da cabine (para-brisa inclinado, vidro traseiro hatchback e janelas laterais embutidas sob o trilho de teto e coluna C).
3. **Acabamentos e Retrovisores (`Vehicle_Trim_Exterior`, `Side_Mirrors`):**
   - Grade superior frontal, tomada de ar inferior e splitter acompanhando a curvatura elíptica do para-choque, saias laterais, difusor traseiro, colunas B em preto fosco alinhadas ao *tumblehome* da cabine e retrovisores externos montados na base da coluna A.
4. **Iluminação Automotiva (`Headlights`, `Taillights`):**
   - Conjuntos dianteiros e traseiros em malha 3D contornada com moldura escura (`MAT_Plastic_Trim`) e lentes emissivas independentes (`MAT_Headlight` e `MAT_Taillight`).
5. **Rodas com Pivôs Independentes (`Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`):**
   - Quatro objetos `EMPTY` independentes posicionados nos eixos exatos, mantendo orientação `(0, 0, 0)` para rotação em torno do eixo `Y` local.
   - Cada pivô agrupa duas malhas filhas centradas localmente:
     - `Wheel_*_Tire`: seção radial revolucionada em 64 segmentos (banda de rodagem abaulada, flancos curvos, `0,640 m` de diâmetro e `0,220 m` de largura).
     - `Wheel_*_Rim`: aro de liga metálica com 5 raios inclinados, cubo central, 5 parafusos de roda, disco de freio interno escuro e válvula de ar em `0° (+X)` para evidenciar claramente a rotação angular, com simetria direcional ajustada (`+Y` à esquerda, `-Y` à direita).

---

## 3. Dimensões Efetivas Verificadas

Todas as medições abaixo foram obtidas diretamente da malha avaliada pelo *dependency graph* (`evaluated_depsgraph_get()`) no Blender `5.2.1 LTS`:

| Métrica | Valor Medido | Referência de Projeto |
| :--- | :--- | :--- |
| Comprimento da carroceria (`Vehicle_Body`) | `4,2028 m` | `~4,20 m` |
| Comprimento total do veículo (com acabamentos) | `4,2097 m` | `~4,20 m` |
| Largura da carroceria (`Vehicle_Body`) | `1,7991 m` | `~1,80 m` |
| **Largura externa pneu a pneu (`Wheel_*_Tire`)** | **`1,7800 m`** (`Y ∈ [-0,89, +0,89] m`) | Pneus abrigados sob os para-lamas |
| Largura do conjunto sem retrovisores | `1,7991 m` | `~1,80 m` |
| **Largura máxima total (incluindo `Side_Mirrors`)** | **`2,0045 m`** | Retrovisores externos |
| Altura total do conjunto | `1,3837 m` (carroceria `1,2237 m`, vão livre `0,160 m`) | `~1,35 m` (ajuste proporcional justificado) |
| Distância entre eixos (esquerda e direita) | `2,6000 m` (`X_diant = +1,25 m`, `X_tras = -1,35 m`) | `2,60 m` (preservada) |
| Diâmetro / raio externo das quatro rodas | `0,6400 m` / `0,3200 m` | `0,64 m` / `0,32 m` (preservado) |
| Largura dos pneus | `0,2200 m` | `0,22 m` (preservada) |
| Folga mínima pneu → carroceria (`BVHTree`) | `0,05528 m` (`55,3 mm`, 0 sobreposições) | Livre de interseções |
| Folga mínima pneu → acabamentos (`BVHTree`) | `0,32964 m` (diant.) / `0,32276 m` (tras.) | Livre de interseções |

*Nota sobre a altura:* A altura total de `1,3837 m` (+`3,37 cm` sobre a referência de `1,35 m`) garante vão livre de `0,160 m`, arco de roda concêntrico com `~55–75 mm` de folga e altura útil de cabine coerente com hatchbacks compactos modernos.  
*Nota sobre a gaiola de controle:* Antes da aplicação dos modificadores `Subsurf`, a gaiola base de `Vehicle_Body` mede `4,26 × 1,81 × 1,23 m`.

---

## 4. Hierarquia dos Objetos

Auditada programaticamente via `bpy` (`T03`) e `get_scene_info(root="Vehicle_Root")`:

```text
SmartTrip_SPK02 (Scene Collection)
├── ST_SPK02_VEHICLE
│   └── Vehicle_Root (EMPTY — origem (0.0, 0.0, 0.0))
│       ├── Vehicle_Body (MESH)
│       ├── Windshield (MESH)
│       ├── Rear_Window (MESH)
│       ├── Side_Windows (MESH)
│       ├── Vehicle_Trim_Exterior (MESH)
│       ├── Side_Mirrors (MESH)
│       ├── Headlights (MESH)
│       ├── Taillights (MESH)
│       ├── Wheel_FL (EMPTY — (1.25, 0.78, 0.32))
│       │   ├── Wheel_FL_Tire (MESH)
│       │   └── Wheel_FL_Rim (MESH)
│       ├── Wheel_FR (EMPTY — (1.25, -0.78, 0.32))
│       │   ├── Wheel_FR_Tire (MESH)
│       │   └── Wheel_FR_Rim (MESH)
│       ├── Wheel_RL (EMPTY — (-1.35, 0.78, 0.32))
│       │   ├── Wheel_RL_Tire (MESH)
│       │   └── Wheel_RL_Rim (MESH)
│       └── Wheel_RR (EMPTY — (-1.35, -0.78, 0.32))
│           ├── Wheel_RR_Tire (MESH)
│           └── Wheel_RR_Rim (MESH)
├── ST_SPK02_ENVIRONMENT
│   ├── Camera_Inspection (CAMERA)
│   └── Ground_Platform (MESH)
└── ST_SPK02_LIGHTING
    ├── Studio_Key_Area (LIGHT)
    ├── Studio_Fill_Area (LIGHT)
    ├── Studio_Rim_Area (LIGHT)
    └── Studio_Overhead_Soft (LIGHT)
```

---

## 5. Inventário Geométrico

Medições extraídas de `T13` no estado base (`obj.data`) e avaliado (`evaluated_get`, pós-`Mirror_Y` e `Subsurf`):

| Objeto | Vértices (Base / Aval.) | Polígonos (Base / Aval.) | Triângulos (Aval.) | Arestas Non-Manifold / Borda (Aval.) | Volume Assinado (m³) | Materiais |
| :--- | ---: | ---: | ---: | :---: | ---: | :--- |
| `Vehicle_Body` | 257 / 7.322 | 232 / 7.320 | 14.640 | `0 / 0` | `5,833364` | `MAT_Paint_Metallic`, `MAT_Plastic_Trim` |
| `Windshield` | 35 / 225 | 24 / 192 | 384 | `0 / 64` *(aberta)* | `—` | `MAT_Glass_Tinted` |
| `Rear_Window` | 35 / 225 | 24 / 192 | 384 | `0 / 64` *(aberta)* | `—` | `MAT_Glass_Tinted` |
| `Side_Windows` | 18 / 110 | 10 / 80 | 160 | `0 / 56` *(aberta)* | `—` | `MAT_Glass_Tinted` |
| `Vehicle_Trim_Exterior` | 76 / 496 | 60 / 480 | 960 | `0 / 0` | `0,016066` | `MAT_Plastic_Trim` |
| `Side_Mirrors` | 16 / 104 | 12 / 96 | 192 | `0 / 0` | `0,002453` | `MAT_Plastic_Trim`, `MAT_Paint_Metallic` |
| `Headlights` | 24 / 168 | 20 / 160 | 320 | `0 / 0` | `0,004302` | `MAT_Headlight`, `MAT_Plastic_Trim` |
| `Taillights` | 24 / 168 | 20 / 160 | 320 | `0 / 0` | `0,005087` | `MAT_Taillight`, `MAT_Plastic_Trim` |
| `Wheel_FL_Tire` | 960 / 960 | 960 / 960 | 1.920 | `0 / 0` | `0,038965` | `MAT_Tire_Rubber` |
| `Wheel_FL_Rim` | 588 / 588 | 488 / 488 | 1.124 | `0 / 0` | `0,006700` | `MAT_Rim_Alloy`, `MAT_Plastic_Trim` |
| `Wheel_FR_Tire` | 960 / 960 | 960 / 960 | 1.920 | `0 / 0` | `0,038965` | `MAT_Tire_Rubber` |
| `Wheel_FR_Rim` | 588 / 588 | 488 / 488 | 1.124 | `0 / 0` | `0,006700` | `MAT_Rim_Alloy`, `MAT_Plastic_Trim` |
| `Wheel_RL_Tire` | 960 / 960 | 960 / 960 | 1.920 | `0 / 0` | `0,038965` | `MAT_Tire_Rubber` |
| `Wheel_RL_Rim` | 588 / 588 | 488 / 488 | 1.124 | `0 / 0` | `0,006700` | `MAT_Rim_Alloy`, `MAT_Plastic_Trim` |
| `Wheel_RR_Tire` | 960 / 960 | 960 / 960 | 1.920 | `0 / 0` | `0,038965` | `MAT_Tire_Rubber` |
| `Wheel_RR_Rim` | 588 / 588 | 488 / 488 | 1.124 | `0 / 0` | `0,006700` | `MAT_Rim_Alloy`, `MAT_Plastic_Trim` |
| **Total do Veículo (16 malhas)** | **6.677 / 15.010** | **6.194 / 14.472** | **29.536** | **0 non-manifold / 0 deg.** | — | **7 materiais automotivos** |

---

## 6. Materiais (Compatíveis com glTF / GLB)

Todos os materiais utilizam exclusivamente `BSDF_PRINCIPLED` ligado a `OUTPUT_MATERIAL`, sem nós procedurais complexos ou texturas externas:

| Material | Cor Base (Linear RGBA) | Metallic | Roughness | Alpha | IOR | Emissão |
| :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| `MAT_Paint_Metallic` | `(0.45, 0.49, 0.54, 1.0)` | `0.86` | `0.23` | `1.0` | `1.45` | `0.0` |
| `MAT_Tire_Rubber` | `(0.022, 0.022, 0.025, 1.0)` | `0.00` | `0.86` | `1.0` | `1.45` | `0.0` |
| `MAT_Rim_Alloy` | `(0.74, 0.76, 0.79, 1.0)` | `0.92` | `0.18` | `1.0` | `1.45` | `0.0` |
| `MAT_Glass_Tinted` | `(0.015, 0.022, 0.032, 1.0)` | `0.12` | `0.05` | `1.0` | `1.52` | `0.0` |
| `MAT_Headlight` | `(0.88, 0.94, 1.00, 1.0)` | `0.10` | `0.08` | `1.0` | `1.45` | `(0.90, 0.96, 1.0, 1.0)`, força `2.2` |
| `MAT_Taillight` | `(0.68, 0.03, 0.03, 1.0)` | `0.10` | `0.10` | `1.0` | `1.45` | `(0.92, 0.04, 0.03, 1.0)`, força `2.0` |
| `MAT_Plastic_Trim` | `(0.045, 0.048, 0.052, 1.0)` | `0.00` | `0.60` | `1.0` | `1.45` | `0.0` |
| `MAT_Studio_Floor` | `(0.14, 0.145, 0.155, 1.0)` | `0.00` | `0.78` | `1.0` | `1.45` | `0.0` |

---

## 7. Resultados dos Testes e Inspeção Visual

### 7.1 Testes Programáticos (`T01`–`T13`) e Persistência

| Requisito (Seção 6) | ID / Verificação | Status | Resultado Real Observado |
| :--- | :--- | :---: | :--- |
| 1. Comunicação com o Blender | `T01` | **PASS** | Blender `5.2.1 LTS`, cena isolada `SmartTrip_SPK02`, `METRIC`, `1.0 m`. |
| 2. Dimensões e escala | `T02` | **PASS** | Carroceria `4,2028 × 1,7991 × 1,2237 m`; total c/ pneus `4,2097 × 1,7991 × 1,3837 m`; pneus `1,780 m`; c/ retrovisores `2,0045 m`; entre-eixos `2,600 m`; rodas `0,64 × 0,22 × 0,64 m`. |
| 3. Hierarquia dos componentes | `T03` | **PASS** | 12 filhos diretos em `Vehicle_Root`; cada pivô de roda contém `*_Tire` e `*_Rim`; 21 objetos em `ST_SPK02_VEHICLE`. |
| 4. Integridade dos materiais | `T04` | **PASS** | 8 materiais verificados com grafo exclusivamente `BSDF_PRINCIPLED -> OUTPUT_MATERIAL`, índices 100% válidos. |
| 5. Independência dos pivôs | `T05` | **PASS** | Rotação de 90° em cada roda move apenas pivô, pneu e aro correspondentes; todos os outros 18 objetos permanecem intactos. |
| 6. Centralização dos eixos | `T06` | **PASS** | Centro local de `*_Tire` em `[0, 0, 0]`; centros X/Z de `*_Rim` em `[0, 0]` (offset Y de `±0,009 m` pelo perfil côncavo externo do aro). |
| 7. Contato com o solo | `T07` | **PASS** | `tire_min_z_m = 0,0 m`, `ground_top_z_m = 0,0 m`, `gap_m = 0,0 m` nos 4 pneus. |
| 8. Folgas pneus × carroceria | `T08` | **PASS** | `BVHTree`: `0` triângulos sobrepostos; folga mínima de `0,05528 m` (`55,3 mm`) à carroceria e `0,323–0,330 m` aos acabamentos externos. |
| 9. Rotação individual de cada roda | `T09` | **PASS** | Testadas `Wheel_FL`, `Wheel_FR`, `Wheel_RL` e `Wheel_RR` individualmente a 90° no eixo Y local. |
| 10. Rotação completa 360° | `T10` | **PASS** | Passos `0°..360°` (a cada `45°`) em `Wheel_FL`: `max_origin_drift_m = 0.0`, `max_vertical_z_deviation_m = 0.0`, `max_360_closure_vertex_error_m = 0.0`. |
| 11. Transformação por `Vehicle_Root` | `T11` | **PASS** | Translação `(+2.50, -1.00, 0.0)` + rotação `+30° Z` propagada rigidamente a todos os 20 descendentes; solo inalterado. |
| 12. Degeneradas, normais e interseções | `T12` | **PASS** | `0` faces degeneradas, `0` arestas nulas, `0` vértices soltos, `0` arestas non-manifold, volumes positivos em todas as 13 malhas fechadas, `0` sobreposições `BVHTree` com faróis/lanternas/vidros/retrovisores. |
| 13. Inventário de vértices/polígonos/materiais | `T13` | **PASS** | Totais contabilizados por objeto (base e avaliado): `15.010` vértices, `14.472` polígonos, `29.536` triângulos. |
| 14. Persistência e reabertura | CLI isolada | **PASS** | `smarttrip-spk02.blend` reaberto em `blender.exe --background` com `13/13` testes aprovados; `smarttrip_spk02.py` reproduzido com `--factory-startup` (`13/13` PASS). |

### 7.2 Evidências Visuais Produzidas e Inspecionadas

| Evidência | Arquivo | Método e Observação Visual |
| :--- | :--- | :--- |
| Frontal em 3/4 | `evidence-01-front-three-quarter.png` | Render EEVEE `1280x720` (64 amostras). Silhueta, capô, para-brisa, retrovisores, grade frontal, faróis e aros nítidos. |
| Traseira em 3/4 | `evidence-02-rear-three-quarter.png` | Render EEVEE `1280x720` (64 amostras). Caimento hatchback, spoiler de teto, coluna C, lanternas e difusor traseiro limpos. |
| Lateral ortográfica | `evidence-03-side-ortho.png` | Render ortográfico EEVEE. Confirma entre-eixos de `2,60 m`, contato plano dos pneus com `Z = 0` e arcos de roda concêntricos. |
| Frontal ortográfica | `evidence-04-front-ortho.png` | Render ortográfico EEVEE. Confirma simetria lateral, *tumblehome* da cabine e pneus contidos sob os para-lamas. |
| Superior ortográfica | `evidence-05-top-ortho.png` | Render ortográfico EEVEE. Confirma afunilamento aerodinâmico dianteiro/traseiro, retrovisores simétricos e encaixe do teto. |
| Detalhe roda / caixa de roda | `evidence-06-wheel-arch-detail.png` | Close-up EEVEE em `Wheel_FR`. Evidencia pneu arredondado, aro de 5 raios, 5 parafusos, disco interno, válvula e folga na caixa de roda escura. |
| Wireframe / topologia | `evidence-07-wireframe-topology.png` | Captura OpenGL viewport com wireframe. Confirma fluxo limpo em quads ao redor dos arcos de roda, capô, teto e pilares. |
| Sequência de rotação da roda | `evidence-08-wheel-rotation-sequence.png` | Painel 2×2 de `Wheel_FR` em `0°`, `45°`, `90°` e `135°` no eixo Y local (rotação horária/avanço em `+X`), mostrando deslocamento claro dos raios e da válvula. |
| Hierarquia no Outliner | **BLOCKED (UI)** / **PASS (API)** | Captura raster da área Outliner continua bloqueada no Windows porque a janela GUI do Blender permanece minimizada (`IsIconic = True`); hierarquia verificada integralmente via `bpy` e `get_scene_info`. |

---

## 8. Problemas Identificados e Resolvidos Durante o Desenvolvimento

1. **Geometria inicial com arestas non-manifold e aberturas na cabine:** Na primeira auditoria (`T12`), `Vehicle_Body` apresentou 1 aresta non-manifold na coluna C e 216 arestas de borda nas janelas, `Vehicle_Trim_Exterior` apresentou 32 arestas non-manifold devido a tampas internas na linha de simetria `Y = 0` sob `Mirror_Y`, e `Wheel_*_Rim` tinha uma seção transversal cruzada com volume assinado negativo (`-0,000103 m³`). Todos os três defeitos foram corrigidos na raiz (`0` non-manifold, `0` bordas em malhas fechadas e volumes positivos em todos os objetos).
2. **Saliências e desalinhamento visual inicial:** Na primeira inspeção visual via `look`, faróis e lanternas estavam parcialmente enterrados sob o `Subsurf` do para-choque, a coluna B não acompanhava toda a curvatura do vidro lateral e o `Alpha = 0,88` gerava ruído granulado (alpha-dither) no EEVEE. As peças foram reposicionadas e os vidros passaram a utilizar vidro escuro reflexivo opaco (`Alpha = 1.0`, `Roughness = 0.05`) sobre fundo de cabine recuado.
3. **Captura direta da janela GUI do Blender:** Conforme já diagnosticado no SPK-01, operadores `bpy.ops.screen.screenshot*` geram imagens pretas enquanto a janela estiver minimizada (`IsIconic = True`). Todas as evidências visuais foram geradas via renderização offscreen EEVEE e `bpy.ops.render.opengl`.

---

## 9. Limitações Técnicas

- **Superfícies envidraçadas abertas (`Windshield`, `Rear_Window`, `Side_Windows`):** São chapas finas de face única (`56–64` arestas de borda externas) apoiadas sobre painéis escuros fechados de `Vehicle_Body`. Caso o veículo futuro exija transparência real com interior modelado visível, será necessário adicionar espessura (`Solidify`) ou modelar o habitáculo interno.
- **Ausência de mapeamento UV explícito e texturas:** Todos os materiais são PBR uniformes via `Principled BSDF`, adequados ao escopo intermediário do SPK-02, porém insuficientes caso se deseje aplicar placas, logotipos ou texturas de banda de rodagem no futuro.
- **Modificadores não aplicados em repouso:** `Mirror_Y` e `Subsurf` permanecem ativos na cena `.blend` para preservar editabilidade; na exportação futura para glTF/GLB, deverão ser avaliados/aplicados pelo exportador sem colapsar a hierarquia de `Vehicle_Root` e `Wheel_*`.
- **Protocolo MCP v5 vs v18:** O add-on `[1, 6]` segue com aviso de versão defasada sem prejudicar nenhuma operação `bpy`/`bmesh`/`look` executada neste spike.

---

## 10. Principais Diferenças em Relação ao SPK-01

| Aspecto | SPK-01 (Blockout) | SPK-02 (Protótipo Veicular 3D) |
| :--- | :--- | :--- |
| Carroceria | Dois paralelepípedos simples (`Vehicle_Body` + `Vehicle_Cabin`) | Casca automotiva contínua e estanque com capô esculpido, para-brisa inclinado, teto com *tumblehome*, spoiler e coluna C hatchback |
| Caixas de roda | Inexistentes (rodas flutuavam lateralmente ao bloco) | Arcos de roda radiais em quads com abas e caixas internas escuras (`55,3 mm` de folga medida por `BVHTree`) |
| Vidros e luzes | Inexistentes | `Windshield`, `Rear_Window`, `Side_Windows`, `Headlights`, `Taillights`, `Vehicle_Trim_Exterior` e `Side_Mirrors` separados |
| Rodas | Cilindros simples monolíticos (`Wheel_*`) | Pivôs independentes (`Wheel_*`) agrupando pneu revolucionado (`*_Tire`) + aro de 5 raios, parafusos, disco e válvula (`*_Rim`) |
| Materiais | 3 materiais básicos | 7 materiais automotivos `Principled BSDF` compatíveis com glTF (+ piso neutro de estúdio) |
| Topologia | `128` polígonos totais (cubos e cilindros simples) | `14.472` polígonos / `29.536` triângulos avaliados, auditados por `BVHTree` e integridade manifold |

---

## 11. Avaliação Preliminar para Futura Renderização Web (glTF / Three.js / WebGL)

- **Orçamento geométrico (`29.536` triângulos totais):** Leve e altamente adequado para renderização em tempo real a 60 fps em navegadores desktop e móveis.
- **Hierarquia animável:** `Vehicle_Root` controla translação, guinada, arfagem e rolagem globais do chassi; `Wheel_FL`, `Wheel_FR`, `Wheel_RL` e `Wheel_RR` possuem pivôs independentes centrados nos eixos de rotação (`Y` local), prontos para receber `wheel.rotation.y` em sincronia com a velocidade linear calculada pelo motor matemático.
- **Compatibilidade PBR glTF 2.0:** Os 7 materiais automotivos usam apenas parâmetros padrão (`Base Color`, `Metallic`, `Roughness`, `IOR`, `Emission`), evitando nós procedurais incompatíveis.
- **Recomendações para o pipeline de exportação futura (SPK-03+):**
  1. Habilitar aplicação de modificadores na exportação GLB (`export_apply=True`) mantendo a estrutura de nós (`Vehicle_Root` → `Wheel_*`).
  2. Avaliar esterçamento dianteiro: atualmente `Wheel_FL` e `Wheel_FR` rotacionam diretamente no eixo `Y` (rolagem); se o motor físico futuro aplicar esterçamento (`Z`) + rolagem (`Y`) simultâneos, recomenda-se adicionar um pivô intermediário de manga de eixo (`Steer_FL` / `Steer_FR`) para evitar *gimbal coupling* na ordem de Euler.
  3. Reduzir `Subsurf` de `Vehicle_Body` para nível `1` caso se busque um arquivo `.glb` ultraleve (< 10k triângulos) em dispositivos móveis restritos.

---

## 12. Entregáveis Gerados (`spikes/02-vehicle-prototype/`)

- `D:\smartip\spikes\02-vehicle-prototype\smarttrip-spk02.blend` (`166.118 bytes`)
- `D:\smartip\spikes\02-vehicle-prototype\smarttrip_spk02.py` (`70.169 bytes`)
- `D:\smartip\spikes\02-vehicle-prototype\validation-results.json` (`23.641 bytes`)
- `D:\smartip\spikes\02-vehicle-prototype\validation-report.md`
- `D:\smartip\spikes\02-vehicle-prototype\evidence-01-front-three-quarter.png` (`951.602 bytes`)
- `D:\smartip\spikes\02-vehicle-prototype\evidence-02-rear-three-quarter.png` (`950.597 bytes`)
- `D:\smartip\spikes\02-vehicle-prototype\evidence-03-side-ortho.png` (`921.081 bytes`)
- `D:\smartip\spikes\02-vehicle-prototype\evidence-04-front-ortho.png` (`921.365 bytes`)
- `D:\smartip\spikes\02-vehicle-prototype\evidence-05-top-ortho.png` (`946.915 bytes`)
- `D:\smartip\spikes\02-vehicle-prototype\evidence-06-wheel-arch-detail.png` (`1.062.274 bytes`)
- `D:\smartip\spikes\02-vehicle-prototype\evidence-07-wireframe-topology.png` (`879.259 bytes`)
- `D:\smartip\spikes\02-vehicle-prototype\evidence-08-wheel-rotation-sequence.png` (`1.097.058 bytes`)

---

*SPK-02 concluído. Nenhuma exportação GLB, motor matemático, simulação aerodinâmica ou aplicação web foi iniciada. Entregáveis prontos para auditoria independente.*
