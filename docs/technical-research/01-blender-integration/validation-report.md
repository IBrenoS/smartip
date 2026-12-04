# SmartTrip — SPK-01: Relatório Técnico de Validação da Integração com o Blender

**Data:** 2026-12-04  
**Escopo:** Technical Spike SPK-01 — Validação prática de criação, modificação, organização, inspeção e persistência de objetos 3D no Blender via agente de desenvolvimento.  
**Classificação Final:** **APROVADA**

---

## 1. Ambiente e Versão do Blender

| Item | Valor Observado |
| :--- | :--- |
| Aplicação | Blender `5.2.1 LTS` |
| Build | `2026-08-25 02:38:20` (hash `9e2066aef7ef`, branch `blender-v5.2-release`) |
| Executável | `C:\Program Files\Blender Foundation\Blender 5.2\blender.exe` |
| Python embutido | `3.13.13 (main, May  8 2026, 12:37:03) [MSC v.1944 64 bit (AMD64)]` |
| Sistema Operacional | Windows (64-bit) |
| Backend Gráfico (GUI) | `OPENGL` (`IsBackground = False`, janela `1920x1057`, estado `IsIconic = True` / minimizada) |
| Motor de Render | `BLENDER_EEVEE` (também suportados na enumeração: `BLENDER_WORKBENCH`, `CYCLES`) |

---

## 2. Diagnóstico e Mecanismo de Integração

### 2.1 Integração Principal (MCP em Sessão Ao Vivo)

- **Mecanismo disponível:** Servidor MCP nativo para Blender (`source: "native"`), conectado a uma instância GUI ativa do Blender `5.2.1 LTS`.
- **Ferramentas MCP utilizadas e validadas:**
  - `get_addon_status`: consulta real de versão, estado do protocolo e capacidades do add-on.
  - `get_scene_info`: inspeção textual da cena ativa, hierarquia (`root="Vehicle_Root"`), dimensões, contato com o solo, materiais e topologia.
  - `execute_blender_code`: execução direta de Python com API completa `bpy`, `bmesh` e `mathutils`.
  - `look`: captura visual offscreen em modos `viewport` (solid), `camera` (rendered via `BLENDER_EEVEE`) e `angles` (material).
- **Estado do Add-on:**
  - `addon_version`: `[1, 6]`
  - `protocol_version`: `5` (esperado pelo servidor: `18`, `up_to_date: false`)
  - Capacidades ativas no add-on: `drain_human_activity`, `execute_code`, `get_addon_info`, `get_object_info`, `get_scene_info`, `get_telemetry_consent`, `get_viewport_screenshot`, `get_world_state_snapshot`, `set_telemetry_consent`.
  - Em conformidade com a restrição de não instalar ou atualizar dependências/extensões sem autorização, o add-on não foi atualizado.

### 2.2 Cena Pré-existente Diagnosticada na Sessão Inicial

- Antes das operações do spike, a sessão ativa continha exclusivamente a cena não salva `'Scene'` com 3 objetos: `Cube` (`MESH`, `2.0 x 2.0 x 2.0 m` em `(0, 0, 0)`), `Light` (`LIGHT`) e `Camera` (`CAMERA`).
- Essa cena e todos os seus objetos foram preservados integralmente durante todo o experimento.

### 2.3 Execução Alternativa via Linha de Comando (CLI)

- Não foi necessário usar CLI como contorno para construção da cena (a integração MCP ao vivo funcionou integralmente).
- A CLI (`blender.exe --background`) foi utilizada exclusivamente como **verificação complementar isolada** para validar a reabertura de `smarttrip-spk01.blend` e a reprodutibilidade completa de `smarttrip_spk01.py` com `--factory-startup`.
- Observação registrada na CLI: o servidor MCP (`BlenderMCP`) não inicia quando executado com `--background` (`cannot start server in background mode`), confirmando que a comunicação MCP em tempo real requer instância Blender com GUI (ou virtual display).

---

## 3. Operações Efetivamente Executadas

1. **Diagnóstico real via MCP:** Consulta de status do add-on, inspeção da cena inicial, sondagem da API `bpy`, enums de render/unidades, entradas do `Principled BSDF` no Blender `5.2.1` e teste de captura visual com `look`.
2. **Preparação do ambiente isolado:** Criação da cena `SmartTrip_SPK01` preservando `'Scene'`, configuração do sistema métrico (`METRIC`, `scale_length = 1.0`, `length_unit = 'METERS'`), sistema nativo Z vertical, eixo longitudinal `+X` (frente do veículo) e transversal `Y` (`+Y` esquerda, `-Y` direita), além da criação das coleções `ST_SPK01_VEHICLE`, `ST_SPK01_ENVIRONMENT` e `ST_SPK01_LIGHTING`.
3. **Construção geométrica via `bmesh`:**
   - `Vehicle_Root`: Empty (`PLAIN_AXES`, `empty_display_size = 0.60`) na origem `(0.0, 0.0, 0.0)`.
   - `Vehicle_Body`: Bloco `4.20 x 1.80 x 0.60 m`, filho de `Vehicle_Root`, posicionado em `(0.0, 0.0, 0.50)` (base a `0.20 m` do solo, topo em `0.80 m`).
   - `Vehicle_Cabin`: Bloco `2.10 x 1.50 x 0.55 m`, filho de `Vehicle_Root`, posicionado em `(-0.25, 0.0, 1.075)` (apoiado no topo da carroceria, deslocado para trás para deixar capô dianteiro em `+X` mais longo).
   - Quatro rodas cilíndricas independentes (`64` segmentos, raio `0.32 m`, diâmetro `0.64 m`, largura `0.22 m`), com vértices rotacionados `+90°` em `X` no `bmesh` para alinhar o eixo de rotação ao eixo `Y` e manter a rotação do objeto zerada e origem centrada:
     - `Wheel_FL`: `(1.30, 0.88, 0.32)`
     - `Wheel_FR`: `(1.30, -0.88, 0.32)`
     - `Wheel_RL`: `(-1.30, 0.88, 0.32)`
     - `Wheel_RR`: `(-1.30, -0.88, 0.32)`
   - Ambiente: plataforma plana `Ground_Platform` (`20.0 x 20.0 x 0.10 m`, face superior exata em `Z = 0.0`), câmera `Camera_Inspection` (`35 mm`, em `(5.8, -5.2, 2.4)`) e luzes `Key_Sun`, `Fill_Area` e `Rim_Area`.
   - Materiais Principled BSDF: `MAT_Vehicle_Body` (cinza metálico: `Metallic = 0.85`, `Roughness = 0.25`), `MAT_Wheel_Tire` (preto fosco: `Metallic = 0.0`, `Roughness = 0.90`) e `MAT_Ground_Platform` (cinza-escuro: `Metallic = 0.0`, `Roughness = 0.82`).
4. **Testes programáticos (`T01`–`T10`):** Execução direta contra as propriedades reais (`dimensions`, `bound_box`, `matrix_world`, `rotation_euler`, `parent`, `active_material`, `users_collection`) em sessão ao vivo com tolerância dimensional de `0,001 m`.
5. **Persistência e validação isolada:** Salvamento de `smarttrip-spk01.blend` e `validation-results.json`, renderização de evidências visuais em perspectiva e vista lateral (EEVEE `64` amostras e OpenGL viewport `1280x720`), reabertura do `.blend` em sessão CLI isolada e validação de reprodutibilidade completa a partir de `--factory-startup`.

---

## 4. Propriedades e Dimensões Verificadas

| Objeto | Coleção | Pai | Localização Local (m) | Dimensões Efetivas (X × Y × Z m) | Material |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `Vehicle_Root` | `ST_SPK01_VEHICLE` | `None` | `(0.000, 0.000, 0.000)` | Empty (`0.0 × 0.0 × 0.0`) | `—` |
| `Vehicle_Body` | `ST_SPK01_VEHICLE` | `Vehicle_Root` | `(0.000, 0.000, 0.500)` | `4.200 × 1.800 × 0.600` | `MAT_Vehicle_Body` |
| `Vehicle_Cabin` | `ST_SPK01_VEHICLE` | `Vehicle_Root` | `(-0.250, 0.000, 1.075)` | `2.100 × 1.500 × 0.550` | `MAT_Vehicle_Body` |
| `Wheel_FL` | `ST_SPK01_VEHICLE` | `Vehicle_Root` | `(1.300, 0.880, 0.320)` | `0.640 × 0.220 × 0.640` | `MAT_Wheel_Tire` |
| `Wheel_FR` | `ST_SPK01_VEHICLE` | `Vehicle_Root` | `(1.300, -0.880, 0.320)` | `0.640 × 0.220 × 0.640` | `MAT_Wheel_Tire` |
| `Wheel_RL` | `ST_SPK01_VEHICLE` | `Vehicle_Root` | `(-1.300, 0.880, 0.320)` | `0.640 × 0.220 × 0.640` | `MAT_Wheel_Tire` |
| `Wheel_RR` | `ST_SPK01_VEHICLE` | `Vehicle_Root` | `(-1.300, -0.880, 0.320)` | `0.640 × 0.220 × 0.640` | `MAT_Wheel_Tire` |
| `Ground_Platform` | `ST_SPK01_ENVIRONMENT` | `None` | `(0.000, 0.000, -0.050)` | `20.000 × 20.000 × 0.100` | `MAT_Ground_Platform` |
| `Camera_Inspection` | `ST_SPK01_ENVIRONMENT` | `None` | `(5.800, -5.200, 2.400)` | Camera (`lens = 35.0 mm`) | `—` |
| `Key_Sun` | `ST_SPK01_LIGHTING` | `None` | `(4.000, -4.000, 8.000)` | Light `SUN` (`3.2`) | `—` |
| `Fill_Area` | `ST_SPK01_LIGHTING` | `None` | `(-4.500, 5.000, 5.500)` | Light `AREA` (`220.0`, `6.0 m`) | `—` |
| `Rim_Area` | `ST_SPK01_LIGHTING` | `None` | `(-5.000, -3.500, 3.200)` | Light `AREA` (`140.0`, `4.0 m`) | `—` |

### Estrutura Equivalente do Outliner (Auditada via `bpy` e `get_scene_info`)

```text
SmartTrip_SPK01 (Scene Collection)
├── ST_SPK01_VEHICLE
│   └── Vehicle_Root (EMPTY)
│       ├── Vehicle_Body (MESH)
│       ├── Vehicle_Cabin (MESH)
│       ├── Wheel_FL (MESH)
│       ├── Wheel_FR (MESH)
│       ├── Wheel_RL (MESH)
│       └── Wheel_RR (MESH)
├── ST_SPK01_ENVIRONMENT
│   ├── Camera_Inspection (CAMERA)
│   └── Ground_Platform (MESH)
└── ST_SPK01_LIGHTING
    ├── Fill_Area (LIGHT)
    ├── Key_Sun (LIGHT)
    └── Rim_Area (LIGHT)

Scene (Cena pré-existente preservada)
├── Camera (CAMERA)
├── Cube (MESH)
└── Light (LIGHT)
```

---

## 5. Resultado Individual dos Testes

### 5.1 Testes Programáticos Obrigatórios (Etapa 4 — Tolerância: `0,001 m`)

| ID | Teste | Status | Resultado Observado |
| :--- | :--- | :--- | :--- |
| `T01` | Dimensões efetivas da carroceria e cabine | **PASS** | `Vehicle_Body = [4.2, 1.8, 0.6] m`; `Vehicle_Cabin = [2.1, 1.5, 0.55] m` (erro `0.0 m`). |
| `T02` | Dimensões efetivas das quatro rodas | **PASS** | `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` todas com `[0.64, 0.22, 0.64] m` (diâmetro `0,64 m`, largura `0,22 m`, raio `0,32 m`). |
| `T03` | Pontos de origem das rodas e contato com o solo | **PASS** | Centro local do `bound_box` em `[0.0, 0.0, 0.0]`; `world_origin.z = 0.32 m`; `world_min_z = 0.0 m` coincidente com `ground_top_z = 0.0 m`. |
| `T04` | Rotação individual de `Wheel_FL` em 90° no eixo Y | **PASS** | `rotation_euler_deg = [0.0, 90.000003, 0.0]`; origem mundial preservada em `[1.3, 0.88, 0.32]`. |
| `T05` | Isolamento da rotação da roda frente aos demais componentes | **PASS** | `matrix_world` inalterada (`true`) em `Vehicle_Root`, `Vehicle_Body`, `Vehicle_Cabin`, `Wheel_FR`, `Wheel_RL` e `Wheel_RR`. |
| `T06` | Restauração da transformação original de `Wheel_FL` | **PASS** | `rotation_euler_deg = [0.0, 0.0, 0.0]`; `matrix_world_restored = true`. |
| `T07` | Deslocamento de `Vehicle_Root` em `+1,0 m` no eixo X | **PASS** | `Vehicle_Root.matrix_world.translation = [1.0, 0.0, 0.0]`. |
| `T08` | Propagação do deslocamento para todos os componentes filhos | **PASS** | Todos os 6 filhos deslocaram exatamente `[1.0, 0.0, 0.0] m` (`Vehicle_Body` `[1.0, 0.0, 0.5]`, `Vehicle_Cabin` `[0.75, 0.0, 1.075]`, rodas em `X = 2.3` e `-0.3`); `Ground_Platform` inalterada. |
| `T09` | Restauração da posição original do conjunto | **PASS** | `Vehicle_Root` e todos os 6 componentes restaurados exatamente às posições originais (`true`). |
| `T10` | Hierarquia, materiais, coleções e preservação da cena pré-existente | **PASS** | 6 filhos sob `Vehicle_Root`, 3 coleções válidas, 3 materiais atribuídos corretamente e cena `'Scene'` (`Cube`, `Light`, `Camera`) preservada. |

### 5.2 Verificações Operacionais, Persistência e Evidências (Etapas 1 e 5)

| ID | Verificação | Status | Resultado Observado |
| :--- | :--- | :--- | :--- |
| `V01` | Evidência visual: Vista em perspectiva | **PASS** | Gerada via render `BLENDER_EEVEE` (`evidence-perspective.png`) e OpenGL viewport (`evidence-viewport-perspective.png`). |
| `V02` | Evidência visual: Vista lateral | **PASS** | Gerada via render ortográfico `BLENDER_EEVEE` (`evidence-side.png`) e OpenGL viewport (`evidence-viewport-side.png`). |
| `V03` | Evidência visual: Captura gráfica do painel Outliner | **BLOCKED** | `bpy.ops.screen.screenshot_area` / `screenshot` geram imagem preta (`0,0,0`) porque a janela do Blender no Windows está minimizada (`IsIconic = True`). Hierarquia verificada textualmente via `bpy` e `get_scene_info` (`PASS` em `T10`). |
| `P01` | Persistência do arquivo `.blend` e JSON | **PASS** | `smarttrip-spk01.blend` (`109.541 bytes`) e `validation-results.json` (`9.044 bytes`) gravados com sucesso. |
| `P02` | Reabertura de `smarttrip-spk01.blend` em sessão isolada | **PASS** | Reaberto em `blender.exe --background`; cenas `['Scene', 'SmartTrip_SPK01']` e `10/10` testes programáticos aprovados pós-leitura. |
| `P03` | Reprodutibilidade do script Python (`--factory-startup`) | **PASS** | Execução isolada de `smarttrip_spk01.py` com `--background --factory-startup` obteve `10/10` testes aprovados. |

---

## 6. Arquivos Gerados (Caminhos Absolutos)

| Arquivo | Caminho Absoluto | Tamanho | Descrição |
| :--- | :--- | ---: | :--- |
| Cena Blender | `D:\smartip\spikes\01-blender-integration\smarttrip-spk01.blend` | 109.541 B | Cena isolada `SmartTrip_SPK01` + cena pré-existente `Scene` preservada. |
| Resultados JSON | `D:\smartip\spikes\01-blender-integration\validation-results.json` | 9.044 B | Evidências numéricas e status dos testes `T01`–`T10`. |
| Script Reproduzível | `D:\smartip\spikes\01-blender-integration\smarttrip_spk01.py` | 24.614 B | Script Python idempotente de construção e validação programática. |
| Relatório Técnico | `D:\smartip\spikes\01-blender-integration\validation-report.md` | — | Este relatório técnico. |
| Perspectiva (Render) | `D:\smartip\spikes\01-blender-integration\evidence-perspective.png` | 795.881 B | Renderização EEVEE (`1280x720`, 64 amostras) pela câmera `Camera_Inspection`. |
| Vista Lateral (Render) | `D:\smartip\spikes\01-blender-integration\evidence-side.png` | 703.252 B | Renderização ortográfica lateral EEVEE confirmando contato das rodas em `Z = 0`. |
| Perspectiva (Viewport) | `D:\smartip\spikes\01-blender-integration\evidence-viewport-perspective.png` | 857.164 B | Captura OpenGL viewport mostrando eixos X/Y, grade métrica, câmera e luzes. |
| Vista Lateral (Viewport) | `D:\smartip\spikes\01-blender-integration\evidence-viewport-side.png` | 565.146 B | Captura OpenGL viewport ortográfica mostrando `Vehicle_Root` e linhas de parentesco. |

---

## 7. Problemas Encontrados e Resoluções

1. **Divergência de versão de protocolo do add-on (`protocol_version: 5` vs `18`):**
   - `get_addon_status` emitiu aviso de incompatibilidade de protocolo (`addon_version: [1, 6]`). Apesar do aviso, todas as operações centrais necessárias ao spike (`get_scene_info`, `execute_blender_code`, `look`) operaram com sucesso via fallback nativo.
2. **Captura de janela minimizada (`bpy.ops.screen.screenshot` / `screenshot_area`):**
   - Na tentativa inicial de capturar o painel `OUTLINER` (`339x185` na tela `Layout`, e também após maximizar temporariamente com `screen_full_area`), a imagem gerada apresentou todos os pixels pretos (`250 B` / `1.081 B` / `26.864 B`).
   - Diagnóstico via `ctypes` (`user32.IsIconic(hwnd)`): a janela do Blender encontrava-se minimizada no Windows (`IsIconic = True`), fazendo com que o front buffer OpenGL da janela não fosse redesenhado pela composição de área de trabalho.
   - Decisão: não restaurar/roubar foco da janela do usuário à força; documentar a captura gráfica do painel Outliner como `BLOCKED` no estado atual, fornecendo capturas OpenGL offscreen da Viewport 3D (`bpy.ops.render.opengl`) para vista em perspectiva e vista lateral e auditoria completa da árvore de coleções/hierarquia via `bpy` e `get_scene_info`.
3. **Diferença de API em `length_unit` e `Principled BSDF`:**
   - A inspeção prévia confirmou que `unit_settings.bl_rna.properties["length_unit"].enum_items` retorna apenas `['DEFAULT']` antes de `system = 'METRIC'` ser atribuído, e que o `Principled BSDF` do Blender `5.2.1` expõe `'Base Color'`, `'Metallic'` e `'Roughness'` (com `'Specular IOR Level'` no lugar do antigo `'Specular'`).
4. **Orientação na captura OpenGL ortográfica:**
   - A chamada inicial `side_dir.to_track_quat("Z", "Z")` falhou com `Can't have the same axis for track and up`; o alinhamento foi corrigido determinística e exatamente com `Euler((math.pi / 2.0, 0.0, 0.0), "XYZ").to_quaternion()`.

---

## 8. Limitações da Integração Identificadas

- **Add-on desatualizado (v1.6 / protocolo 5):** Recursos auxiliares mais recentes do servidor MCP (`tripo`, `meshy`, `worldlabs`, `image`, `video`) constam como `not in this addon version`. Não afetam a modelagem procedural, controle de cena ou validação física/geométrica via `bpy`.
- **Dependência de GUI para MCP e para `screen.screenshot*`:** O add-on `BlenderMCP` não sobe em modo `--background`, e operadores que lêem o framebuffer da janela (`bpy.ops.screen.screenshot*`) exigem janela não minimizada no Windows; por outro lado, `bpy.ops.render.render`, `bpy.ops.render.opengl` e `look` funcionam de forma totalmente confiável mesmo com a janela minimizada.
- **Execução no main thread via timer:** Códigos executados por `execute_blender_code` rodam na sessão ao vivo do usuário; scripts devem evitar `bpy.ops` dependentes de contexto visual quando operações diretas em `bpy.data` e `bmesh` são mais determinísticas.

---

## 9. Evidências Visuais Disponíveis

- **Vista em perspectiva (EEVEE):** `D:\smartip\spikes\01-blender-integration\evidence-perspective.png`
- **Vista em perspectiva (Viewport OpenGL com grade e eixos):** `D:\smartip\spikes\01-blender-integration\evidence-viewport-perspective.png`
- **Vista lateral ortográfica (EEVEE):** `D:\smartip\spikes\01-blender-integration\evidence-side.png`
- **Vista lateral ortográfica (Viewport OpenGL com hierarquia de `Vehicle_Root`):** `D:\smartip\spikes\01-blender-integration\evidence-viewport-side.png`
- **Hierarquia no Outliner:** Captura raster do painel `OUTLINER` classificada como `BLOCKED` (janela GUI minimizada no Windows, `IsIconic = True`); estrutura completa validada programaticamente em `T10` e listada na Seção 4.

---

## 10. Conclusão

**Classificação: APROVADA.**

A integração entre o agente de desenvolvimento e o Blender `5.2.1 LTS` via MCP nativo comprovou plena viabilidade técnica para o projeto SmartTrip:

- **10/10 testes programáticos** (`T01`–`T10`) aprovados (`PASS`) com erro dimensional nulo (`0,000 m`, bem abaixo da tolerância de `0,001 m`).
- **Isolamento garantido:** a cena pré-existente `'Scene'` (`Cube`, `Light`, `Camera`) permaneceu intacta, enquanto `SmartTrip_SPK01` organizou todos os objetos nas 3 coleções exigidas.
- **Independência cinemática validada:** `Vehicle_Root` movimenta o conjunto veicular completo sem alterar o solo, e cada roda rotaciona em torno de seu próprio eixo `Y` centrado sem afetar a carroceria ou as demais rodas.
- **Persistência e reprodutibilidade comprovadas:** o arquivo `smarttrip-spk01.blend` reabriu com integridade total em sessão isolada (`--background`) e o script `smarttrip_spk01.py` reproduziu os 10/10 testes em execução `--factory-startup`.
- A única restrição observada na geração de evidências foi a impossibilidade técnica de capturar um screenshot raster do painel de UI `OUTLINER` sem desminimizar a janela do usuário no Windows (`BLOCKED`), condição prevista no critério *"se tecnicamente possível"* e compensada pela auditoria estrutural completa via `bpy` e `get_scene_info`.

*Encerrado o escopo do SPK-01. Nenhuma etapa subsequente (veículo definitivo, motor matemático ou aplicação web) foi iniciada, aguardando revisão técnica.*
