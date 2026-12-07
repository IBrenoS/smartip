# SmartTrip — VE-06-COR-A | Reference Board & Blockout Report
## Toyota Corolla XEi 2.0 Flex — MY2025 (Brasil)

**Data:** 2026-12-06  
**Identificador do Asset:** `corolla-xei-2025` (Vehicle 03 no catálogo SmartTrip)  
**Checkpoint:** `VE-06-COR-A` — *Reference Board & Blockout*  
**Estado:** Concluído para revisão/homologação independente (`27/27 PASS` na validação geométrica/rig)

---

## 1. Ambiente e Versão do Blender

| Componente | Valor Verificado |
|---|---|
| Aplicação 3D | `Blender 5.3.0` (`build date: 2026-11-10`, `hash: 02f0899d78e3`, release Windows) |
| Modo de Execução | Processos independentes em background (`blender.exe --background --python ...`) |
| Motor de Renderização (Evidências) | `BLENDER_EEVEE` (`1280 × 720`, `AgX` view transform) |
| Sistema de Unidades | `METRIC`, `Unit Scale = 1.0`, `length_unit = METERS` |
| Pós-processamento de Pranchas | Python do sistema + Pillow (`compose_plates.py`) sobre dados vivos do `.blend` |
| Worktree / Branch | `D:\smartip-corolla` / `vehicle/corolla-xei-2025` |

---

## 2. Estratégia de Isolamento

### 2.1 Isolamento Git e Árvores de Trabalho
- A worktree `D:\smartip-corolla` foi criada exclusivamente a partir da branch `main` no commit estável `a734491bb7dc034b7c0f1c0a40af2c3fe8c5fb94` (`docs(AGENTS.md): atualizar diretrizes de versionamento e restrições`), via:
  ```powershell
  git -C D:\smartip worktree add -b vehicle/corolla-xei-2025 D:\smartip-corolla main
  ```
- A branch `vehicle/polo-highline-2025` (`D:\smartip-vehicle`, commit `6dfeedc`) **não foi utilizada** como origem nem modificada.
- Os arquivos da aplicação em `app/`, `components/`, `lib/`, `public/`, motores científicos e contratos experimentais em `D:\smartip` foram integralmente preservados sem modificações.
- O padrão oficial `Vehicle Modeling Standard v1.0` foi incorporado em [docs/vehicle-engineering/vehicle-modeling-standard-v1.md](vehicle-modeling-standard-v1.md) preservando seu conteúdo técnico e identificação de aprovado.

### 2.2 Isolamento Blender e MCP
- Na inspeção inicial de processos do sistema, verificou-se instância ativa do `blender` (PID `10652`) e processos `blender-mcp` utilizados simultaneamente pela frente do Polo.
- Como a integração MCP (`mcp/blender`) conecta-se a uma única sessão viva sem seleção de instância/porta, **nenhuma chamada MCP do Blender foi executada** para evitar interferência com o trabalho do outro agente.
- Toda a modelagem, validação dimensional/topológica e renderização de evidências do Corolla foi executada em processos isolados `blender.exe --background --python ...`, salvando exclusivamente em `D:\smartip-corolla\assets\vehicles\corolla-xei-2025\`.
- Não foram feitas atualizações automáticas de Blender, plugins ou integrações.

---

## 3. Referências Utilizadas

O levantamento completo, autoria, datas de consulta, uso permitido e limitações estão registrados em [reference-manifest.md](../../assets/vehicles/corolla-xei-2025/reference-manifest.md). Síntese das fontes efetivamente consultadas em `2026-12-06`:

- **R1 — Catálogo oficial Toyota Corolla 2025 (PDF, p. 1–4):** `https://media.toyota.com.br/3323246f-2196-4358-9a12-2c9b95a83dbf.pdf#page=4`. Fonte primária para comprimento (`4.630 mm`), largura (`1.780 mm`), altura (`1.455 mm`), entre-eixos (`2.700 mm`), vão livre (`148 mm`), pneus (`215/50 R17`), rodas (`17" liga leve na cor prata`), porta-malas (`470 L`), cor prevista `Prata Supernova (1E7)` e massa em ordem de marcha da coluna XEi (`1.415 kg`). *Nota:* fotos de capa/p. 2–3 retratam o Altis Hybrid (com teto solar e rodas bicolor) — não misturadas na XEi.
- **R2 — Ficha Toyota por versões — XEi 2.0L (PDF, p. 5–6):** `https://media.toyota.com.br/4181e29c-a072-4789-87fb-92d3f1004781.pdf#page=6`. Confirmou grade inferior dianteira em *Black Piano*, retrovisores externos na cor do carro com pisca integrado, faróis halógenos com DRL, neblinas dianteiros de LED, lanternas traseiras LED e ausência de teto solar na XEi.
- **R3 — Quatro Rodas — Linha Corolla 2025:** `https://quatrorodas.abril.com.br/noticias/toyota-corolla-2025-como-ficam-os-precos-e-versoes-do-seda/` (Lucas Parente; fotos Fernando Pires / Quatro Rodas e Divulgação). Utilizada a foto específica da **XEi** (traseira 3/4 com rodas prata 15 raios e emblema `XEi`) e a frontal da grade colmeia 2024/2025 (descartando Altis 2023 e GR-Sport 2025).
- **R4 — Página oficial Toyota Brasil (Visualizador 360° e Galeria Exterior — seleção XEi):** `https://www.toyota.com.br/modelos/corolla`. Embora exiba atualmente o catálogo 2026, a carroceria e o pacote exterior da XEi combustão mantêm o facelift MY2024/2025; forneceu vista lateral completa, frontal, 3/4 dianteiro e 3/4 traseiro da XEi com rodas prata de 15 raios.
- **R5 — Salim Motors (`4797463`):** `https://www.salimmotors.com.br/Veiculo/corolla-2.0-corolla-xei-flex-16v-aut.-2025/4797463/detalhes`. Retornou HTTP 200 com `<body></body>` vazio; indisponível para coleta visual e substituída por R3, R4 e R7.
- **R6 — Ficha Completa (`corolla-xei-2-0-2025`):** `https://www.fichacompleta.com.br/carros/toyota/corolla-xei-2-0-2025`. Carregou via navegador (sem fotos; HTTP 403 em `curl` direto); corroboração secundária textual.
- **R7 — Motor1 Brasil (Galeria Corolla XEi 2024 em concessionária, 27 fotos):** `https://motor1.uol.com.br/photos/864876/toyota-corolla-2024---concessionaria/`. Corroboração fotográfica real de faróis, grade colmeia, moldura dos neblinas, rodas prata 15 raios e recesso traseiro de placa.
- **R8 — Fontes secundárias dimensionais (Automoli E210, Meu Próximo Veículo, Carros na Web):** Bitolas `1.531 mm` (diant.) e `1.544 mm` (tras.) registradas como **alvos provisórios de engenharia sem confirmação primária**, e referência cruzada de balanços E210 (`935 mm` / `995 mm`).

Nenhuma imagem gerada por IA foi utilizada; nenhuma foto ou PDF de terceiros foi redistribuído no repositório.

---

## 4. Arquivos Criados

- [vehicle.blend](../../assets/vehicles/corolla-xei-2025/vehicle.blend) — Cena editável do blockout no Blender 5.3.0.
- [reference-manifest.md](../../assets/vehicles/corolla-xei-2025/reference-manifest.md) — Reference Board e rastreabilidade de fontes.
- [build_corolla_blockout.py](../../assets/vehicles/corolla-xei-2025/scripts/build_corolla_blockout.py) — Script determinístico de construção procedural (`bpy` / `bmesh`).
- [validate_blockout.py](../../assets/vehicles/corolla-xei-2025/scripts/validate_blockout.py) — Script de auditoria dimensional, rig, BVH e malha em coordenadas de mundo avaliadas.
- [render_evidence.py](../../assets/vehicles/corolla-xei-2025/scripts/render_evidence.py) — Script Blender de renderização das vistas ortográficas, 3/4, wireframe, pivôs, luz rasante e detalhes.
- [compose_plates.py](../../assets/vehicles/corolla-xei-2025/scripts/compose_plates.py) — Compositor Pillow das pranchas de Outliner (`09`) e comparação lateral (`11`).
- [vehicle-modeling-standard-v1.md](vehicle-modeling-standard-v1.md) — Padrão VE-03 v1.0 incorporado à árvore documental.
- [ve06-cor-a-corolla-blockout-report.md](ve06-cor-a-corolla-blockout-report.md) — Este relatório de entrega.
- Evidências em [docs/vehicle-engineering/evidence/corolla-xei-2025/blockout/](evidence/corolla-xei-2025/blockout/): 14 arquivos PNG + [validation-results.json](evidence/corolla-xei-2025/blockout/validation-results.json) e [outliner-snapshot.json](evidence/corolla-xei-2025/blockout/outliner-snapshot.json).

---

## 5. Estratégia de Construção

1. **Convenções e Estrutura de Cena:** Sistema métrico (`scale_length = 1.0`), frente `+X`, vertical `+Z`, esquerda `+Y`, direita `−Y`, solo `Z = 0`, origem horizontal no ponto médio entre os eixos (`X = +1,350 m` dianteiro e `X = −1,350 m` traseiro). Raiz única `Vehicle_Root` e oito coleções: `BODY`, `GLASS`, `LIGHTS`, `TRIM`, `INTERIOR`, `WHEELS`, `REFERENCES`, `STUDIO`.
2. **Malha de Controle Planejada por Zonas (`Vehicle_Body`):** Em vez de depender de uma extrusão longitudinal única com subdivisão global, a meia-casca (`Y >= 0`, com modificadores preservados `Mirror_Y` e `Subsurf` nível 2) foi estruturada por zonas integradas:
   - **Caixas de roda dedicadas:** Anéis circulares de 16 segmentos (`R = 0,390 m`) concêntricos aos eixos, conectados em quads aos para-lamas/laterais e fechados internamente com abas e caixas de roda escuras até o assoalho;
   - **Portas e laterais:** Colunas verticais alinhadas às costuras previstas das 4 portas, linha de cintura em cunha ascendente, vinco inferior junto à soleira, 4 maçanetas em `Side_Sills_Diffuser` e retrovisores montados na porta dianteira preservando o vidro-vigia triangular junto à coluna A;
   - **Capô e dianteira:** Capô alongado com vincos longitudinais suaves e separação dos para-lamas; alojamentos rebaixados para os faróis estreitos angulares (`Headlights`); grade superior horizontal estreita com barra em asa e emblema central (`Grille_Upper`); grande grade inferior trapezoidal em colmeia simplificada flanqueada por bochechas em "C", frisos angulares, faróis de neblina (`Fog_Lights`) e região reservada de placa dianteira (`Grille_Lower`);
   - **Estufa e traseira 3 volumes:** Teto arqueado em 5 estações, para-brisa inclinado (`Windshield`), coluna B inclinada e coluna C com recorte triangular ascendente (`Side_Windows`, `Window_Trim_Pillars`), vidro traseiro (`Rear_Window`) descendo até uma tampa de porta-malas horizontal destacada com borda traseira elevada, lanternas bipartidas horizontais envolvendo os cantos (`Taillights`) unidas por barra horizontal sob o emblema traseiro, região reservada para placa no recesso do porta-malas e para-choque com difusor inferior e refletores nos cantos.
   - **Assoalho fechado:** Plano inferior entre os eixos em `Z = 0,148 m`, fechando uma malha estanque com `0` arestas de borda e `0` arestas non-manifold.
3. **Conjuntos R17 (`215/50 R17`):** Quatro pivôs independentes `Wheel_FL/FR/RL/RR` com pneus revolucionados de 64 segmentos (`r = 0,32340 m`, `w = 0,215 m`, tangentes a `Z = 0`) e aros simplificados de 15 raios no padrão XEi com flange exterior `R = 0,2274 m` (`D = 454,8 mm`) superior ao diâmetro nominal de assentamento `17"` (`431,8 mm`).
4. **Inspeção Neutra:** Materiais *Principled BSDF* em tons de cinza neutro fosco/acetinado (`MAT_Inspection_Clay_*`), sem pintura metálica final, sem emissão para esconder defeitos e sem texto nas regiões reservadas de placa.

---

## 6. Inventário Geométrico

Medições extraídas de [validation-results.json](evidence/corolla-xei-2025/blockout/validation-results.json) (excluindo `REFERENCES` e `STUDIO`):

| Objeto | Coleção | Modificadores | Base (V / F / Tri) | Avaliada (V / F / Tri) | Non-Manifold / Degen. |
|---|---|---|---:|---:|---:|
| `Vehicle_Body` | `BODY` | `MIRROR`, `SUBSURF` | 336 / 339 / 631 | 10.474 / 10.472 / 20.944 | `0 / 0` |
| `Side_Mirrors` | `BODY` | `MIRROR`, `SUBSURF` | 20 / 16 / 32 | 520 / 512 / 1.024 | `0 / 0` |
| `Windshield` | `GLASS` | `MIRROR`, `SUBSURF` | 12 / 6 / 12 | 225 / 192 / 384 | `0 / 0` |
| `Rear_Window` | `GLASS` | `MIRROR`, `SUBSURF` | 12 / 6 / 12 | 225 / 192 / 384 | `0 / 0` |
| `Side_Windows` | `GLASS` | `MIRROR`, `SUBSURF` | 21 / 12 / 24 | 450 / 384 / 768 | `0 / 0` |
| `Headlights` | `LIGHTS` | `MIRROR`, `SUBSURF` | 16 / 14 / 28 | 116 / 112 / 224 | `0 / 0` |
| `Taillights` | `LIGHTS` | `MIRROR`, `SUBSURF` | 20 / 17 / 36 | 144 / 140 / 280 | `0 / 0` |
| `Fog_Lights` | `LIGHTS` | `MIRROR` | 36 / 20 / 68 | 72 / 40 / 136 | `0 / 0` |
| `Grille_Upper` | `TRIM` | `SUBSURF` | 70 / 106 / 132 | 348 / 344 / 688 | `0 / 0` |
| `Grille_Lower` | `TRIM` | `MIRROR` | 88 / 62 / 124 | 152 / 124 / 248 | `0 / 0` |
| `Window_Trim_Pillars` | `TRIM` | `MIRROR` | 76 / 64 / 128 | 144 / 128 / 256 | `0 / 0` |
| `Side_Sills_Diffuser` | `TRIM` | `SUBSURF` | 90 / 116 / 152 | 398 / 384 / 768 | `0 / 0` |
| `Cabin_Interior_Blockout` | `INTERIOR` | `—` | 112 / 76 / 184 | 112 / 76 / 184 | `0 / 0` |
| `Wheel_FL_Tire` / `FR` / `RL` / `RR` (cada) | `WHEELS` | `—` | 640 / 640 / 1.280 | 640 / 640 / 1.280 | `0 / 0` |
| `Wheel_FL_Rim` / `FR` / `RL` / `RR` (cada) | `WHEELS` | `—` | 808 / 690 / 1.524 | 808 / 690 / 1.524 | `0 / 0` |
| **Total Veicular (21 malhas)** | **6 coleções** | **Preservados** | **6.701 / 6.174 / 12.779** | **19.172 / 18.420 / 37.504** | **`0 / 0`** |

- Volume assinado fechado de `Vehicle_Body`: `6,56422 m³` (normais externas consistentes).
- Orçamento final do padrão: `<= 100.000` triângulos; o blockout consome `37.504` triângulos avaliados, preservando `62.496` triângulos de margem para o detalhamento posterior.

---

## 7. Matriz Dimensional (Geometria Avaliada em Coordenadas de Mundo)

| Grandeza | Alvo | Medido | Desvio | Tolerância | Origem do Alvo | Status |
|---|---:|---:|---:|---:|---|---|
| Comprimento total (sem espelhos) | `4,630 m` | `4,62852 m` | `−0,00149 m` | `±0,010 m` | Catálogo oficial Toyota MY2025 (R1, primária) | **PASS** |
| Largura da carroceria (`Vehicle_Body`) | `1,780 m` | `1,77842 m` | `−0,00158 m` | `±0,010 m` | Catálogo oficial Toyota MY2025 (R1, primária) | **PASS** |
| Largura total com retrovisores | `Estimativa ~2,05–2,08 m` | `2,05739 m` | `—` | Não oficial | Estimativa geométrica visual (R3/R4); sem fonte primária | **PASS** |
| Altura total | `1,455 m` | `1,45521 m` | `+0,00021 m` | `±0,010 m` | Catálogo oficial Toyota MY2025 (R1, primária) | **PASS** |
| Entre-eixos (esquerdo / direito) | `2,700 m` | `2,70000 m` | `0,00000 m` | `±0,002 m` | Catálogo oficial Toyota MY2025 (R1, primária) | **PASS** |
| Bitola dianteira | `1,531 m` | `1,53100 m` | `0,00000 m` | `±0,002 m` | Alvo provisório secundário (R8, sem confirmação primária) | **PASS** |
| Bitola traseira | `1,544 m` | `1,54400 m` | `0,00000 m` | `±0,002 m` | Alvo provisório secundário (R8, sem confirmação primária) | **PASS** |
| Vão livre representativo (entre eixos) | `0,148 m` | `0,14800 m` | `0,00000 m` | `±0,010 m` | Catálogo oficial Toyota MY2025 (R1, primária) | **PASS** |
| Raio dos 4 pneus (`FL/FR/RL/RR`) | `0,32340 m` | `0,32340 m` | `0,00000 m` | `±0,001 m` | Cálculo nominal `215/50 R17` (R1, primária) | **PASS** |
| Largura dos 4 pneus (`FL/FR/RL/RR`) | `0,215 m` | `0,21500 m` | `0,00000 m` | `±0,003 m` | Catálogo oficial Toyota `215/50 R17` (R1, primária) | **PASS** |
| Contato com o solo `Z_min` (4 pneus) | `0,000 m` | `0,00000 m` | `0,00000 m` | `±0,001 m` | Convenção geométrica solo `Z = 0` | **PASS** |
| Balanço dianteiro (medido) | `~0,935 m` *(aprox.)* | `0,93370 m` | `—` | Documentado | Aproximação visual R4 (~48,4% de `1,930 m`) / R8 | **Info** |
| Balanço traseiro (medido) | `~0,995 m` *(aprox.)* | `0,99482 m` | `—` | Documentado | Aproximação visual R4 (~51,6% de `1,930 m`) / R8 | **Info** |

- **Total da suíte de validação:** `27/27 PASS`, `0 FAIL`, `0 BLOCKED`.

---

## 8. Auditoria dos Pivôs e Independência das Rodas

| Pivô | Posição Medida Blender `(X, Y, Z)` m | Escala | Quat. Repouso `(w, x, y, z)` | Folga Pneu→Body (`BVHTree`) | Overlaps | Rotação `+45°` em `+Y` local |
|---|---|---|---|---:|---:|---|
| `Wheel_FL` | `(1,3500; 0,7655; 0,3234)` | `(1, 1, 1)` | `(1, 0, 0, 0)` | `0,01861 m` | `0` | Independente, drift `0,0 m`, topo `+0,1608 m` em `+X` |
| `Wheel_FR` | `(1,3500; −0,7655; 0,3234)` | `(1, 1, 1)` | `(1, 0, 0, 0)` | `0,01861 m` | `0` | Independente, drift `0,0 m`, topo `+0,1608 m` em `+X` |
| `Wheel_RL` | `(−1,3500; 0,7720; 0,3234)` | `(1, 1, 1)` | `(1, 0, 0, 0)` | `0,02010 m` | `0` | Independente, drift `0,0 m`, topo `+0,1608 m` em `+X` |
| `Wheel_RR` | `(−1,3500; −0,7720; 0,3234)` | `(1, 1, 1)` | `(1, 0, 0, 0)` | `0,02010 m` | `0` | Independente, drift `0,0 m`, topo `+0,1608 m` em `+X` |

- `Vehicle_Root`: localizado em `(0,0000; 0,0000; 0,0000)`, escala `(1, 1, 1)`, quaternion `(1, 0, 0, 0)`, sem escala negativa residual em nenhum nó ou malha filha.
- `Cabin_Interior_Blockout`: `0` sobreposições BVH com `Vehicle_Body` (`dist. min = 0,00500 m`). Subconjuntos encaixados (`Headlights`, `Taillights`, `Fog_Lights`, `Grille_Upper`, `Grille_Lower`, `Window_Trim_Pillars`, `Side_Sills_Diffuser`, `Side_Mirrors`, `Windshield`, `Side_Windows`) assentam em seus respectivos alojamentos rebaixados com penetração controlada de montagem (`0,1–1,1 mm`), enquanto `Rear_Window` apresenta `0` sobreposições (`0,00099 m`).

---

## 9. Evidências Produzidas

Todas as 14 capturas reais geradas no Blender 5.3.0 / Pillow estão armazenadas em [docs/vehicle-engineering/evidence/corolla-xei-2025/blockout/](evidence/corolla-xei-2025/blockout/):

1. [01-front-ortho.png](evidence/corolla-xei-2025/blockout/01-front-ortho.png) — Vista frontal ortográfica.
2. [02-rear-ortho.png](evidence/corolla-xei-2025/blockout/02-rear-ortho.png) — Vista traseira ortográfica.
3. [03-left-ortho.png](evidence/corolla-xei-2025/blockout/03-left-ortho.png) — Vista lateral esquerda ortográfica (`+Y`).
4. [04-right-ortho.png](evidence/corolla-xei-2025/blockout/04-right-ortho.png) — Vista lateral direita ortográfica (`−Y`).
5. [05-top-ortho.png](evidence/corolla-xei-2025/blockout/05-top-ortho.png) — Vista superior ortográfica.
6. [06-front-three-quarter.png](evidence/corolla-xei-2025/blockout/06-front-three-quarter.png) — Perspectiva dianteira em três quartos.
7. [07-rear-three-quarter.png](evidence/corolla-xei-2025/blockout/07-rear-three-quarter.png) — Perspectiva traseira em três quartos.
8. [08-wireframe-control-mesh.png](evidence/corolla-xei-2025/blockout/08-wireframe-control-mesh.png) — Wireframe da malha de controle editável (pré-Subsurf).
9. [09-outliner-hierarchy.png](evidence/corolla-xei-2025/blockout/09-outliner-hierarchy.png) — Outliner e árvore completa de coleções/rig extraídos da cena viva.
10. [10-pivots-and-guides.png](evidence/corolla-xei-2025/blockout/10-pivots-and-guides.png) — Vista transparente dos quatro pivôs (`FL/FR/RL/RR`), `Vehicle_Root`, gaiola dimensional `4,630 × 1,780 × 1,455 m`, entre-eixos, bitolas e vão livre.
11. [11-side-reference-comparison.png](evidence/corolla-xei-2025/blockout/11-side-reference-comparison.png) — Comparação lateral calibrada com referências permitidas (sem redistribuição de fotos protegidas).
12. [12-raking-light-inspection.png](evidence/corolla-xei-2025/blockout/12-raking-light-inspection.png) — Inspeção preliminar das superfícies sob iluminação rasante.
13. [13-detail-front-fascia.png](evidence/corolla-xei-2025/blockout/13-detail-front-fascia.png) — Aproximação da dianteira (capô, faróis, grade superior/inferior trapezoidal, nichos de neblina e placa).
14. [14-detail-cabin-trunk-transition.png](evidence/corolla-xei-2025/blockout/14-detail-cabin-trunk-transition.png) — Aproximação da transição coluna C / vidro traseiro / porta-malas e lanternas.

---

## 10. Aproximações Declaradas

- **Distribuição de balanços:** Somente a soma `1,930 m` (`4,630 − 2,700`) decorre diretamente do catálogo primário R1; a divisão `~0,935 m` dianteiro (`0,9337 m` medido) / `~0,995 m` traseiro (`0,9948 m` medido) é uma aproximação proporcional documentada a partir do visualizador oficial XEi R4 e fontes E210 R8.
- **Largura com retrovisores:** Não confirmada por documento primário Toyota Brasil do MY2025; estimada visualmente a partir de R3/R4 (`2,0574 m` medidos na geometria modelada).
- **Bitolas (`1,531 m` / `1,544 m`):** Referências secundárias (R8), mantidas como alvos provisórios de engenharia até confirmação primária oficial.
- **Vista superior em planta:** Não foi obtido blueprint ortográfico superior oficial; o afunilamento longitudinal e o *tumblehome* da cabine foram aproximados a partir das vistas frontais, laterais e 3/4 de R3/R4/R7.

---

## 11. Limitações Conhecidas

- Trata-se de **blockout estrutural em cinza neutro**: ainda não contém recortes finais de portas/capô/tampa, conjunto óptico interno definitivo (projetor halógeno/DRL/refletores LED internos), pinças/discos detalhados, antena/limpadores/portinhola de combustível, interior detalhado, pintura metálica `Prata Supernova (1E7)` ou placa demonstrativa `STP 0003`.
- A placa comparativa lateral [11-side-reference-comparison.png](evidence/corolla-xei-2025/blockout/11-side-reference-comparison.png) confronta o render ortográfico contra cotas e marcos calibrados das referências sem incorporar fotografias de terceiros no repositório versionado (a sobreposição visual direta sobre a captura de R4 foi executada localmente apenas para conferência de silhueta).
- As peças encaixadas (`LIGHTS`, `TRIM`, `GLASS`) apresentam pequenas interseções intencionais de assentamento (`< 1,2 mm`) em seus alojamentos rebaixados na carroceria, sem z-fighting visível nos renders.
- Não há exportação GLB, alteração de contrato ativo nem integração web nesta etapa.

---

## 12. Pendências para Próximos Checkpoints

1. Homologação independente do gate `VE-06-COR-A` (*Reference Board & Blockout*).
2. Confirmação primária eventual das bitolas (`1,531 / 1,544 m`) e da largura com retrovisores junto ao manual do proprietário Toyota Corolla MY2025 brasileiro, caso disponibilizado.
3. Avanço posterior para *Body & Surface Modeling* (refinamento de superfícies classe-A, vincos finos, recortes de painéis e caixas de roda), seguido por detalhamento óptico/rodas 15 raios e aplicação dos materiais `Prata Supernova (1E7)` e placa `STP 0003`.

---

## 13. Situação Final do Git

- **Repositório principal (`D:\smartip`):** Intacto na branch `main` (commit base `a734491bb7dc034b7c0f1c0a40af2c3fe8c5fb94`; alterações locais não relacionadas da frente DE preservadas sem modificação).
- **Worktree do Polo (`D:\smartip-vehicle`):** Intacta e não acessada para escrita.
- **Worktree do Corolla (`D:\smartip-corolla`):** Branch `vehicle/corolla-xei-2025`, contendo exclusivamente os artefatos deste checkpoint, preparados para commit local único (`feat(vehicle): construir blockout do Corolla XEi 2025`) sem `push`, `merge`, `rebase` ou integração com a `main`.
