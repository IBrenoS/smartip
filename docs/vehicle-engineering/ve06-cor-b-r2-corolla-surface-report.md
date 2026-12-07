# Relatório Técnico e Visual — VE-04B-R2: Refinamento de Superfícies, Vidraçaria e Acabamento

**Veículo:** Toyota Corolla XEi 2.0 Dynamic Force Flex — Ano-Modelo 2025 (12ª Geração E210, Brasil)  
**Asset ID:** `corolla-xei-2025` (Catálogo SmartTrip: Vehicle 03)  
**Etapa:** `VE-04B-R2` — Refinamento Visual pós-auditoria de `VE-06-COR-B` (`R1`)  
**Arquivo Blender:** [`vehicle.blend`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/vehicle.blend)  
**Branch / Worktree:** `vehicle/corolla-xei-2025` em `D:\smartrip-corolla`  
**Status:** Pronto para nova submissão à homologação visual independente (sem integração à aplicação web)

---

## 1. Ambiente, Isolamento e Resoluções Explícitas de Escopo

- **Ferramenta 3D:** Blender `5.3.0` (`BLENDER_EEVEE`), sistema `METRIC` (`unit_scale = 1.0`), conectado em sessão dedicada `blender-mcp` sobre a cena `Corolla_XEi_2025`.
- **Resolução explícita de ambiguidades do pedido (confirmada pelo usuário):**
  1. **Identidade estrita Toyota Corolla XEi MY2025:** O pedido original mencionou referências residuais de template alheias ao modelo (*"rodas diamantadas da versão Highline 2025"* e *"spoiler superior"*). Conforme confirmação explícita do usuário, foi preservada **100% da identidade autêntica do Corolla XEi 2.0 2025 brasileiro**: manutenção e refinamento das **rodas aro 17" em alumínio prata uniforme de 15 raios** sobre pneus `215/50 R17` e preservação exclusiva do discreto lábio traseiro (*ducktail lip*) integrado à tampa do porta-malas — sem rodas diamantadas de Polo Highline/Corolla Altis e sem aerofólio superior de teto.
  2. **Preservação histórica integral (`VE-06-COR-A` e `VE-06-COR-B`):** Todos os entregáveis de R2 foram gravados em [`docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/validation-results.json) e neste relatório `ve06-cor-b-r2-corolla-surface-report.md`, preservando intactos os arquivos de [`blockout/`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/blockout/validation-results.json) e [`surface/`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/validation-results.json) (`R1`), além da geração de pranchas comparativas idênticas Antes (`R1`) × Depois (`R2`) em `20` e `21`.
- **Isolamento de ambiente e restrições operacionais:**
  - Nenhuma alteração foi feita em `app/`, `components/`, `lib/`, `public/`, na worktree do Polo (`D:\smartrip-vehicle`) ou no catálogo de outros veículos.
  - Nota operacional já presente desde o estágio anterior: a pasta raiz externa foi renomeada para `D:\smartrip`, fazendo chamadas shell em `D:\smartip` não resolverem e invalidarem comandos Git diretos na raiz; em conformidade com `AGENTS.md`, nenhum comando de escrita Git foi executado e todo o ciclo de reconstrução, validação VE-03, renderização e composição de pranchas foi executado diretamente via `blender-mcp` e subprocesso Python no diretório `D:\smartrip-corolla`.

---

## 2. Correções Estruturais e Visuais Implementadas (`R1 -> R2`)

As auditorias sobre [`surface/`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface/validation-results.json) apontavam principalmente tubos de acabamento sobressaindo fora da vidraçaria, colunas A/C e trilho de teto descontínuos, vidros excessivamente espelhados em EEVEE, fenda no topo do nariz dianteiro, perfuração de canto no farol/para-lama, fresta diagonal no para-choque traseiro, cavidade ao redor das lanternas internas da tampa e recorte leve no emblema `XEi`.

### 2.1 Vidraçaria e Estrutura da Cabine (Prioridade Máxima)
- **Material dielétrico automotivo realista (`MAT_Glass_Automotive`):** Eliminado o reflexo metálico de espelho ajustando parâmetros para vidro laminado/temperado escurecido (`alpha = 0.72`, `transmission = 0.0`, `metallic = 0.0`, `roughness = 0.06`, `specular_ior = 0.34`, `coat_weight = 0.08`, EEVEE `BLENDED`), revelando discretamente a silhueta interna (`Cabin_Interior_Blockout`) sem ruído granulado EEVEE.
- **Colunas A e C pintadas na cor da carroceria + canaleta de teto embutida (`Vehicle_Body`, Seção E):**
  - Expansão de `roof_grid` para **7 estações** longitudinais acompanhando a curvatura contínua do teto.
  - Construção da casca externa pintada em `Prata Supernova` nas colunas A (`a_bot_out -> a_mid_out -> a_up_out -> roof_grid[0][3]` com borda traseira rolada `a_mid_ret / a_up_ret`) e colunas C (*sail* contínuo até o ombro traseiro `r_belt_cp_in`), com nichos/rebaixos escuros (`-10` a `-18 mm`) para encaixe rente do para-brisa, vigia traseiro e trilho superior DLO (`sw_rail`).
- **Vidros contínuos com borda cerâmica integrada (`Windshield`, `Rear_Window`, `Side_Windows`):**
  - Malha lateral densificada (`12` estações × `3` faixas verticais com `subsurf=1`) incluindo faixa preta cerâmica coplanar (*frit*) contornando topo do DLO, ponta da coluna A e cunha traseira da coluna C (*Hoffmeister wedge*), eliminando a peça separada protuberante em caixa na coluna C vista em R1.
- **Substituição completa de tubos soltos por guarnições e divisórias rentes (`Window_Trim_Pillars`):**
  - Remoção definitiva dos tubos externos salientes do teto (*drip rails*), cordões grossos `ws_seal`/`rw_seal` e cunha saliente da coluna C.
  - Aplicação de coluna B curva de 5 estações rente à superfície do vidro, barra divisória fina na vigia da porta traseira e triângulo dianteiro junto ao retrovisor, além de guarnições inferiores e superiores de perfil baixo assentadas dentro da canaleta DLO e vedação traseira do capô/cowl.

### 2.2 Conjunto Dianteiro (Identidade XEi 2025)
- **Eliminação do degrau no topo do nariz (`Panel_Bumper_Front` × `Grille_Upper`):** Abertura do encaixe Row `0..1` em Black Piano no topo do para-choque dianteiro para receber a grade superior e os frisos cromados em asa rentes ao emblema central Toyota, eliminando as barras sobrepostas vistas em R1 (`05`, `01`).
- **Refino óptico e eliminação de perfuração no para-lama (`Headlights` × `Vehicle_Body` × `Panel_Fenders_Front`):** Reposicionamento da ponta externa de `Headlights`, redimensionamento/rebaixamento do projetor externo e do bulbo interno para permanecerem estritamente dentro do volume da lente transparente, e rebaixamento da borda frontal interna de `hood_bay` / `f_surr[10..13]` em `Vehicle_Body` — eliminando completamente o bolsão preto e o ponto escuro acima do farol direito visíveis anteriormente em `01`, `06` e `13`.
- **Grades e C-frames (`Grille_Lower`, `Fog_Lights`):** Acomodação rebaixada das molduras acetinadas em **C**, faróis de neblina circulares, palhetas laterais horizontais, colmeia 3D em Black Piano e placa dianteira `STP 0003`.

### 2.3 Conjunto Traseiro (Lanternas Bipartidas, Tampa e Emblemas)
- **Eliminação da fresta diagonal no para-choque traseiro (`Vehicle_Body` × `Panel_Bumper_Rear`):** Extensão da área pintada em `r_surr` (`k = 2..15`) até a costura do arco traseiro e elevação da borda de encontro de `Panel_Bumper_Rear`, fechando a fenda diagonal escura visível nas laterais R1 (`03`, `04`, `07`).
- **Lanternas internas rentes sem cavidades escuras (`Taillights`):** Reconstrução das lanternas da tampa com 5 estações seguindo exatamente a curvatura de `Panel_Trunk_Lid`, com bloco superior vermelho fumê e faixa inferior clara/prata de ré perfeitamente assentados sob o friso cromado horizontal contínuo.
- **Legibilidade do emblema `XEi` e tampa com lábio integrado (`Badges_Emblems`, `Panel_Trunk_Lid`):** Deslocamento da plaqueta e letras `XEi` `-5 mm` para trás em `-X` e ajuste angular (`-87°`) acompanhando a curvatura direita da tampa, garantindo leitura nítida e sem recorte das três letras (`X`, `E`, `i`), ao lado de `COROLLA`, emblema Toyota e placa traseira `STP 0003`.

### 2.4 Laterais, Retrovisores, Maçanetas e Rodas 17" 15 Raios XEi
- **Fresta traseira uniforme (`Panel_Doors_Rear` × `Vehicle_Body`):** Ajuste milimétrico do corte curvo concêntrico à caixa de roda traseira para alinhar a abertura traseira (~3 mm) à shutline dianteira (`03`, `04`, `22`).
- **Retrovisores e rodas 17" (`Side_Mirrors`, `Wheel_*_Rim`):** Subdivisão suave (`subsurf=1`) nos espelhos montados em porta com repetidor âmbar e moldura maior de espelho; refinamento das rodas 17" prato/prata uniforme de **15 raios** com raios conectados suavemente à borda da jante, cubos com 5 alojamentos suavizados (`18` segmentos) e pinças de freio fixas fora dos pivôs.
- **Sincronia de scripts e otimização de orçamento:** Sincronização integral de [`corolla_surface_math.py`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/scripts/corolla_surface_math.py), [`corolla_surface_parts.py`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/scripts/corolla_surface_parts.py), [`build_corolla_blockout.py`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/scripts/build_corolla_blockout.py), [`validate_blockout.py`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/scripts/validate_blockout.py), [`render_evidence.py`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/scripts/render_evidence.py) e [`compose_plates.py`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/scripts/compose_plates.py), reduzindo o total avaliado de `95.056` (`R1`) para **`86.828` triângulos** (`-8.228` triângulos) mesmo com geometria de vidros e colunas mais densa.

---

## 3. Validação Técnica Automatizada VE-03 (`31/31 PASS`)

Registrado integralmente após a última reconstrução de `vehicle.blend` em [`surface-r2/validation-results.json`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/validation-results.json):

| Categoria | Métrica | Alvo / Referência | Medido | Tolerância / Limite | Origem | Status |
|---|---|---:|---:|---:|---|---|
| Dimensões | Comprimento (sem espelhos) | `4,63000 m` | `4,62979 m` (`-0,00021 m`) | `±0,010 m` | Catálogo Toyota MY2025 (primária) | `PASS` |
| Dimensões | Largura da carroceria (`Vehicle_Body`) | `1,78000 m` | `1,77884 m` (`-0,00116 m`) | `±0,010 m` | Catálogo Toyota MY2025 (primária) | `PASS` |
| Dimensões | Largura total painéis/maçanetas (sem espelhos) | `1,78000 m` | `1,78022 m` (`+0,00022 m`) | `±0,010 m` | Catálogo Toyota MY2025 (primária) | `PASS` |
| Dimensões | Largura com retrovisores (estimativa visual) | `~2,05–2,08 m` | `2,0593 m` | Estimativa visual | Estimativa visual (R3/R4); sem fonte primária | `PASS` |
| Dimensões | Altura total | `1,45500 m` | `1,45527 m` (`+0,00027 m`) | `±0,010 m` | Catálogo Toyota MY2025 (primária) | `PASS` |
| Chassis | Entre-eixos (esquerdo / direito) | `2,70000 m` | `2,70000 m / 2,70000 m` | `±0,002 m` | Catálogo Toyota MY2025 (primária) | `PASS` |
| Chassis | Bitola dianteira | `1,53100 m` | `1,53100 m` | `±0,002 m` | Alvo secundário provisório | `PASS` |
| Chassis | Bitola traseira | `1,54400 m` | `1,54400 m` | `±0,002 m` | Alvo secundário provisório | `PASS` |
| Chassis | Vão livre representativo (entre-eixos) | `0,14800 m` | `0,14800 m` | `±0,010 m` | Catálogo Toyota MY2025 (primária) | `PASS` |
| Rodas (4×) | Raio do pneu `FL/FR/RL/RR` | `0,32340 m` | `0,32340 m` | `±0,001 m` | Nominal `215/50 R17` (primária) | `PASS` |
| Rodas (4×) | Largura do pneu `FL/FR/RL/RR` | `0,21500 m` | `0,21500 m` | `±0,003 m` | Catálogo Toyota `215/50 R17` (primária) | `PASS` |
| Rodas (4×) | Contato com solo `Z_min` `FL/FR/RL/RR` | `0,00000 m` | `0,00000 m` | `±0,001 m` | Convenção geométrica solo `Z=0` | `PASS` |
| Rigging | Pivôs das 4 rodas (`scale=(1,1,1)`, `quat=(1,0,0,0)`) | Exatos | Verificado | `±0,0001 m` | Especificação VE-03 | `PASS` |
| Rigging | Independência e rolamento `+Y local -> +X` | `4/4 OK` | `top_dx = 0,1608 m` (`+45°`) | `0` drift | Convenção SmartTrip | `PASS` |
| Rigging | Pinças de freio fixas em `Vehicle_Root` | `0` drift | Estáticas (`0,0 m`) | `0` drift | Vehicle Modeling Standard v1.0 | `PASS` |
| Colisões | Folga pneus vs carroceria/painéis (`BVHTree`) | `>= 0,015 m` | `0,02418 m` (F) / `0,02112 m` (R) | `0` overlaps | Inspeção geométrica 3D | `PASS` |
| Topologia | Degeneradas / Zero edges / Loose / Non-manifold | `0 / 0 / 0 / 0` | `0 / 0 / 0 / 0` | `0` | Auditoria topológica Blender | `PASS` |
| Sólido | Normais e volume fechado de `Vehicle_Body` | `> 1,0 m³` | `+6,21878 m³` (`0` boundary) | Positivo | Auditoria Blender BMesh | `PASS` |
| Orçamento | Triângulos avaliados / Materiais / Objetos | `<= 100.000 / <= 15 / <= 60` | `86.828 / 15 / 34` | Limite VE-03 | Vehicle Modeling Standard v1.0 | `PASS` |

*(Medidas complementares em `surface-r2/validation-results.json`: malha base com `18.102` vértices, `16.815` faces e `34.792` triângulos; balanço dianteiro `0,93537 m`; balanço traseiro `0,99441 m`; `rim_outer_radius_m = 0,2274 m` nas 4 rodas; zero falhas e zero itens bloqueados nos 31 checks.)*

---

## 4. Auditoria Visual Independente e Limitações Transparentes

Todas as **23 imagens** e **2 arquivos JSON** em `surface-r2/` foram inspecionados diretamente após a última reconstrução, confrontados contra R1 nas pranchas [`20-before-after-r1-vs-r2.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/20-before-after-r1-vs-r2.png) e [`21-before-after-glazing-optics-rear.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/21-before-after-glazing-optics-rear.png), iluminação rasante (`12`, `19`, `22`) e referências reais (`R1`, `R4`, `R7`).

### Principais ganhos visuais verificados (`R2` vs `R1`)
1. **Vidraçaria, colunas e espelhos (`06`, `07`, `16`, `21`, `22`):** Desapareceram os tubos salientes de teto, a caixa protuberante na coluna C e o reflexo metálico de espelho nos vidros. O contorno DLO em preto fosco integra-se à calha do teto e às bordas cerâmicas coplanares, com transição contínua do vigia traseiro e da coluna C até o porta-malas (`14`, `21`).
2. **Dianteira limpa e coesa (`01`, `05`, `06`, `13`, `15`, `19`, `20`):** Remoção completa do degrau no topo do nariz, da ponta escura exposta do para-lama e da perfuração do bloco ótico vista anteriormente em `01`, `06` e `13`. Faróis, grade superior, colmeia inferior e C-frames leem como conjunto contínuo.
3. **Traseira e laterais (`02`, `03`, `04`, `07`, `14`, `18`, `20`, `21`, `22`):** Eliminação da fresta diagonal no para-choque traseiro e das cavidades escuras nas lanternas internas; sigla `XEi`, `COROLLA`, emblema Toyota e placa `STP 0003` legíveis; shutline traseira concêntrica (~3 mm) equilibrada com a porta dianteira; rodas 17" prata 15 raios fiéis à versão (`17`).

### Ressalvas menores e limitações documentadas com transparência
1. **Close-up extremo na coluna A (`23-detail-windshield-a-pillar.png`):** Apesar da reconstrução com face externa pintada intermediária (`a_up_out` / `a_up_ret`) e remoção total em ângulos normais (`06`, `16`), o close-up extremo `23` ainda exibe um diminuto ponto escuro submilimétrico na borda externa de rolamento da coluna A e um reflexo especular estreito de canaleta no terço superior, causado pela proximidade geométrica (`~0,5 mm` pós-subsurf) entre o retorno pintado e a parede interna escura do DLO.
2. **Canto inferior do para-choque traseiro em aproximação oblíqua (`14-detail-cabin-trunk-transition.png`):** Na junta inferior externa entre `Panel_Bumper_Rear` e o recorte do quarto traseiro, resta um fino traço escuro na dobra inferior sob iluminação rasante (enquanto a costura principal do arco e lateral traseira foi totalmente fechada em `03`, `04`, `07`, `22`).
3. **Referências provisórias mantidas:** Conforme manifesto [`reference-manifest.md`](file:///D:/smartrip-corolla/assets/vehicles/corolla-xei-2025/reference-manifest.md), as bitolas (`1,531 m / 1,544 m`) e a largura com espelhos (`2,0593 m`) permanecem alvos secundários/visuais até confirmação métrica em catálogo oficial completo.

---

## 5. Inventário Completo de Evidências (`surface-r2/`)

Diretório: [`docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/validation-results.json)

- [`01-front-ortho.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/01-front-ortho.png) — Vista ortográfica frontal
- [`02-rear-ortho.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/02-rear-ortho.png) — Vista ortográfica traseira
- [`03-left-ortho.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/03-left-ortho.png) — Vista ortográfica lateral esquerda (`+Y`, com portinhola de combustível)
- [`04-right-ortho.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/04-right-ortho.png) — Vista ortográfica lateral direita (`-Y`)
- [`05-top-ortho.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/05-top-ortho.png) — Vista ortográfica superior
- [`06-front-three-quarter.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/06-front-three-quarter.png) — Perspectiva dianteira 3/4
- [`07-rear-three-quarter.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/07-rear-three-quarter.png) — Perspectiva traseira 3/4
- [`08-wireframe-control-mesh.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/08-wireframe-control-mesh.png) — Malha de controle e fluxo em quads
- [`09-outliner-hierarchy.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/09-outliner-hierarchy.png) — Hierarquia completa do Outliner (`surface-r2`)
- [`10-pivots-and-guides.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/10-pivots-and-guides.png) — Gaiola dimensional e pivôs das 4 rodas
- [`11-side-reference-comparison.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/11-side-reference-comparison.png) — Prancha lateral calibrada (`4,6298 × 1,4553 m`)
- [`12-raking-light-inspection.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/12-raking-light-inspection.png) — Iluminação rasante dianteira/lateral (Prata Supernova)
- [`13-detail-front-fascia.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/13-detail-front-fascia.png) — Close-up conjunto dianteiro (capô, para-lama, farol, grade)
- [`14-detail-cabin-trunk-transition.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/14-detail-cabin-trunk-transition.png) — Transição coluna C, vigia traseiro, quarto traseiro e tampa
- [`15-detail-headlight-grille.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/15-detail-headlight-grille.png) — Close-up farol XEi, ótica interna e grade colmeia
- [`16-detail-glazing-pillars-mirrors.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/16-detail-glazing-pillars-mirrors.png) — Close-up vidraçaria, colunas A/B/C, DLO e retrovisor
- [`17-detail-wheel-15spoke-caliper.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/17-detail-wheel-15spoke-caliper.png) — Roda 17" prata 15 raios, cubos e pinça fixa
- [`18-detail-rear-identity.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/18-detail-rear-identity.png) — Close-up traseira (friso cromado, lanternas internas, `COROLLA`, `XEi`, `STP 0003`)
- [`19-raking-light-clay-override.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/19-raking-light-clay-override.png) — Inspeção de continuidade geométrica sob luz rasante (material clay neutro)
- [`20-before-after-r1-vs-r2.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/20-before-after-r1-vs-r2.png) — Prancha comparativa Antes (`R1`) vs. Depois (`R2`) — vistas gerais e dianteira
- [`21-before-after-glazing-optics-rear.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/21-before-after-glazing-optics-rear.png) — Prancha comparativa Antes (`R1`) vs. Depois (`R2`) — vidraçaria, coluna C, farol e traseira
- [`22-raking-light-rear-cabin.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/22-raking-light-rear-cabin.png) — Iluminação rasante sobre lateral traseira, shutline e coluna C
- [`23-detail-windshield-a-pillar.png`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/23-detail-windshield-a-pillar.png) — Close-up para-brisa, coluna A, teto dianteiro e triângulo do retrovisor
- [`validation-results.json`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/validation-results.json) & [`outliner-snapshot.json`](file:///D:/smartrip-corolla/docs/vehicle-engineering/evidence/corolla-xei-2025/surface-r2/outliner-snapshot.json)

---

## 6. Encaminhamento

O modelo refinado `VE-04B-R2` do **Toyota Corolla XEi 2.0 2025** atende integralmente aos contratos estruturais, dimensionais e orçamentários do padrão SmartTrip (`31/31 PASS`, `86.828` triângulos avaliados, `15` materiais, `34` objetos de malha, `0` defeitos topológicos) e é **submetido à nova auditoria visual independente para homologação estética**, antes de qualquer exportação GLB ou integração à aplicação web.
