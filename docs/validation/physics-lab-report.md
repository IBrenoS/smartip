# Physics Lab — validação do Incremento 01

Validação: 2026-12-04 a 2026-12-05. Aplicação ativa: raiz do repositório. Evidências: `docs/validation/evidence/`; medição: `docs/validation/physics-performance.json`.

## Implementação e decisões

- **PASS** — Motor puro em `lib/physics.ts`, separado de React e Three.js; conversão reaproveitada de `lib/kinematics.ts`. Parâmetros validados e independentes do contrato geométrico.
- **PASS** — Velocidade e distância do cenário cinemático são únicas. O resultado físico deriva delas e dos parâmetros experimentais; gráficos, indicadores, equações e vetores consomem o mesmo resultado ou a mesma função pura. Trabalho acumulado deriva da distância de `sample(simulation)`.
- **PASS** — Controles de cenário bloqueados em execução, pausa e conclusão; representação 3D continua alternável. Reinício preserva parâmetros e permite novo cenário. Velocidade zero conserva a cinemática e exibe `stationary` no módulo físico.
- **PASS** — Vetores usam +X/−X, escala visual 250 N/m e limite de 2,5 m. A resultante de rolamento aparece uma vez junto aos pneus. Área frontal e fluxo ilustrativos são selecionáveis. O GLB não foi modificado.
- **PASS** — Equações dinâmicas mostram variáveis, substituição, intermediários, unidade e interpretação. Gráficos SVG derivam de amostras calculadas pelo motor, com marcador da velocidade configurada.
- **PASS** — Rotação física e rotação por tempo real de reprodução são distinguidas na telemetria; a segunda considera a escala temporal.

## Verificações após a alteração final

| Verificação | Resultado | Evidência |
| --- | --- | --- |
| `npm run typecheck` | PASS | Sem erros TypeScript |
| `npm run build` | PASS | Compilação e geração da rota `/` |
| `npm run test:math` | PASS | 10 testes, incluindo A/B/C, propriedades, inválidos, pausa e domínio zero |
| `node scripts/validate-glb.mjs` | PASS | Hash, 21 nós, 16 meshes, 29.536 triângulos e demais invariantes |
| `npx playwright test tests/physics.spec.ts tests/motion.spec.ts tests/vehicle.spec.ts` | PASS anterior ainda válido para o veículo | 13 testes; 3 de `vehicle.spec.ts` não repetidos após ajuste restrito à telemetria e visibilidade condicional dos vetores |
| `npx playwright test tests/physics.spec.ts tests/motion.spec.ts` | PASS após alteração final da aplicação | 10 testes de propriedades reais da cena, câmera, rodas, pista, estados e recuperação de erro |
| `npx playwright test tests/physics.spec.ts --grep "compartilha cenário"` | PASS após ampliar o teste | 1 teste que também verifica alteração de massa e atualização real da curva |

Capturas: `physics-36.png`, `physics-72-effects.png`, `physics-mass-2000.png`, `physics-paused.png`, `physics-complete.png`. Vídeo: `physics-lab.webm` (alteração de velocidade e massa, seleção de fenômenos, restauração, início, pausa, retomada e conclusão). As imagens foram inspecionadas visualmente; os testes 3D também consultam direção, força e comprimento dos objetos da cena, não apenas texto.

## Limites e pendências

- **BLOCKED — calibração científica:** perfil hipotético sem medição, incerteza ou validação por veículo real. Correção algébrica não comprova previsão física fora das hipóteses.
- **BLOCKED — apresentação de frame/GPU:** intervalos de `requestAnimationFrame` não medem tempo exclusivo da GPU nem primeira apresentação. Não foram usados como tais.
- **BLOCKED — depreciação `THREE.Clock`:** aviso histórico vem da cadeia Three/R3F; o código da aplicação usa `performance.now()` e não instancia `THREE.Clock`. Trocar dependências indiscriminadamente excederia o incremento.
- **Pendente — renderização sob demanda em repouso:** o Canvas existente usa `frameloop="always"`; mudar isso exige coordenar OrbitControls, câmera, pista e telemetria. Não foi alterado sem cobertura de regressão específica.
- **Pendente — Design System e organização da informação:** esta entrega mantém os painéis existentes e acrescenta um grupo experimental. A frente de UX/UI definirá a organização definitiva.
