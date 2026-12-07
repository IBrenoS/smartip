# M05.POC — Navegação geográfica real e integração 3D

**Data:** 07/12/2026  
**Estado:** Prova de conceito técnica e visual **validada** no navegador com mapa vetorial real de Salvador (OpenFreeMap/MapLibre), consulta autenticada à API HeiGIT/OpenRouteService (`ORS_API_KEY` no servidor), camada 3D Three.js com o GLB do Volkswagen Polo Highline 2025 validado por contrato e motor matemático homologado.  
**Escopo:** Esta POC não substitui a simulação atual (`/simulation`) nem inicia a implementação completa dos marcos M05 e M06.

---

## 1. Auditoria de compatibilidade e arquitetura

| Camada | Versões / Contratos verificados | Integração aplicada na POC | Observações e ciclo de vida |
| --- | --- | --- | --- |
| Framework e UI | Next.js `16.5.0`, React `19.3.1`, TypeScript `7.0.2`, Design System Axis | Página client-side [navigation-poc/page.tsx](../../app/(workspace)/navigation-poc/page.tsx), componente [navigation-poc.tsx](../../components/navigation-poc.tsx) e Route Handler [route.ts](../../app/api/navigation-poc/route.ts) | `npm run typecheck` e `npm run build` compilam sem erros; `ORS_API_KEY` é lida apenas no servidor. |
| Cartografia WebGL | `maplibre-gl` `6.21.0` + estilos vetoriais OpenFreeMap (`liberty` e `dark`) | Um único mapa WebGL2 com import dinâmico no cliente e worker estático [maplibre-gl-worker.mjs](../../public/maplibre-gl-worker.mjs) (~524 kB) | Worker servido em `public/` por incompatibilidade observada com o worker emitido pelo Turbopack; `current.remove()` limpa o mapa na desmontagem e na troca de tema. |
| Renderização 3D | `three` `0.187.0` + `@react-three/fiber` `9.8.2` | Camada customizada `"poc-polo"` (`CustomLayerInterface`, `renderingMode: "3d"`) compartilha o **mesmo `<canvas>` e contexto `gl`** do MapLibre | Não há dois renderizadores concorrentes para o mesmo mapa e a simulação R3F existente não é montada na página; `onRemove` descarta geometrias, materiais, `PMREMGenerator`/`RoomEnvironment` e `WebGLRenderer`. |
| Catálogo e GLB | `POLO_HIGHLINE_2025` e `asset-contract.json` (`minY = 0`, `+X` adiante, `+Y` acima) | Carrega `/vehicles/polo-highline-2025.glb` via `GLTFLoader` e valida o grafo com `inspectAsset` + `POLO_HIGHLINE_2025.asset.validate` | Nenhum arquivo `.blend` ou `.glb` foi alterado; o status no rodapé do mapa confirma `"GLB do Polo validado"`. |
| Cenário e matemática | `evaluateStudy` (`lib/math-study.ts`) e `optimizeEnergy` (`lib/optimization.ts`) | Recebe `POLO_HIGHLINE_2025`, fonte `Gasolina C comum` (`MARKET_PRICES`) e distância ORS em km | Não lê nem altera o estado compartilhado de `ScenarioProvider` (`mathStudy` e `motion` permanecem intactos). |

---

## 2. Mapa real de Salvador

- **Provedor e estilo:** MapLibre GL JS `6.21.0` consumindo `https://tiles.openfreemap.org/styles/liberty` (tema claro) e `https://tiles.openfreemap.org/styles/dark` (tema escuro), integrados ao seletor de tema do Design System Axis.
- **Enquadramento e câmera:** centro inicial em `[-38.432, -12.957]`, `zoom: 12.5`, `pitch: 48`, `bearing: -18`, `maxPitch: 75`, com `NavigationControl({ visualizePitch: true })`.
- **Extrusões 3D sem duplicação de tiles:** reutiliza a fonte `openmaptiles` (`https://tiles.openfreemap.org/planet`) já declarada pelo estilo. No tema claro (`liberty`), utiliza a camada nativa `building-3d` (`minzoom: 14`); no tema escuro (`dark`), adiciona `"poc-buildings-3d"` (`fill-extrusion`) apenas quando `building-3d` não existe.
- **Elementos validados no navegador:** carregamento de tiles vetoriais, vias e avenidas reais (Av. Luís Viana Filho, Av. Tancredo Neves, Alameda Salvador), nomes de bairros e vias, POIs (`Centro Universitário Jorge Amado`, `Colégio Flamboyants`, `Fiori Jeep Paralela`, `Salvador Shopping`, `Outback Steakhouse`, `Decathlon`), zoom, rotação, inclinação e construções extrudadas.
- **Atribuições e ressalvas:** controle nativo do mapa (`MapLibre | OpenFreeMap © OpenMapTiles Data from OpenStreetMap`) e rodapé visível com créditos de OpenStreetMap, OpenMapTiles, OpenFreeMap e openrouteservice/HeiGIT, explicitando que as extrusões representam alturas disponíveis nos dados vetoriais e não uma reprodução fotográfica da cidade.

---

## 3. Integração de trajetos reais (OpenRouteService)

- **Endpoint atual:** `POST https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson`, com `instructions: true`, `language: "pt"`, `alternative_routes: { target_count: 2, share_factor: 0.6, weight_factor: 1.4 }`, `cache: "no-store"` e timeout de 15 s.
- **Validação dos pontos e acessibilidade viária:**
  - Durante a auditoria técnica, constatou-se que as coordenadas iniciais herdadas da tentativa anterior (`[-38.4099852, -12.9376961]`) apontavam para uma concessionária vizinha (`Fiori Jeep Paralela`), e não para o campus da Unijorge.
  - Os pontos foram corrigidos para os centroides oficiais mapeados no OpenStreetMap (`way/1096965108` e `way/374614561`) em ordem `[longitude, latitude]`:
    - **Origem:** `Unijorge · Campus Paralela` — `[-38.4106451, -12.9368039]` (Av. Luís Viana Filho, 6775). O ORS ajustou (*snap*) o início para `[-38.410638, -12.936844]` (**5 m** de distância, na via interna de acesso ao campus).
    - **Destino:** `Salvador Shopping` — `[-38.4546549, -12.9785523]` (Av. Tancredo Neves, 3133). O ORS ajustou o fim para `[-38.455123, -12.979236]` (**91 m** de distância, na Alameda Salvador junto ao acesso viário do shopping).
- **Dados reais obtidos do ORS:**
  - **Trajetos retornados:** 1 rota (corredor direto pela Av. Luís Viana Filho / Paralela; o suporte a seleção de rotas alternativas permanece implementado para quando o provedor retornar múltiplas `features`).
  - **Distância ORS:** `8,53 km` (`8533,8 m`).
  - **Duração estimada pelo provedor:** `10,6 min` (`638,7 s`).
  - **Segmentos e instruções:** 1 segmento e 11 instruções passo a passo em português (`Siga para este`, `Vire bastante à esquerda`, `Vire à esquerda`, `Vire à direita`, ..., `Chegue em Alameda Salvador`), exibidas em lista expansível na interface.
- **Segurança e resiliência:**
  - A chave `ORS_API_KEY` reside exclusivamente em `.env.local` (listado no `.gitignore`) e é lida apenas no servidor pelo Route Handler `/api/navigation-poc` (sem `NEXT_PUBLIC_` e ausente do bundle do navegador).
  - Tratamento explícito para ausência de chave (HTTP 503), limite de requisições (HTTP 429), credencial rejeitada (HTTP 401/403 → 502), timeout de 15 s, falha de rede e GeoJSON inválido em `parseDirections`, sem inventar trajetos fictícios quando a API falha.

---

## 4. Integração experimental do veículo (Polo GLB)

- **Iluminação PBR e contato com o solo (corrigidos na auditoria):**
  - Na implementação parcial anterior, o Polo renderizava quase preto por ausência de mapa de ambiente (`scene.environment`) para materiais metálicos (`MAT_Polo_Body_Paint`, `MAT_Wheel_Alloy_Diamond`, `MAT_Trim_Chrome`) e flutuava a `0,35 m` acima da via.
  - Foram adicionados `PMREMGenerator` com `RoomEnvironment`, luz hemisférica e duas luzes direcionais (no mesmo padrão do `StudioEnvironment` de `components/environment.tsx`), além de ajuste da altitude para `0 m`, apoiando os pneus diretamente sobre a via (`minY = 0` no contrato).
- **Posicionamento, escala e movimento real na geometria:**
  - Conversão geográfica via `MercatorCoordinate.fromLngLat` e escala métrica real com `meterInMercatorCoordinateUnits()`.
  - Orientação tangente local da geometria (`bearingDeg` calculado por `routePosition`, com proteção contra vértices duplicados), giro das quatro rodas (`Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`) proporcional a `-distanceM / radiusM`, interpolação contínua ao longo dos vértices reais da polilinha GeoJSON (com reprodução comprimida em 24 s) e câmera de acompanhamento (`Início`, `Meio`, `Fim`, `Aproximar veículo` em zoom `20.5`, `Visão geral` e `Percorrer rota`).

---

## 5. Integração matemática experimental

Com a distância real retornada pelo ORS (`8,53 km` / `8,5338 km`), o modelo `POLO_HIGHLINE_2025` e a fonte `Gasolina C comum` (`R$ 6,32/L`, referência cadastrada em `MARKET_PRICES`), `evaluateStudy` produziu sem alterações nas equações homologadas:

| Grandeza | Valor observado | Observação |
| --- | --- | --- |
| Distância total (ORS) | `8,53 km` | Alimentada diretamente no motor existente |
| Velocidade de comparação | `50 km/h` | Consumo `0,44 L`, custo `R$ 2,75`, tempo `10,2 min` |
| Faixa de velocidades analisada | `20–100 km/h` | Intervalo admissível da POC |
| Velocidade ótima por derivadas | `32,55 km/h` | Ponto crítico analítico (`dQ/dv = 0`) |
| Consumo estimado ótimo | `0,4 L` (`~0,40 L`) | Economia de `0,04 L` (`8,96%`) em relação a `50 km/h` |
| Custo estimado ótimo | `R$ 2,51` | Redução frente a `R$ 2,75` na comparação |
| Duração ORS (provedor) | `10,6 min` | Estimativa viária do provedor pelos trechos da rota |
| Tempo SmartTrip (v ótima) | `15,7 min` | Calculado como `D / v_ótima` (`10,2 min` a `50 km/h`) |

A interface separa explicitamente a **Duração ORS** (`10,6 min`) do **Tempo SmartTrip** (`15,7 min`), declarando a hipótese simplificadora de velocidade uniforme em todo o percurso, sem modelagem de trânsito urbano, semáforos, paradas ou relevo.

---

## 6. Viabilidade e contingência para apresentação acadêmica

Para mitigar ausência de internet durante a banca acadêmica sem baixar mapas em massa nem implantar servidor cartográfico próprio nesta etapa:

1. **Trajeto previamente obtido:** armazenar um único arquivo JSON estático com a resposta GeoJSON obtida legitimamente do ORS (contendo data da coleta, coordenadas e atribuição visível `© openrouteservice / HeiGIT`), acionado apenas por opção explícita de contingência offline com aviso permanente na interface.
2. **Dados geográficos locais:** o [guia oficial do OpenFreeMap](https://openfreemap.org/quick_start/) autoriza downloads limitados de até `3.000` tiles e `50 MB` por download, com no máximo `4` requisições paralelas e `User-Agent` exclusivo, proibindo downloads massivos; qualquer extrato local deve preservar as atribuições ODbL (`© OpenStreetMap contributors`, `© OpenMapTiles`).
3. **Alternativa prática imediata para apresentação:** pré-carregar a rota e o corredor Unijorge–Salvador Shopping no cache HTTP do próprio navegador na máquina da apresentação antes da sessão, mantendo o snapshot GeoJSON local como backup de demonstração para o caso de queda de rede no momento da defesa.

---

## 7. Validação, desempenho, dependências e limitações

### Resultados dos testes (após a última edição)

| Verificação | Escopo | Resultado |
| --- | --- | --- |
| `npm run typecheck` | Tipagem global TypeScript 7 | **PASS** |
| `npm run build` | Build de produção Next.js 16.5 (Turbopack) | **PASS** |
| `npm run test:math` | Cinemática, física, energia e otimização | **PASS** (25/25) |
| `npm run test:axis` | Tokens, contraste WCAG 2.2 e temas Axis | **PASS** (5/5) |
| `npm run test:catalog` | Catálogo canônico e contratos dos 4 GLBs | **PASS** (3/3) |
| `node --experimental-strip-types --test tests/navigation-poc.test.ts` | Parser GeoJSON ORS, amostragem e direção | **PASS** (4/4) |
| `npm run test:glb` | Validação Khronos glTF nos 4 GLBs | **PASS** (4/4, 0 erros/avisos) |
| `npm run test:browser` (inclui [m05-poc.spec.ts](../../tests/m05-poc.spec.ts)) | Suíte Playwright M01–M04 + M05.POC ao vivo (desktop + mobile 390×844, temas claro/escuro, ORS real) | **PASS** (33/33; 0 `pageerror`, 0 `console.error`) |

### Desempenho, dependências, custos e compatibilidade

- **Desempenho observado:** resposta de `/api/navigation-poc` (ida e volta ao ORS) medida em **827 ms – 969 ms** nos ensaios reais; execução completa da bateria `m05-poc.spec.ts` (carregamento inicial, consulta ORS, três posições + close-up + reprodução + troca de tema claro/escuro + mobile) concluída em **20,0 s – 23,3 s**.
- **Dependências introduzidas:** `maplibre-gl` (`^6.21.0`) e worker estático `public/maplibre-gl-worker.mjs` (~524 kB).
- **Custos e requisitos operacionais:** OpenFreeMap opera sem chave de API (sujeito a política de uso justo e rede ativa); ORS exige conta HeiGIT e chave `ORS_API_KEY` gratuita na cota padrão (sujeita a limite de requisições e termos de serviço); cliente exige navegador com suporte a WebGL2.
- **Compatibilidade desktop e mobile:** validada em Chromium desktop (`1600×900`) e mobile (`390×844`) sem estouro horizontal (`scrollWidth <= 390`) e sem falhas de hidratação ou WebGL.
- **Limitações técnicas observadas:** extrusões 3D dependem da cobertura `render_height` no OSM; modelo trafega em terreno plano (`altitude = 0`, sem MDT/elevação viária); velocidade uniforme não modela trânsito real nem declividades; worker MapLibre precisa ser servido estaticamente no diretório `public/` enquanto o empacotamento padrão do Turbopack apresentar incompatibilidade.

---

## 8. Conclusão e evidências

1. **Viabilidade da stack:** **Viável e recomendada**. MapLibre GL JS + OpenFreeMap + OpenRouteService + Three.js integram-se sem conflito ao Next.js 16.5 / React 19 / Design System Axis e compartilham o mesmo contexto WebGL2 sem duplicar renderizadores do mapa.
2. **Qualidade visual:** Adequada ao propósito acadêmico do SmartTrip nos temas claro (`liberty`) e escuro (`dark`). Com `PMREMGenerator`/`RoomEnvironment` e `altitude = 0`, o Polo mantém pintura metálica, transparência dos vidros, escala métrica coerente com a largura da faixa e alinhamento preciso sobre a via.
3. **Desempenho:** Fluido em desktop e responsivo em mobile, com latência de rota abaixo de 1 s na consulta ao ORS e sem vazamento de memória na troca de tema após limpeza explícita no `onRemove`.
4. **Complexidade de integração:** Moderada. Os principais pontos de atenção foram o worker estático do MapLibre no Turbopack, a matriz de projeção entre Mercator e coordenadas do GLB (`+X` adiante / `+Y` acima), a iluminação IBL para materiais metálicos PBR e a validação do snap viário dos pontos reais.
5. **Limitações das APIs:** Dependência de conectividade para tiles e rotas, ausência de rotas alternativas em corredores diretos com os parâmetros testados, cobertura variável de alturas `render_height` no OSM e limites de cota da API pública do ORS.
6. **Estratégia recomendada para M05 e M06:**
   - **M05 (navegação e integração de rota):** evoluir esta arquitetura mantendo a chave `ORS_API_KEY` no servidor, suporte multi-veículo usando os 4 GLBs do catálogo com o mesmo adaptador `CustomLayerInterface`, seleção interativa de origem/destino ou geocodificação controlada, perfil de elevação quando disponível e modo explícito de contingência offline com trajeto pré-obtido.
   - **M06 (simulação energética estendida e apresentação):** manter os motores matemáticos homologados como fonte única de cálculo, incorporando progressivamente segmentação de velocidades por trecho ou perfil urbano sem invalidar a comparação analítica sob velocidade uniforme, e consolidar a narrativa comparativa entre tempo estimado pelo provedor de rotas e tempo ótimo calculado pelo SmartTrip.
7. **Evidências visuais e funcionais (capturas reais em `docs/validation/evidence/m05-poc/`):**
   - Visão geral da rota real Unijorge → Salvador Shopping: [salvador-route-overview.png](evidence/m05-poc/salvador-route-overview.png)
   - Veículo na posição inicial (`0%`, Campus Paralela): [vehicle-pos-start.png](evidence/m05-poc/vehicle-pos-start.png)
   - Veículo na posição intermediária (`50%`, Av. Luís Viana Filho): [vehicle-pos-middle.png](evidence/m05-poc/vehicle-pos-middle.png)
   - Close-up de alinhamento viário e escala em metros (`50%`, zoom `20.5`): [vehicle-pos-middle-closeup.png](evidence/m05-poc/vehicle-pos-middle-closeup.png)
   - Veículo no destino (`100%`, Alameda Salvador / Salvador Shopping): [vehicle-pos-end.png](evidence/m05-poc/vehicle-pos-end.png)
   - Instruções ORS em português e painel do motor matemático: [salvador-math-and-steps.png](evidence/m05-poc/salvador-math-and-steps.png)
   - Tema escuro Axis com extrusões 3D e veículo: [salvador-dark-theme.png](evidence/m05-poc/salvador-dark-theme.png)
   - Layout mobile (`390×844`) sem overflow horizontal: [salvador-mobile.png](evidence/m05-poc/salvador-mobile.png)
