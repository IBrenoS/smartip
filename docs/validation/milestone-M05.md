# Milestone M05 — Consolidação acadêmica, funcional e visual (Em validação)

**Data:** 07/12/2026
**Estado:** **Em validação**, aguardando homologação do usuário. M01–M04 estão homologados. M06 e M07 permanecem Pendentes; M08 permanece Pendente (sem rota exclusiva `/presentation`).
**Escopo:** Consolida a experiência dos cinco ambientes oficiais (`Visão geral`, `Veículos`, `Simulação`, `Matemática` e `Comparação`), aplica as correções críticas do M05 (integridade de rotas, continuidade no `SharedScenarioProvider`, robustez energética e consistência matemática/geográfica) e preserva integralmente os motores matemáticos (`lib/energy.ts`, `lib/optimization.ts`) e os assets GLB existentes.

---

## 1. Decisões de manutenção, remoção e simplificação

| Área | Mantido | Removido / Simplificado |
| --- | --- | --- |
| Arquitetura de rotas | 5 ambientes oficiais (`/`, `/vehicles`, `/simulation`, `/mathematics`, `/comparison`) no Design System Axis | Rota `/presentation`, atalho e ícone exclusivo removidos; apresentação acadêmica integrada às próprias páginas funcionais (incluindo ampliação em sala de aula em `/mathematics`). |
| Linguagem pública | Português brasileiro cotidiano com terminologia matemática essencial (`derivada`, `ponto crítico`, `mínimo absoluto`, `máximo absoluto`, `função objetivo`) | Referências públicas a milestones (`M01–M08`), `POC`, `Contrato M06`, `SHA-256`, `checkpoints` e versões GLB removidas da interface; vocabulário ajustado (`Modelo do veículo`, `Combustível ou energia`, `Plano da viagem`, `Viagem original`, `Utilizar solução otimizada`). |
| Visão geral (`/`) | Problema cotidiano, propósito do SmartTrip, resultado principal com curva real `Q(v)` do estudo e cartões por cenário identificado | Imagem automotiva genérica, expressão `Precision in Motion` e lista duplicada de diretórios removidas; largura máxima ampliada para `1520 px`. |
| Veículos (`/vehicles`) | 4 veículos, 4 GLBs próprios inalterados e miniaturas PNG geradas diretamente dos GLBs existentes (`public/images/vehicles/*.png`), com ações `Usar na viagem` e `Usar no estudo matemático` | Dimensões da carroceria, entre-eixos, raio de roda, SHA-256, contratos, checkpoints, seções `Dados complementares do asset` e `Origem e limites` e avisos técnicos repetitivos removidos da UI principal; transparência consolidada em explicação acessível. |
| Simulação (`/simulation`) | `Planejamento em Salvador` como experiência principal; aba `Explorar trajeto` (substituindo `3D e M06`) e experimento complementar de movimento uniforme | Aviso enganoso de pré-visualização temporal de 24 s substituído por inspeção espacial explícita; pista uniforme reorganizada com câmera junto ao viewport e remoção de detalhes de contratos e origem interna dos parâmetros. |
| Matemática (`/mathematics`) | `lib/energy.ts`, `lib/optimization.ts`, derivadas, gráficos (`Consumo`, `Derivadas`, `Tempo e custo`) e resolução analítica completa | Removidos os 3 presets fixos da configuração principal (mantido `Restaurar valores iniciais`) e as ações antigas da pista uniforme no fluxo principal (preservadas no experimento complementar). Lousa digital em 6 etapas, ampliação de gráfico/resolução e seção `Sobre os cálculos` adicionadas. |
| Comparação (`/comparison`) | Exposição honesta do cenário identificado atual (`Viagem confirmada` / `Planejamento atual` / `Estudo atual`) e escopo definitivo do M07 | Não inicia implementação completa do M07 nem compara litros diretamente com kWh ou promete ganho de tempo quando o ótimo aumenta a duração. |

---

## 2. Correções críticas de integração e robustez matemática

1. **Integridade das rotas (`components/navigation/navigation-planner.tsx` e `components/scenario-provider.tsx`):**
   - Separação estrita entre `draftOrigin`/`draftDestination` (em edição) e `resolvedRoute` (`origin`, `destination`, `directions`, `osmSignals`, `routeIdentityKey`) vinculados à resposta do provedor.
   - Alterações de origem ou destino durante uma consulta abortam e invalidam imediatamente requisições ORS e Overpass em curso (`AbortController` + contador de sequência + verificação de `routeIdentityKey`).
   - Distâncias de acesso viário (*snap*), mapa, estudo de trechos e confirmação do plano utilizam exclusivamente a identidade do trajeto resolvido; o botão `Confirmar plano da viagem` é bloqueado quando há edição pendente de origem/destino sem nova consulta.
2. **Continuidade do planejamento:**
   - Estado completo do planejamento em Salvador (`draftOrigin`, `draftDestination`, veículo, combustível/energia, preço, condição de trânsito, ajustes complementares, rota resolvida e alternativa selecionada) movido para `SharedScenarioProvider`, preservado ao navegar entre ambientes e desacoplado da pista uniforme (sem sincronização implícita).
3. **Robustez energética (`lib/navigation/trip-math.ts`):**
   - Substituído `clampSavings()` por `nonnegativeSavings()`, que normaliza para zero apenas resíduos numéricos justificáveis (`(16 + 4 · termos) · Number.EPSILON · max`) e rejeita diferenças negativas significativas com `RangeError`.
   - Validação de finitude e não negatividade para trechos, paradas, totais agregados (`moving*`, `stop*`, `total*`, `totalGridKwh`) e percentuais.
   - Preços e cenários candidatos são validados antes de atualizar o estado de `tripPlanner`, sem exceções não tratadas em `useMemo` e preservando o último resultado válido.
4. **Consistência matemática, geográfica e ORS:**
   - Adicionados `kind` e `unit` (`"L" | "kWh"`) ao `ConfirmedTripPlan` em `lib/navigation/m06-contract.ts`; corrigido o resumo de viagem confirmada em `components/mathematics-lab.tsx` para usar `confirmedPlan.unit` (uma viagem elétrica confirmada exibe `kWh` mesmo com estudo de combustão aberto).
   - Preservada a procedência `importedSegmentContext` com `importedInput`: editar parâmetros mantém o vínculo e identifica o estudo como `VARIAÇÃO DO TRECHO ORIGINAL`, com botão `Restaurar trecho original` e `Voltar à viagem`.
   - Cabeçalho global (`components/workspace-shell.tsx`) passa a refletir o ambiente ativo.
   - `WAYTYPE_LABELS` em `lib/navigation/ors.ts` alinhado aos códigos oficiais `0–10` do OpenRouteService (`Unknown` a `Construction`), explicitando que faixas de velocidade são modelos simulados e não limites legais do CTB.

---

## 3. Evidências visuais antes e depois

- **Capturas de produção atualizadas em `docs/validation/evidence/m05/`:**
  - Planejamento desktop em trânsito moderado (`14,4 km`): [planner-moderate-desktop.png](evidence/m05/planner-moderate-desktop.png)
  - Transição para trânsito intenso / pico na mesma rota (`33,4 min`, `9` paradas): [planner-intense-desktop.png](evidence/m05/planner-intense-desktop.png)
  - Aba `Trechos` com estudo por classe viária ORS: [planner-segments.png](evidence/m05/planner-segments.png)
  - Aba `Explorar trajeto` e confirmação do plano da viagem: [planner-3d-vehicle.png](evidence/m05/planner-3d-vehicle.png)
  - Tema escuro sem ícones espúrios de fallback e canvas preservado: [planner-dark-desktop.png](evidence/m05/planner-dark-desktop.png)
  - Layout mobile (`390×844`) compacto sem overflow horizontal: [planner-mobile.png](evidence/m05/planner-mobile.png)
  - Continuidade para `/mathematics` em lousa de 6 etapas com procedência de trecho e composição da viagem: [math-segment-transfer.png](evidence/m05/math-segment-transfer.png)
- **Auditoria visual interativa:** executada em produção em `1920×1080`, `1440×900` e `390×844` nos temas claro e escuro nos 5 ambientes, validando ausência de overflow horizontal (`scrollWidth <= innerWidth`), ampliação do gráfico/resolução por teclado (`Esc`), consulta interativa direta na curva SVG e zero erros de console/página.

---

## 4. Resultados reais da validação (após a última alteração funcional)

| Comando / Suíte | Escopo | Resultado |
| --- | --- | --- |
| `npm run typecheck` | Verificação estrita TypeScript (`next typegen && tsc --noEmit`) | **PASS** |
| `npm run build` | Build de produção Next.js 16.5.0 (Turbopack) | **PASS** |
| `npm run test:math` | Cinemática, física, energia e otimização; regressão dos resumos especiais | **PASS** (26/26) |
| `npm run test:axis` | Tokens, contraste WCAG 2.2 e temas Axis | **PASS** (5/5) |
| `npm run test:catalog` | Catálogo canônico e contratos dos 4 GLBs | **PASS** (3/3) |
| `npm run test:navigation` | Validação Salvador, parser ORS 0–10, segmentação, paradas, 6 combinações, `nonnegativeSavings`, transbordo agregado, contrato e precisão da transferência ao laboratório | **PASS** (13/13) |
| `npm run test:glb` | Validação Khronos glTF nos 4 GLBs | **PASS** (4/4, 0 erros/avisos) |
| `npm run test:browser` | Suíte Playwright completa em produção: Design System, M01, M03, M04, integração veicular, M05 determinístico, ORS ao vivo e regressões finais | **PASS** (47/47) |
| `git diff --check` | Integridade de finais de linha e espaços | **PASS** |

---

## 5. Limitações remanescentes

- **Execução temporal 3D em rota (M06):** a aba `Explorar trajeto` realiza apenas inspeção espacial ao longo da geometria; a simulação física temporal sincronizada com o `ConfirmedTripPlan` pertence ao M06.
- **Comparação entre múltiplos cenários (M07):** `/comparison` apresenta o cenário identificado atual e consolida o escopo do M07, sem comparação multi-cenário completa nesta entrega.
- **Simplificações físicas e de tráfego:** velocidade uniforme por trecho sem aceleração, frenagem regenerativa, start-stop, declividade topográfica ou calibração experimental em pista; tráfego e tempos semafóricos são determinísticos simulados; preços são referências cadastradas em `MARKET_PRICES`.
- **Acessibilidade assistiva:** navegação por teclado e contraste WCAG foram verificados, permanecendo pendente o ensaio com leitor de tela real planejado para o M08.

---

## 6. Correções finais desta rodada de homologação

- **Validação atômica da rota:** a resposta ORS é validada com o cenário mais recente (veículo, fonte, preço e trânsito) antes de substituir o planejamento. Mudanças de origem e destino continuam invalidando a requisição. Uma combinação incalculável apresenta mensagem específica e preserva a última rota válida. Regressões Playwright cobrem os quatro parâmetros alterados durante uma resposta atrasada e a rejeição de combinação incalculável.
- **Consolidação de paradas:** a rota ao vivo apresenta `signalsStatus: loading` até a consulta Overpass terminar. A confirmação fica bloqueada nesse intervalo e durante nova busca ORS. Indisponibilidade e ausência de semáforos ativam paradas simuladas identificadas; resposta de rota substituída não atualiza a nova rota nem modifica o plano já confirmado. Regressões cobrem atraso, indisponibilidade, ausência de dados e substituição.
- **Precisão e casos especiais:** a distância integral do trecho segue para `evaluateStudy` sem `toFixed(4)`; consumo e velocidades do laboratório coincidem exatamente com o trecho planejado. Os resumos distinguem `0%` real de percentual indisponível, a faixa inteira de mínimo consumo de uma velocidade única admissível e preservam a procedência/variações do estudo importado.
- **Laboratório e linguagem:** condições à esquerda, enunciado compacto, três resultados e gráfico antecedem a resolução analítica completa. Foram mantidos os controles de ampliação e os refinamentos pontuais de vocabulário solicitados. O contrato dos dois eixos de distância e das posições de parada está em [m06-distance-contract.md](../architecture/m06-distance-contract.md); a execução M06 não foi iniciada.
- **Pacote de auditoria:** `scripts/package-audit.ps1` usa uma lista explícita de fontes e evidências oficiais. O manifesto final verificado contém 472 arquivos, inclui `.env.example` e exclui `.env.local`; a configuração local permanece no projeto. Artefatos locais de build, testes, dependências e ZIPs anteriores não entram nesse manifesto. Nenhum novo ZIP foi publicado nesta rodada. A revisão automática bloqueou o comando de criação, inspeção e remoção de um ZIP temporário (`blocked by policy`), sem informar motivo mais específico; a inspeção do conteúdo foi limitada ao manifesto.

**Evidência visual da rodada:** [1440×900](evidence/m05/final-light-1440-viewport.png), [1920×1080](evidence/m05/final-light-1920-viewport.png) e [mobile 390 px](evidence/m05/final-light-390-full.png). Na primeira tela desktop, a curva inteira aparece abaixo dos resultados: posição vertical do SVG de 562–887 px em 1440×900 e 552–1012 px em 1920×1080. No mobile não há overflow horizontal e o gráfico, a leitura do ponto e a resolução permanecem acessíveis pela rolagem normal.

**Validação reexecutada após as correções:** `test:math` 26/26, `test:axis` 5/5, `test:catalog` 3/3, `test:navigation` 13/13, `test:glb` 4/4, `test:browser` 47/47, `typecheck` e `build` aprovados. `git diff --check` aprovado. M05 permanece **Em validação**, aguardando homologação final; M06 e M07 permanecem Pendentes.
