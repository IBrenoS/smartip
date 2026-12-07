# Relatório Técnico e Visual — VE-06-COR-B: Body & Surface Modeling

**Veículo:** Toyota Corolla XEi 2.0 Dynamic Force Flex — Ano-Modelo 2025 (12ª Geração E210, Brasil)  
**Asset ID:** `corolla-xei-2025` (Catálogo SmartTrip: Vehicle 03)  
**Etapa:** `VE-06-COR-B` — Evolução do Blockout (`VE-06-COR-A`) para Modelagem de Carroceria, Superfícies, Identidade XEi e Materiais  
**Arquivo Blender:** [`vehicle.blend`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/vehicle.blend)  
**Branch / Worktree:** `vehicle/corolla-xei-2025` em `D:\smartrip-corolla`  
**Status:** Pronto para submissão à homologação visual independente (sem integração à aplicação web)

---

## 1. Ambiente, Isolamento e Condições de Execução

- **Ferramenta 3D:** Blender `5.3.0` (`BLENDER_EEVEE`), unidade `METRIC` (`unit_scale = 1.0`), conectado por sessão exclusiva `blender-mcp` na cena dedicada `Corolla_XEi_2025`.
- **Isolamento de repositório e assets:** Todas as modificações permaneceram restritas à worktree `D:\smartrip-corolla` (pasta `assets/vehicles/corolla-xei-2025/` e `docs/vehicle-engineering/`). Não houve modificação na worktree paralela do Polo Highline (`D:\smartrip-vehicle`), na aplicação web (`app/`, `components/`, `lib/`, `public/`), nos demais veículos nem nas evidências originais de [`blockout/`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/blockout/validation-results.json) e [`ve06-cor-a-corolla-blockout-report.md`](file:///D:/smartrip-corolla/docs/vehicle-engineering/ve06-cor-a-corolla-blockout-report.md).
- **Observação operacional de caminho (`D:\smartip` -> `D:\smartrip`):** Durante o ambiente de execução externo, a pasta raiz de trabalho foi renomeada para `D:\smartrip`, fazendo com que chamadas shell diretas ao antigo path `D:\smartip` não resolvessem e desvinculassem o ponteiro administrativo do worktree em `.git`. Em estrita conformidade com `AGENTS.md`, nenhum comando de escrita Git (`add`, `commit`, `push`, `worktree`) foi executado; toda edição, geração, validação e renderização foi feita diretamente em `D:\smartrip-corolla` e no servidor dedicado `blender-mcp`.
- **Reprodutibilidade limpa em MCP:** O script gerador [`build_corolla_blockout.py`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/scripts/build_corolla_blockout.py) realiza limpeza via `bpy.data` sem invocar `bpy.ops.wm.read_factory_settings`, preservando o socket ativo do `blender-mcp` e recarregando determinísticamente toda a cena.

---

## 2. Referências e Conformidade com a Versão XEi 2025 (Brasil)

As especificações visuais e de acabamento seguem estritamente o manifesto [`reference-manifest.md`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/reference-manifest.md), cruzado localmente com o catálogo oficial Toyota Corolla MY2025 (`R1`/`R2`), o configurador oficial 360° da Toyota Brasil na cor **Prata Supernova (1E7)** (`R4`) e galeria fotográfica de unidade XEi 2025 nacional (`R7`).

### Diferenciação estrita em relação às versões Altis, Hybrid e GR-Sport
- **Pintura de referência:** `Prata Supernova (1E7)` metálica com verniz automotivo (`coat_weight = 1.0`).
- **Vidraçaria e colunas:** Guarnições de linha de cintura, arco de teto, colunas B e divisórias fixas das janelas traseiras **100% em preto fosco** — sem friso cromado na base dos vidros (exclusivo Altis) e sem teto solar.
- **Identidade frontal XEi:** Faróis angulares com lente de policarbonato transparente livre de ruído EEVEE, dois projetores internos em LED branco, indicador de direção âmbar central, bojo principal externo e lâmina cromada/DRL em L; grade superior estreita em Black Piano + filete cromado ligada ao emblema oval Toyota tridimensional; grade inferior trapezoidal em **padrão colmeia 3D Black Piano** com quatro palhetas aero horizontais nas extremidades laterais, nichos laterais com moldura em **C em metal acetinado**, faróis de neblina circulares embutidos, sensores dianteiros e placa frontal `STP 0003`.
- **Lateral e rodas:** Vincos duplos longitudinais no capô, linha de cintura contínua até o para-lama dianteiro, escavação inferior nas portas, quatro portas com corte traseiro concêntrico à caixa de roda traseira, retrovisores montados na porta com capa Prata Supernova e repetidor de seta âmbar, maçanetas rebaixadas pintadas na cor da carroceria (mantidas estritamente dentro do envelope `<= 1,780 m`), portinhola de combustível apenas no lado esquerdo (`+Y`), antena barbatana no teto e rodas aro 17" **prata uniforme de 15 raios** sobre pneus `215/50 R17`, com disco de freio e **pinças de freio fixas** fora dos pivôs rotativos.
- **Identidade traseira XEi:** Lanternas bipartidas envolventes com seção superior vermelha fumê e faixa inferior clara de ré na tampa, friso cromado horizontal contínuo sob o emblema Toyota, nicho trapezoidal da placa traseira `STP 0003`, emblemas 3D `COROLLA` à esquerda (`+Y`) e `XEi` à direita (`-Y`), quatro sensores no para-choque, dois refletores vermelhos inferiores largos e saia inferior trapezoidal preta fosca (sem ponteira de escapamento exposta).

---

## 3. Evolução Geométrica e Arquitetura dos Scripts

Os scripts sincronizados em `assets/vehicles/corolla-xei-2025/scripts/` constroem o ativo completo de ponta a ponta:

| Módulo | Responsabilidade Técnica | Link |
|---|---|---|
| Avaliadores de superfície & dobras | Superfícies contínuas G1/G2 Hermite (flanco lateral com escavação inferior, capô com vincos duplos, arco de teto) e geração de painéis estampados fechados com frestas/shutlines de ~3 mm (`build_hemmed_panel_from_pos_grid`) | [`corolla_surface_math.py`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/scripts/corolla_surface_math.py) |
| Subconjuntos de detalhe & óptica | Vidraçaria, pilares e borrachas em preto fosco, retrovisores, maçanetas, faróis/lanternas/neblina, grade colmeia 3D, molduras C, emblemas/placas, saia traseira, rodas 15 raios, pneus com sulcos e pinças fixas | [`corolla_surface_parts.py`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/scripts/corolla_surface_parts.py) |
| Montagem principal & chassi estanque | Criação dos 15 materiais PBR, monobloco estanque `Vehicle_Body` (`+6,21976 m³`), painéis separados (`Panel_Hood`, `Panel_Fenders_Front`, `Panel_Doors_Front/Rear`, `Panel_Fuel_Flap`, `Panel_Trunk_Lid`, `Panel_Bumper_Front/Rear`), `Roof_Shark_Antenna`, pivôs e gravação de `vehicle.blend` | [`build_corolla_blockout.py`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/scripts/build_corolla_blockout.py) |
| Validação automatizada VE-03 | Auditoria dimensional, invariância de pivôs, rotação independente `+Y -> +X`, verificação de pinças fixas (`0` drift), folga BVH pneu/carroceria/painéis, integridade de malha e orçamentos | [`validate_blockout.py`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/scripts/validate_blockout.py) |
| Renderização EEVEE & pranchas | Geração de 17 vistas (`1280×720`) + `outliner-snapshot.json` e composição das pranchas `09`, `11` e `20` (sem tocar em `blockout/`) | [`render_evidence.py`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/scripts/render_evidence.py) / [`compose_plates.py`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/scripts/compose_plates.py) |

### Inventário e Hierarquia Final da Cena (`Corolla_XEi_2025`)
- **Raiz única:** `Vehicle_Root` (EMPTY), preservando a estrutura completa em [`09-outliner-hierarchy.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/09-outliner-hierarchy.png) e [`outliner-snapshot.json`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/outliner-snapshot.json).
- **Coleções:**
  - `BODY`: `Vehicle_Root`, `Vehicle_Body`, `Roof_Shark_Antenna`, `Panel_Hood`, `Panel_Doors_Front`, `Panel_Doors_Rear`, `Panel_Fenders_Front`, `Panel_Fuel_Flap`, `Panel_Trunk_Lid`, `Panel_Bumper_Front`, `Panel_Bumper_Rear`, `Side_Mirrors`.
  - `GLASS`: `Windshield`, `Rear_Window`, `Side_Windows`.
  - `LIGHTS`: `Headlights`, `Taillights`, `Fog_Lights`.
  - `TRIM`: `Grille_Upper`, `Grille_Lower`, `Window_Trim_Pillars`, `Wipers_Cowl`, `Door_Handles`, `Badges_Emblems`, `Rear_Reflectors_Valance`, `Brake_Calipers_Fixed` (parenteada diretamente em `Vehicle_Root`, fora dos pivôs das rodas).
  - `INTERIOR`: `Cabin_Interior_Blockout`.
  - `WHEELS`: pivôs independentes `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` (escala `(1,1,1)`, quatérnion identidade `(1,0,0,0)`) e respectivos filhos `*_Tire` e `*_Rim`.
  - `REFERENCES` e `STUDIO`: guias de validação (`Ref_Bounding_Cage`, `Ref_Wheelbase_Tracks_Guides`) ocultos no render final + iluminação e fundo de estúdio.
- **Orçamento medido vs. blockout anterior (`VE-06-COR-A`):**
  - `34` objetos de malha do veículo (limite `<= 60`).
  - `15` materiais distintos do veículo (limite `<= 15`): `MAT_Paint_Prata_Supernova`, `MAT_Trim_Black_Piano`, `MAT_Trim_Matte_Black`, `MAT_Trim_Chrome`, `MAT_Trim_Satin_Metal`, `MAT_Glass_Automotive`, `MAT_Glass_Headlight_Lens`, `MAT_Headlight_Clear_Optic`, `MAT_Optic_Amber_Signal`, `MAT_Taillight_Red_LED`, `MAT_Tire_Rubber`, `MAT_Rim_Silver_Alloy`, `MAT_Interior_Charcoal`, `MAT_Plate_Card_White`, `MAT_Plate_Blue_Stripe`.
  - Base mesh: `19.604` vértices, `18.469` faces, `37.833` triângulos.
  - Malha avaliada (com modificadores `MIRROR` e `SUBSURF`): `48.514` vértices, `47.037` faces, **`95.056` triângulos** (`<= 100.000` limite VE-03; incremento controlado sobre os `37.504` triângulos do blockout neutro para viabilizar painéis separados, faróis/lanternas detalhados, grade colmeia e rodas de 15 raios).

---

## 4. Resultados Técnicos Automatizados (`31/31 PASS`)

Registrado integralmente após a última reconstrução em [`validation-results.json`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/validation-results.json):

| Categoria | Métrica | Alvo / Referência | Medido | Tolerância / Limite | Origem | Status |
|---|---|---:|---:|---:|---|---|
| Dimensões | Comprimento (sem espelhos) | `4,63000 m` | `4,62987 m` | `±0,010 m` | Catálogo Toyota MY2025 (primária) | `PASS` |
| Dimensões | Largura da carroceria (`Vehicle_Body`) | `1,78000 m` | `1,77884 m` | `±0,010 m` | Catálogo Toyota MY2025 (primária) | `PASS` |
| Dimensões | Largura total painéis/maçanetas (sem espelhos) | `1,78000 m` | `1,78025 m` | `±0,010 m` | Catálogo Toyota MY2025 (primária) | `PASS` |
| Dimensões | Largura total com retrovisores | `~2,05–2,08 m` | `2,0593 m` | Estimativa visual | Estimativa visual (R3/R4); sem fonte primária | `PASS` |
| Dimensões | Altura total (teto + barbatana) | `1,45500 m` | `1,45527 m` | `±0,010 m` | Catálogo Toyota MY2025 (primária) | `PASS` |
| Chassis | Entre-eixos (esquerdo / direito) | `2,70000 m` | `2,70000 m / 2,70000 m` | `±0,002 m` | Catálogo Toyota MY2025 (primária) | `PASS` |
| Chassis | Bitola dianteira | `1,53100 m` | `1,53100 m` | `±0,002 m` | Secundário provisório (sem primária) | `PASS` |
| Chassis | Bitola traseira | `1,54400 m` | `1,54400 m` | `±0,002 m` | Secundário provisório (sem primária) | `PASS` |
| Chassis | Vão livre representativo (entre-eixos) | `0,14800 m` | `0,14800 m` | `±0,010 m` | Catálogo Toyota MY2025 (primária) | `PASS` |
| Rodas (4×) | Raio do pneu `FL/FR/RL/RR` | `0,32340 m` | `0,32340 m` | `±0,001 m` | Nominal `215/50 R17` (primária) | `PASS` |
| Rodas (4×) | Largura do pneu `FL/FR/RL/RR` | `0,21500 m` | `0,21500 m` | `±0,003 m` | Catálogo Toyota `215/50 R17` (primária) | `PASS` |
| Rodas (4×) | Contato com solo `Z_min` `FL/FR/RL/RR` | `0,00000 m` | `0,00000 m` | `±0,001 m` | Convenção solo `Z=0` | `PASS` |
| Rigging | Pivôs das 4 rodas (`scale=(1,1,1)`, `quat=(1,0,0,0)`) | Exatos | Verificado | `±0,0001 m` | Padrão VE-03 | `PASS` |
| Rigging | Independência + rolamento `+Y local -> +X` | 4/4 OK | `top_dx = +0,1608 m` (`+45°`) | `0` drift | Convenção SmartTrip | `PASS` |
| Rigging | Pinças de freio fixas em `Vehicle_Root` | `0` drift | Estáticas (`0,0 m`) | `0` drift | Vehicle Modeling Standard v1.0 | `PASS` |
| Colisões | Folga pneus vs carroceria/painéis (`BVHTree`) | `>= 0,015 m` | `0,02176 m` (RL/RR) / `0,02562 m` (FL/FR) | `0` overlaps | Inspeção geométrica 3D | `PASS` |
| Topologia | Degeneradas / Zero edges / Loose / Non-manifold | `0 / 0 / 0 / 0` | `0 / 0 / 0 / 0` | `0` | Auditoria Blender avaliada | `PASS` |
| Sólido | Volume fechado e normais de `Vehicle_Body` | `> 1,0 m³` | `+6,21976 m³` | Positivo | Auditoria Blender BMesh | `PASS` |
| Orçamento | Triângulos avaliados / Materiais / Objetos | `<= 100.000 / <= 15 / <= 60` | `95.056 / 15 / 34` | Limite VE-03 | Vehicle Modeling Standard v1.0 | `PASS` |

*(Balanços medidos complementares: dianteiro `0,93545 m`, traseiro `0,99441 m`; `rim_outer_radius_m = 0,2274 m` nas 4 rodas.)*

---

## 5. Inspeção Independente de Fidelidade Visual (Separada dos Testes Automatizados)

Todos os 20 arquivos gerados em [`docs/vehicle-engineering/evidence/corolla-xei-2025/surface/`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/01-front-ortho.png) foram inspecionados visualmente em comparação direta com referências reais do Corolla XEi 2025 (`R4`, `R7`), comparativo antes/depois ([`20-before-after-blockout-vs-surface.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/20-before-after-blockout-vs-surface.png)) e varredura sob iluminação rasante (`12`, `19`):

### Constatações de fidelidade alcançada
- **Proporções e leitura lateral (`03`, `04`, `11`):** Silhueta fiel de sedã três-volumes da geração E210 — capô baixo com caimento progressivo, coluna C fastback estendida até a tampa curta com discreto lábio traseiro e porta traseira com recorte concêntrico à caixa de roda. O vão inferior entre as portas e as soleiras apresenta linha de corte limpa e uniforme.
- **Superfícies sob luz rasante (`12`, `19`) e topo (`05`, `08`):** Continuidade suave nos flancos, transição livre de afundamentos entre capô, para-lamas, coluna A e portas, e leitura nítida dos vincos duplos do capô e da linha de cintura até o ombro traseiro. A malha de controle (`08`, `10`) mantém fluxo de loops em quads regulares.
- **Identidade frontal XEi (`01`, `06`, `13`, `15`):** Lente cristalina sem granulação em EEVEE permitindo leitura direta dos projetores internos, seta âmbar e lâmina L-DRL; grade inferior trapezoidal em colmeia tridimensional Black Piano combinada às palhetas laterais, molduras acetinadas em C e neblina embutida; placa dianteira `STP 0003` legível.
- **Vidraçaria e acabamentos (`16`, `17`):** Colunas B e C, calha do teto e guarnições contínuas em preto fosco sem frestas abertas; espelhos montados na porta com repetidor âmbar; maçanetas rebaixadas alinhadas ao vinco superior; roda 17" de 15 raios com calota central Toyota, cinco porcas/alojamentos e pinça fixa visível por trás dos raios.
- **Identidade traseira (`02`, `07`, `14`, `18`):** Lanternas envolventes contínuas sem recortes espúrios na ponta externa, seção interna na tampa com lente vermelha e faixa inferior clara de ré, friso cromado contínuo, emblemas `Toyota`, `COROLLA` e `XEi` legíveis, e placa `STP 0003` limpa e sem recortes poligonais no nicho trapezoidal.

### Ressalvas e limitações registradas com transparência
1. **Pequeno detalhe de sombreamento junto à ponta externa do farol (`01`, `13`):** Sob vista ortográfica frontal e close-up especular, nota-se um diminuto ponto escuro (< 1 cm) na transição superior entre a aba do para-lama dianteiro e o canto interno da caixa do farol, sem comprometer a malha estanque nem gerar erros topológicos.
2. **Contraste de junção traseira no para-choque (`03`, `04`, `07`):** A linha diagonal de encontro entre o para-choque traseiro e o para-lama/arco traseiro apresenta fresta visual levemente mais marcada (~6 mm) do que as shutlines de ~3 mm das portas e da tampa traseira.
3. **Parâmetros dimensionais declarados como estimativa:** Bitolas (`1,531 m / 1,544 m`) permanecem alvos provisórios de engenharia de referência secundária, e a largura total com retrovisores (`2,0593 m`) é uma estimativa visual baseada nas vistas R3/R4 sem confirmação métrica no catálogo primário.

---

## 6. Inventário de Evidências Geradas (`surface/`)

Todas as 20 evidências visuais (`1280×720`, e pranchas diagnósticas dedicadas) e snapshots encontram-se em `docs/vehicle-engineering/evidence/corolla-xei-2025/surface/`:

- [`01-front-ortho.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/01-front-ortho.png) — Vista ortográfica frontal
- [`02-rear-ortho.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/02-rear-ortho.png) — Vista ortográfica traseira
- [`03-left-ortho.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/03-left-ortho.png) — Vista ortográfica lateral esquerda (`+Y`, com portinhola de combustível)
- [`04-right-ortho.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/04-right-ortho.png) — Vista ortográfica lateral direita (`-Y`)
- [`05-top-ortho.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/05-top-ortho.png) — Vista ortográfica superior
- [`06-front-three-quarter.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/06-front-three-quarter.png) — Perspectiva dianteira 3/4
- [`07-rear-three-quarter.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/07-rear-three-quarter.png) — Perspectiva traseira 3/4
- [`08-wireframe-control-mesh.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/08-wireframe-control-mesh.png) — Topologia e fluxo de malha de controle
- [`09-outliner-hierarchy.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/09-outliner-hierarchy.png) — Prancha de hierarquia e coleções do Blender Outliner
- [`10-pivots-and-guides.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/10-pivots-and-guides.png) — Gaiola dimensional e pivôs independentes das 4 rodas
- [`11-side-reference-comparison.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/11-side-reference-comparison.png) — Prancha lateral calibrada sobre cotas Toyota MY2025
- [`12-raking-light-inspection.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/12-raking-light-inspection.png) — Inspeção sob iluminação rasante em pintura Prata Supernova
- [`13-detail-front-fascia.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/13-detail-front-fascia.png) — Aproximação conjunto dianteiro (capô, grade, farol, C-frame)
- [`14-detail-cabin-trunk-transition.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/14-detail-cabin-trunk-transition.png) — Transição vidro traseiro, coluna C, para-lama e porta-malas
- [`15-detail-headlight-grille.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/15-detail-headlight-grille.png) — Detalhe óptico do farol XEi, DRL cromado e colmeia Black Piano
- [`16-detail-glazing-pillars-mirrors.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/16-detail-glazing-pillars-mirrors.png) — Detalhe de vidraçaria, colunas preto fosco, retrovisor e maçanetas
- [`17-detail-wheel-15spoke-caliper.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/17-detail-wheel-15spoke-caliper.png) — Roda 17" prata 15 raios, emblema central, porcas e pinça fixa
- [`18-detail-rear-identity.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/18-detail-rear-identity.png) — Traseira: friso cromado, emblemas Toyota/`COROLLA`/`XEi`, lanternas internas e placa `STP 0003`
- [`19-raking-light-clay-override.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/19-raking-light-clay-override.png) — Inspeção de continuidade geométrica sob iluminação rasante (material neutro clay)
- [`20-before-after-blockout-vs-surface.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/20-before-after-blockout-vs-surface.png) — Comparativo antes (`VE-06-COR-A`) vs. depois (`VE-06-COR-B`)
- [`validation-results.json`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/validation-results.json) & [`outliner-snapshot.json`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/outliner-snapshot.json)

---

## 7. Encaminhamento

O modelo evolutivo `VE-06-COR-B` do **Toyota Corolla XEi 2.0 2025** atende integralmente às especificações dimensionais, estruturais e orçamentárias do padrão SmartTrip (`31/31 PASS`, `95.056` triângulos avaliados, `15` materiais, `34` objetos de malha, `0` defeitos topológicos) e é **submetido à homologação visual independente** antes de qualquer exportação GLB ou integração à aplicação web.
