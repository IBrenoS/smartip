# SmartTrip — SPK-03: Relatório Técnico de Preparação, Exportação e Validação de Assets 3D

**Data:** 2026-12-04  
**Escopo:** Technical Spike SPK-03 — Preparação isolada do protótipo veicular, investigação dos problemas visuais do SPK-02, exportação glTF 2.0 binário (`smarttrip-vehicle.glb`), auditoria binária direta, reimportação independente com 14 testes, contrato técnico (`asset-contract.json`) e comparação visual.  
**Parecer Final sobre Portabilidade:** **APROVADA** (com limitações documentadas quanto à ausência de validador CLI externo Khronos e ao refinamento estético futuro).

---

## 1. Diagnóstico Inicial e Preservação de Hashes SHA-256

- **Blender & MCP:** `Blender 5.2.1 LTS` (`2026-08-25`, hash `9e2066aef7ef`) via MCP nativo (`addon_version: [1, 6]`, `protocol_version: 5` vs `18` esperado; add-on não atualizado e nenhuma dependência instalada).
- **Exportador glTF instalado:** `Khronos glTF Blender I/O v5.2.40` (`io_scene_gltf2`), com `export_format ∈ ('GLB', 'GLTF_SEPARATE')`.
- **Ferramentas externas de validação:** `gltf_validator`, `gltf-validator` e `gltf-transform` não estão instalados no ambiente (`NOT_FOUND`). Em respeito à restrição de não instalar dependências sem autorização, a conformidade binária foi auditada diretamente via Python (`struct` + `json` sobre os chunks `JSON` e `BIN`) e por reimportação independente via `import_scene.gltf`.
- **Preservação integral (SPK-01 e SPK-02):** Todos os 8 arquivos de `spikes/01-blender-integration/` e os 12 arquivos de `spikes/02-vehicle-prototype/` tiveram seus hashes SHA-256 verificados antes e depois da execução do SPK-03, permanecendo 100% inalterados:
  - `smarttrip-spk01.blend`: `87AF7B2E778D81385E66B74C8C2E69BEC23CE96956EDA91332EEEF7BE5AA9969`
  - `smarttrip-spk02.blend`: `9CF03FBCECCC5C24BF5EE7398A206655E93914351E9EAB2F2790833F408F5A69`
  - *(Lista completa dos 20 hashes verificada idêntica antes e após o SPK-03.)*

---

## 2. Preparação do Asset (`smarttrip-spk03.blend`)

A partir de uma cópia isolada de `smarttrip-spk02.blend` salva como `smarttrip-spk03.blend`:
- Foram removidos `Ground_Platform`, `Camera_Inspection`, as 4 luzes de estúdio (`Studio_*`) e cenas anteriores (`Scene`, `SmartTrip_SPK02`).
- Restou exclusivamente a cena `SmartTrip_SPK03` com coleção `ST_SPK03_VEHICLE` contendo apenas `Vehicle_Root` e seus 20 descendentes (total: `21` objetos, `0` câmeras, `0` luzes).
- Os modificadores `Mirror_Y` e `Subsurf` das 8 malhas modificadas foram avaliados e aplicados na cópia SPK-03 (`modifiers_count = 0` no arquivo salvo), preservando integralmente as origens, rotações e escalas de `Vehicle_Root` e dos quatro pivôs `EMPTY` (`Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`).

---

## 3. Investigação dos Problemas Visuais (Seção 3)

Foi executada uma auditoria forense via `BVHTree` e topologia de base sobre os quatro apontamentos da revisão do SPK-02:

| Apontamento Visual (SPK-02) | Causa Raiz Empírica Observada | Classificação | Ação no SPK-03 |
| :--- | :--- | :--- | :--- |
| **Recortes pouco naturais dos vidros** | `Rear_Window` cruzava diretamente o painel escuro interno de `Vehicle_Body` (`99` sobreposições triangulares `BVHTree`, distância mínima `0,0001 m`, `19` vértices `< 2 mm`), gerando divisão visual em dois tons e risco severo de *z-fighting* em WebGL. `Side_Windows` tinha `0` sobreposições, porém `6` vértices de borda a `0,44 mm` do painel escuro. | **Risco real de *z-fighting* / portabilidade em `Rear_Window`** (e limitação de densidade nos recortes laterais). | **Corrigido em `Rear_Window`**: deslocamento limpo para fora do painel escuro e abaixo do spoiler (`99 → 2` sobreposições residuais de borda, sem corte no vidro; `evidence` visual confirma desaparecimento total da divisão). |
| **Regiões serrilhadas nos acabamentos inferiores** | Em `Vehicle_Trim_Exterior`, a tomada de ar inferior dianteira e a barra superior cruzavam a curvatura do para-choque em ângulo rasante (`241` sobreposições `BVHTree`, distância mínima `0,00007 m`), produzindo recorte serrilhado visível na vista frontal. | **Artefato de interseção rasante (*z-fighting* visual)**. | **Corrigido na porção dianteira de `Vehicle_Trim_Exterior`**: avanço frontal limpo (`+0,036 m` em `X`, redução lateral `×0,84` na tomada de ar e ajuste `+0,014 X / +0,010 Z` no splitter), eliminando o serrilhado na vista frontal e 3/4. |
| **Contornos irregulares dos faróis e lanternas** | `Headlights` (`40` sobreposições `BVHTree`, `min_dist = 0,00168 m`) e `Taillights` (`88` sobreposições `BVHTree`, `min_dist = 0,00069 m`) são blocos fechados parcialmente embutidos no para-choque curvo sob `Subsurf`; a borda visível decorre da interseção de malhas curvas de baixa densidade. | **Limitação de modelagem estética** (alojamentos não embutidos em cavidades dedicadas na carroceria). | **Não remodelado** (mantido intacto em cumprimento à restrição de não iniciar remodelagem estética abrangente). |
| **Irregularidades nas superfícies da carroceria** | A gaiola base de `Vehicle_Body` possui `13` polos de valência ≥5, `69` polos de valência 3, `13` triângulos e faces de razão de aspecto até `10,81` no assoalho e junções de coluna C/teto, gerando leves ondulações especulares sob `Subsurf`. | **Limitação de topologia estética** (sem erro de integridade: `0` non-manifold, `0` bordas abertas, `0` faces degeneradas, volume `+5,833 m³`). | **Não remodelado** (documentado para futura etapa de refinamento visual). |

---

## 4. Configurações do Exportador e Auditoria Binária do GLB (`smarttrip-vehicle.glb`)

### 4.1 Configurações Efetivas (`bpy.ops.export_scene.gltf`)

| Parâmetro | Valor | Finalidade |
| :--- | :--- | :--- |
| `export_format` | `"GLB"` | glTF 2.0 binário autocontido |
| `use_selection` | `False` | Exporta toda a cena isolada `SmartTrip_SPK03` |
| `export_yup` | `True` | Padrão glTF 2.0 (+Y vertical) |
| `export_apply` | `True` | Garante geometrias avaliadas |
| `export_materials` | `"EXPORT"` | Exporta materiais PBR completos |
| `export_normals` | `True` | Preserva normais suavizadas |
| `export_texcoords` | `True` | Preserva atributos padrão |
| `export_tangents` | `False` | Sem mapas normais, evita sobrecarga |
| `export_cameras` / `export_lights` | `False` / `False` | Exclui câmeras e luzes |
| `export_animations` | `False` | Sem trilhas pré-gravadas |
| Compressões (`draco`, `meshopt`, `gltfpack`) | `False` | Sem decodificadores adicionais na web |

### 4.2 Inspeção Binária Direta do Arquivo GLB

| Propriedade | Valor Verificado |
| :--- | :--- |
| Caminho absoluto | `D:\smartip\spikes\03-asset-export\smarttrip-vehicle.glb` |
| SHA-256 | `F24EA6D2B51564D45F9B52B2D3D42BB90DB80CD8FD06861F6F5FEE356332D2C1` |
| Cabeçalho | `magic = "glTF"`, `version = 2`, `declared_length = 515.484 bytes`, `actual_file_size = 515.484 bytes` |
| Chunk 0 (`JSON`) | `type = 0x4E4F534A`, `16.880 bytes` (alinhado a 4 bytes) |
| Chunk 1 (`BIN`) | `type = 0x004E4942`, `498.576 bytes` (`buffer[0].byteLength = 498.576`, `external_uris = []`) |
| Gerador | `Khronos glTF Blender I/O v5.2.40` (`asset.version = "2.0"`) |
| Extensões usadas | `KHR_materials_emissive_strength`, `KHR_materials_specular`, `KHR_materials_ior` |
| Extensões obrigatórias (`extensionsRequired`) | `[]` (nenhuma) |
| Quantidade de nós / meshes / materiais | `21` nós (`Vehicle_Root` como nó raiz `[20]`), `16` meshes, `7` materiais, `0` câmeras, `0` luzes |
| Vértices e triângulos no GLB | `15.536` vértices / `29.536` triângulos |

*Nota sobre validação formal:* Como não há validador oficial Khronos (`gltf_validator`) instalado, a verificação estrutural própria comprova cabeçalho, chunks, alinhamento, buffers autocontidos, índices e consistência de nós, mas não substitui uma passagem completa pelo schema validator oficial da Khronos.

---

## 5. Transformação de Coordenadas, Hierarquia e Eixos de Rotação

A inspeção direta dos nós e *accessors* `POSITION` no `smarttrip-vehicle.glb` comprovou que o exportador (`export_yup=True`) **converteu diretamente as coordenadas nos vértices e nas translações dos nós**, mantendo rotações identidade (`[0, 0, 0, 1]`) em todos os nós:

$$(X_{\text{GLB}},\; Y_{\text{GLB}},\; Z_{\text{GLB}}) = (X_{\text{Blender}},\; Z_{\text{Blender}},\; -Y_{\text{Blender}})$$

| Aspecto | No Blender (Z-up) | No GLB / Three.js (Y-up) |
| :--- | :--- | :--- |
| Frente do veículo | `+X` | `+X` |
| Vertical (para cima) | `+Z` | `+Y` |
| Lado esquerdo (`Wheel_FL`, `Wheel_RL`) | `+Y` (`+0,78 m`) | **`-Z`** (`-0,78 m`) |
| Lado direito (`Wheel_FR`, `Wheel_RR`) | `-Y` (`-0,78 m`) | **`+Z`** (`+0,78 m`) |
| **Eixo local efetivo de rolagem das rodas** | **`+Y`** (`rotation_euler.y`) | **`-Z` / eixo `Z`** (`rotation.z` no Three.js) |
| **Sentido para deslocamento para frente (`+X`)** | **`+1`** (`+rotation.y`) | **`-1`** (`rotation.z` decrescente) |

### Descoberta Crítica na Reimportação em Blender (`rotation_mode = 'QUATERNION'`)
Ao reimportar `smarttrip-vehicle.glb` via `import_scene.gltf`, todos os objetos importados no Blender recebem **`rotation_mode = 'QUATERNION'`** (padrão compatível com glTF). Na primeira execução de validação (`R09`), tentativas de alterar `rotation_euler[1]` não movimentaram a matriz mundial das rodas até que os testes passassem a operar explicitamente sobre `rotation_quaternion` (registrado no contrato e na lógica de testes).

---

## 6. Dimensões Antes e Depois da Exportação e Inventário Geométrico

| Métrica | Referência SPK-02 (Avaliada) | Pós-Exportação / Reimportação GLB | Diferença |
| :--- | :---: | :---: | :---: |
| `Vehicle_Body` (X × Y × Z m) | `4,20282 × 1,79914 × 1,22369` | `4,20282 × 1,79914 × 1,22369` | `≤ 0,000003 m` |
| Conjunto sem retrovisores (X × Y × Z m) | `4,20966 × 1,79914 × 1,38369` | `4,23336 × 1,79914 × 1,38369` | `+0,0237 m` em X *(avanço intencional da tomada de ar dianteira na correção SPK-03)* |
| Conjunto com retrovisores (X × Y × Z m) | `4,20966 × 2,00454 × 1,38369` | `4,23336 × 2,00454 × 1,38369` | Largura `0,000003 m` |
| Distância entre eixos | `2,6000 m` | `2,6000 m` | `0,0000 m` |
| Raio / largura dos 4 pneus | `0,3200 m` / `0,2200 m` | `0,3200 m` / `0,2200 m` | `0,0000 m` |
| Total de triângulos (16 malhas) | `29.536` | `29.536` | `0` |
| Total de vértices | `15.010` (Blender) | `15.536` (GLB/reimportado — divisão por borda de material/normal) | `+526` vértices |

---

## 7. Resultados Individuais dos Testes de Reimportação (`R01`–`R14`)

Executados em cena isolada após limpeza total dos objetos originais da memória (e revalidados em `blender.exe --background --factory-startup`):

| ID | Teste | Status | Resultado Observado |
| :--- | :--- | :---: | :--- |
| `R01` | Dimensões físicas do conjunto reimportado | **PASS** | `Vehicle_Body = [4.20282, 1.79914, 1.22369] m`; conjunto c/ retrovisores `[4.23336, 2.00454, 1.38369] m`. |
| `R02` | Distância entre eixos de 2,60 m | **PASS** | Esquerda `2,6000 m`, direita `2,6000 m`. |
| `R03` | Raio das quatro rodas de 0,32 m | **PASS** | `radius_x = 0,32 m` e `radius_z = 0,32 m` nas 4 rodas. |
| `R04` | Largura dos pneus de 0,22 m | **PASS** | `0,2200 m` nas 4 rodas. |
| `R05` | Contato das rodas com o solo (`Z = 0,0 m`) | **PASS** | `world_min_z_m = 0,0 m`, `world_max_z_m = 0,64 m` nas 4 rodas. |
| `R06` | Orientação espacial (+X frente, +Y esquerda, +Z vertical) | **PASS** | `Wheel_FL = [1.25, 0.78, 0.32]`, `Wheel_FR = [1.25, -0.78, 0.32]`, `Wheel_RL = [-1.35, 0.78, 0.32]`. |
| `R07` | Hierarquia dos componentes | **PASS** | `Vehicle_Root` raiz com 12 filhos; cada pivô `Wheel_*` com `*_Tire` e `*_Rim`. |
| `R08` | Preservação dos 7 materiais PBR | **PASS** | 7 materiais preservados; `MAT_Taillight` normalizado em GLB (`emissiveFactor=[1.0, 0.043, 0.033]`, `strength=1.84`, equivalente físico exato a `0.92 * 2.0`). |
| `R09` | Rotação independente das 4 rodas (90° em Y) | **PASS** | Via `QUATERNION`: apenas o pivô e seus filhos giram; outros 18 objetos permanecem imóveis. |
| `R10` | Rotação de 360° em incrementos de 45° (4 rodas) | **PASS** | Deslocamento máximo intermediário de aro `0,432 m` confirmado; erro de fechamento em 360° = `0,0 m`; desvio vertical Z = `0,0 m`. |
| `R11` | Ausência de deslocamento dos pivôs | **PASS** | `max_pivot_drift_m = 0,0 m` em todas as 4 rodas e ângulos. |
| `R12` | Transformação rígida por `Vehicle_Root` | **PASS** | Translação `(+2.5, -1.0, 0.0)` + rotação `+30° Z` via `QUATERNION` aplicada a todos os descendentes e restaurada à origem. |
| `R13` | Folgas geométricas pneus × carroceria (`BVHTree`) | **PASS** | `0` sobreposições; folga mínima de `0,05528 m` (`55,3 mm`) nas 4 rodas. |
| `R14` | Integridade pós-reimportação e delta vs SPK-02 | **PASS** | `0` faces degeneradas, `0` arestas nulas, `0` vértices soltos, `0` non-manifold; delta dimensional `≤ 0,000005 m` nos componentes não ajustados. |
| `V_OUT` | Captura gráfica Outliner GUI | **BLOCKED** | Janela GUI minimizada (`IsIconic = True`); hierarquia exportada auditada diretamente nos 21 nós do GLB e via `R07`. |

---

## 8. Diferenças Observadas na Exportação/Reimportação e Comparação Visual

- **Diferenças de material:** `MAT_Taillight` teve `Emission Color` `(0.92, 0.04, 0.03)` + `Emission Strength 2.0` normalizados pelo exportador glTF para `emissiveFactor = [1.0, 0.0435, 0.0326]` + `emissiveStrength = 1.84` (equivalência radiométrica idêntica nas renderizações comparativas).
- **Diferenças de geometria/topologia:** `Mirror_Y` e `Subsurf` foram congelados em `29.536` triângulos explícitos (`15.536` vértices no GLB devido à separação por limites de materiais/normais), conforme evidenciado em `compare-06-topology-comparison.png`.
- **Diferenças visuais intencionais (correções SPK-03):** `compare-01-front-three-quarter.png` confirma eliminação do serrilhado da tomada de ar dianteira; `compare-03-rear-three-quarter.png` confirma eliminação do artefato de interseção no vidro traseiro.
- **Evidências comparativas geradas:**
  - `compare-01-front-three-quarter.png` (Original SPK-02 vs GLB Reimportado)
  - `compare-02-side-ortho.png` (Original SPK-02 vs GLB Reimportado)
  - `compare-03-rear-three-quarter.png` (Original SPK-02 vs GLB Reimportado)
  - `compare-04-wheel-detail.png` (Original SPK-02 vs GLB Reimportado)
  - `compare-05-rotation-sequence.png` (Sequência 0°, 45°, 90°, 135° em `Wheel_FR` reimportada)
  - `compare-06-topology-comparison.png` (Comparação wireframe controle SPK-02 vs malha triangulada GLB)

---

## 9. Entregáveis Gerados (`spikes/03-asset-export/`)

- `D:\smartip\spikes\03-asset-export\smarttrip-spk03.blend`
- `D:\smartip\spikes\03-asset-export\smarttrip-vehicle.glb`
- `D:\smartip\spikes\03-asset-export\asset-contract.json`
- `D:\smartip\spikes\03-asset-export\validation-results.json`
- `D:\smartip\spikes\03-asset-export\validation-report.md`
- `D:\smartip\spikes\03-asset-export\smarttrip_spk03.py`
- `D:\smartip\spikes\03-asset-export\compare-01-front-three-quarter.png`
- `D:\smartip\spikes\03-asset-export\compare-02-side-ortho.png`
- `D:\smartip\spikes\03-asset-export\compare-03-rear-three-quarter.png`
- `D:\smartip\spikes\03-asset-export\compare-04-wheel-detail.png`
- `D:\smartip\spikes\03-asset-export\compare-05-rotation-sequence.png`
- `D:\smartip\spikes\03-asset-export\compare-06-topology-comparison.png`

---

## 10. Parecer Final sobre Portabilidade

A portabilidade do veículo do Blender para **glTF 2.0 binário (`smarttrip-vehicle.glb`, `515.484 bytes`)** foi **comprovada e aprovada**:
- O arquivo é autocontido, livre de extensões obrigatórias ou compressões dependentes de decodificadores externos, livre de câmeras/luzes auxiliares e preserva exatamente `Vehicle_Root`, os 4 pivôs independentes `Wheel_FL/FR/RL/RR`, os 7 materiais PBR e todas as dimensões críticas (`2,60 m` entre eixos, `0,32 m` de raio, `0,22 m` de largura, `0,0 m` de contato ao solo).
- O contrato [asset-contract.json](file:///D:/smartip/spikes/03-asset-export/asset-contract.json) documenta explicitamente o mapeamento de eixos entre Blender (`+Y` rolagem) e GLB/Three.js (`-Z` / `rotation.z` decrescente para avanço em `+X`), eliminando ambiguidades para a futura aplicação web.

*SPK-03 concluído. Nenhuma aplicação web, motor matemático ou simulação aerodinâmica foi iniciada. Aguardando auditoria independente antes do SPK-04.*
