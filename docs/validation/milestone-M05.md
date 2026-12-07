# Milestone M05 — Navegação geográfica real e modelagem de trajetos

**Data:** 07/12/2026  
**Estado:** **Em validação**, aguardando homologação do usuário.  
**Escopo:** Evolui a POC aprovada (`M05.POC`) para a experiência definitiva de planejamento de viagens reais em Salvador integrada à rota `/simulation`, preservando integralmente os marcos homologados M01–M04 e sem iniciar a execução temporal tridimensional do M06, a comparação completa do M07 ou a apresentação do M08.

---

## 1. Arquitetura definitiva e reaproveitamento

A rota experimental `/navigation-poc` e seu Route Handler `/api/navigation-poc` foram removidos da navegação principal e substituídos por uma arquitetura modular integrada à rota `/simulation` ([simulation/page.tsx](../../app/(workspace)/simulation/page.tsx)), mantendo a simulação uniforme 3D (`Studio`) temporariamente acessível via seletor de modo enquanto o M06 não estiver concluído:

| Camada | Módulos definitivos | Responsabilidade |
| --- | --- | --- |
| Geografia e validação | [lib/navigation/places.ts](../../lib/navigation/places.ts) | Área urbana de Salvador (`SALVADOR_BOUNDS`), pontos sugeridos verificados no OSM (`SUGGESTED_PLACES`), validação de coordenadas e distância geodésica (`haversineMeters`). |
| Contrato e parser ORS | [lib/navigation/ors.ts](../../lib/navigation/ors.ts) | Parser estrito do GeoJSON do HeiGIT OpenRouteService, preservando `way_points`, `extra_info.waytype`, `waycategory`, instruções, segmentos, `bbox` e metadados de proveniência, além de deduplicação (`mergeDistinctOrsRoutes`). |
| Segmentação matemática | [lib/navigation/segmentation.ts](../../lib/navigation/segmentation.ts) | Partição completa e contínua `[0 .. N-1]` sem lacunas nem duplicações, distância positiva por trecho móvel, distâncias acumuladas (`cumulativeMeters`) para o M06 e reconciliação explícita entre o resumo ORS e o comprimento da polilinha. |
| Trânsito simulado | [lib/navigation/traffic.ts](../../lib/navigation/traffic.ts) | Condições determinísticas (`Livre`, `Moderado`, `Intenso (pico)`) e configuração complementar, definindo faixas admissíveis e velocidades de comparação por classe viária (`waytype`). |
| Semáforos e paradas | [lib/navigation/stops.ts](../../lib/navigation/stops.ts) | Correspondência de semáforos OSM ao corredor da rota (`<= 30 m`) com deduplicação por proximidade (`< 55 m`), diferenciando semáforos OSM, paradas simuladas por retenção e paradas personalizadas. |
| Composição energética | [lib/navigation/trip-math.ts](../../lib/navigation/trip-math.ts) | Reutiliza `evaluateStudy` (`optimizeEnergy` / `calculateEnergy`) por trecho móvel e calcula paradas via `Q_parada = c · t_parado` (sem avaliar `q(v)` em `v = 0`), agregando consumo, tempo, custo e economia total. |
| Contrato M06 | [lib/navigation/m06-contract.ts](../../lib/navigation/m06-contract.ts) | Estrutura `ConfirmedTripPlan` independente do relógio de execução para o M06. |
| Contingência offline | [lib/navigation/contingency.ts](../../lib/navigation/contingency.ts) e [salvador-contingency-data.json](../../lib/navigation/salvador-contingency-data.json) | Cenários reais pré-obtidos do ORS em `07/12/2026` com atribuição e estilo esquemático local para MapLibre quando tiles externos estiverem indisponíveis. |
| APIs de servidor | [route.ts](../../app/api/navigation/route/route.ts), [geocode/route.ts](../../app/api/navigation/geocode/route.ts), [traffic-signals/route.ts](../../app/api/navigation/traffic-signals/route.ts) | Proteção de `ORS_API_KEY` no servidor, validação de entradas, cache TTL, controle de taxa, timeout, cancelamento e fallback gracioso de semáforos. |
| Adaptador 3D e UI | [vehicle-layer.ts](../../components/navigation/vehicle-layer.ts), [navigation-planner.tsx](../../components/navigation/navigation-planner.tsx), [simulation-workspace.tsx](../../components/simulation-workspace.tsx) | Camada Three.js compartilhando o contexto WebGL do MapLibre para os 4 GLBs do catálogo e interface *map-first* responsiva no Design System Axis. |

---

## 2. Interface de planejamento (*map-first*)

- **Desktop:** o mapa ocupa a área principal útil da aplicação, acompanhado por painel lateral recolhível (`Recolher painel` / `Abrir planejamento`), legendas no canto superior sem sobrepor o `NavigationControl` nem as atribuições obrigatórias no rodapé (`© OpenStreetMap contributors · © OpenMapTiles · OpenFreeMap · © openrouteservice / HeiGIT`).
- **Mobile (`390×844`):** o mapa ocupa o topo do viewport e o painel de planejamento é recolhível/expansível abaixo dele (`Recolher painel` / `Expandir painel`), evitando páginas verticais longas e sem overflow horizontal (`scrollWidth <= 390`).
- **Temas claro e escuro:** integrados ao Axis usando estilos OpenFreeMap `liberty` (claro) e `dark` (escuro) via `map.setStyle(...)`, preservando o mesmo elemento `<canvas>` WebGL sem remontar o mapa.
- **Remoção de nomenclatura experimental:** a barra lateral mantém os 6 ambientes oficiais e a interface de planejamento remove os rótulos de prova de conceito.

---

## 3. Seleção de destinos e integração ORS definitiva

- **Formas de seleção:** pontos sugeridos verificados no OSM (`Unijorge · Campus Paralela`, `Salvador Shopping`, `Parque da Cidade`, `Shopping da Bahia`, `UFBA · Campus Ondina`, `Mercado Modelo`), clique direto no mapa (`Marcar origem` / `Marcar destino`) com validação dentro de Salvador, pesquisa por geocodificação (`GET /api/navigation/geocode` via Nominatim OSM com `bounded=1` e `viewbox` de Salvador) e inversão (`Inverter origem/destino`).
- **Diferenciação de acesso viário (*snap*):** o painel exibe a distância em metros entre o ponto solicitado e o vértice viário conectado pelo ORS (ex.: `Unijorge` ajustada em `5 m`; `Parque da Cidade` ajustado em `263 m`).
- **Resiliência e controle de cota (`/api/navigation/route`):**
  - `ORS_API_KEY` lida exclusivamente no servidor; endpoint `https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson`.
  - Cache em memória por par origem–destino arredondado a 5 casas decimais (TTL 10 min), limite local de taxa (24 req/min), timeout de 15 s e `AbortController` no cliente para cancelar/descartar respostas obsoletas.
  - Quando `recommended` retorna apenas 1 rota, executa uma consulta complementar com `preference: "shortest"` e deduplica trajetos equivalentes sem fabricar polilinhas.
  - Alterações de veículo, combustível, preço ou condição de trânsito recalculam tudo localmente sem novas consultas ao ORS, preservando o último cenário válido durante falhas de consulta ou edições inválidas.

---

## 4. Modelagem de trânsito e tratamento das paradas

- **Três condições simuladas determinísticas:** `Livre`, `Moderado` e `Intenso (pico)`, além de painel complementar para ajuste de velocidade (`-15` a `+20 km/h`) e paradas extras (`0–10`, `0–300 s`).
- **Transparência visual e científica:** badge permanente no mapa (`Trânsito livre / moderado / intenso · pico (simulado)`), cores por condição na rota (`#08766b`, `#d97706`, `#dc2626`) e marcadores distintos para semáforos OSM (`#f59e0b`) e paradas simuladas (`#7c3aed`). Não apresenta dados simulados como trânsito ao vivo nem velocidades como limites legais certificados.
- **Semáforos OSM e paradas sem divisão por zero:**
  - Quando o serviço Overpass responde com nós `highway=traffic_signals` no corredor, apenas nós a `<= 30 m` da polilinha são associados e cruzamentos próximos (`< 55 m`) são deduplicados. Quando o Overpass está indisponível ou sem cobertura suficiente, paradas hipotéticas simuladas são explicitamente identificadas.
  - O consumo em parada utiliza exclusivamente `Q_parada = c · t_parado` (tempo em horas), com `c` em `L/h` (hipótese explícita de motor ligado em marcha lenta na combustão) ou `kW` (carga auxiliar na bateria para elétricos), jamais avaliando `q(v)` em `v = 0`.

---

## 5. Composição matemática e integração com catálogo e laboratório

- **Quatro veículos e seis combinações energéticas:** `POLO_HIGHLINE_2025` (Gasolina C / Etanol), `COROLLA_XEI_2025` (Gasolina C / Etanol), `HILUX_SRX_2025` (Diesel B S10) e `DOLPHIN_GS_2025` (Eletricidade). O adaptador Three.js carrega e valida o GLB do veículo ativo via `inspectAsset` + `asset.validate` sem alterar os arquivos `.blend` ou `.glb`, e usa o `radiusM` do contrato para rotação das rodas.
- **Diferenciação de energia elétrica:** mantém separação entre energia consumida da bateria (`totalQuantity` em kWh) e energia faturada da rede (`totalGridKwh = totalQuantity / η_recarga`) tanto nos trechos móveis quanto nas paradas.
- **Agregação e economia:** `Q_total = Σ dᵢ · q(vᵢ) + Σ c · t_parado`, calculando a economia percentual estritamente a partir dos totais completos da rota sob condições equivalentes (exibindo `0` quando não há ganho adicional).
- **Diferenciação explícita de tempos:** apresenta lado a lado a duração estimada pelo ORS, a duração SmartTrip na comparação (movimento + parado) e a duração SmartTrip otimizada (movimento + parado).
- **Transferência ao `/mathematics`:** qualquer trecho em `Trechos` possui o botão `Estudar trecho no laboratório`, transferindo veículo, fonte, distância, velocidade de comparação, faixa e preço para o `ScenarioProvider` (`importRouteSegmentToStudy`). O laboratório `/mathematics` exibe um banner identificando a origem do trecho na rota e a composição matemática da viagem, preservando integralmente a resolução A–G do M03.
- **Contrato para o M06:** a aba `3D e M06` permite inspecionar o veículo sobre a geometria (marcando claramente a pré-visualização de 24 s como não sincronizada) e confirmar o `ConfirmedTripPlan` no `ScenarioProvider` sem alterar uma simulação uniforme em andamento.

---

## 6. Resultados reais dos testes e experimentos reproduzíveis

Todos os comandos abaixo foram executados após a última edição de código e testes:

| Suíte / Comando | Escopo | Resultado |
| --- | --- | --- |
| `npm run typecheck` | Verificação estrita TypeScript | **PASS** |
| `npm run build` | Build de produção Next.js 16.5 (Turbopack) | **PASS** |
| `npm run test:math` | Cinemática, física, energia e otimização | **PASS** (25/25) |
| `npm run test:axis` | Tokens, contraste WCAG 2.2 e temas Axis | **PASS** (5/5) |
| `npm run test:catalog` | Catálogo canônico e contratos dos 4 GLBs | **PASS** (3/3) |
| `npm run test:navigation` ([navigation-m05.test.ts](../../tests/navigation-m05.test.ts)) | Validação Salvador, parser ORS, segmentação, reconciliação, semáforos OSM, 4 veículos / 6 fontes, recarga elétrica, economia zero, contrato M06 e Experimentos 1 e 2 | **PASS** (9/9) |
| `npm run test:glb` | Validação Khronos glTF nos 4 GLBs | **PASS** (4/4, 0 erros/avisos) |
| `npm run test:browser` | Suíte Playwright completa (M01, M03, M04, Design System, Veículos, M05 determinístico em [m05.spec.ts](../../tests/m05.spec.ts) e M05 ORS ao vivo em [m05-ors-live.spec.ts](../../tests/m05-ors-live.spec.ts)) | **PASS** (35/35; 0 erros inesperados) |
| `git diff --check` | Integridade de espaços/finais de linha | **PASS** |

### Experimentos reproduzíveis comprovados

1. **Experimento 1 (mudança de trânsito na mesma rota — `Unijorge · Campus Paralela → Salvador Shopping`, Polo Gasolina C `R$ 6,32/L`):**
   - Em `tests/navigation-m05.test.ts` e na interface em `tests/m05.spec.ts` (com `Parque da Cidade`, `14,4 km`): alternar `Livre` → `Moderado` → `Intenso (pico)` eleva o número de paradas simuladas (`1` → `5` → `9` em `Parque da Cidade`), aumenta o tempo total otimizado (`22,7 min` → `28,7 min` → `33,6 min`), aumenta o consumo total ótimo (`0,68 L` → `0,68 L` / `0,72 L`) e altera a velocidade ótima por restrição das faixas viárias.
2. **Experimento 2 (comparação entre rotas reais alternativas — `Unijorge · Campus Paralela → Parque da Cidade`):**
   - Compara a `Rota recomendada` (`14,40 km`), `Alternativa 1` (`14,29 km`) e `Menor distância` (`13,72 km`), identificando distintamente na interface a rota **Mais curta** (`13,72 km`) e a rota **Mais econômica** quando suas distâncias e perfis viários divergem.

---

## 7. Evidências visuais

Capturas geradas na validação em navegador de produção em `docs/validation/evidence/m05/`:

- Planejamento desktop em trânsito moderado (`14,4 km`, alternativas e paradas): [planner-moderate-desktop.png](evidence/m05/planner-moderate-desktop.png)
- Alteração para trânsito intenso / pico na mesma rota (`33,6 min`, `9` paradas, `0,72 L`): [planner-intense-desktop.png](evidence/m05/planner-intense-desktop.png)
- Aba de trechos matemáticos com ponto crítico interior e fronteira: [planner-segments.png](evidence/m05/planner-segments.png)
- Inspeção 3D do Polo na Via Expressa Paralela ACM e plano M06 confirmado: [planner-3d-vehicle.png](evidence/m05/planner-3d-vehicle.png)
- Tema escuro Axis com extrusões 3D e preservação do canvas: [planner-dark-desktop.png](evidence/m05/planner-dark-desktop.png)
- Layout mobile (`390×844`) sem overflow horizontal: [planner-mobile.png](evidence/m05/planner-mobile.png)
- Transferência de trecho ao laboratório `/mathematics` com origem na rota e composição da viagem: [math-segment-transfer.png](evidence/m05/math-segment-transfer.png)

---

## 8. Limitações científicas e técnicas

- **Modelo energético simplificado:** cada trecho usa velocidade uniforme sem aceleração, frenagem regenerativa, start-stop, declividade do relevo de Salvador ou calibração experimental dos parâmetros veiculares.
- **Trânsito e semáforos simulados:** não há leitura de tráfego em tempo real nem ciclos reais de semáforos; a consulta Overpass para semáforos OSM pode sofrer indisponibilidade momentânea (`502` de sobrecarga), acionando o fallback explícito de paradas simuladas.
- **Otimização por trecho:** assume independência entre trechos sem acoplamento por prazo máximo de chegada.
- **Preços:** referências estáticas cadastradas em `MARKET_PRICES`, editáveis manualmente, não cotações em tempo real.
- **Execução temporal:** a animação de pré-visualização em 24 s é apenas inspeção geométrica; a simulação temporal sincronizada pertence ao M06.
