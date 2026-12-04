# SPK-05 — Simulação cinemática e animação 3D

Data: 2026-12-04. Resultado: **5 testes matemáticos PASS, 10 testes Playwright PASS, 0 FAIL**. As medições de primeiro frame apresentado e tempo exclusivo de GPU estão **BLOCKED**, sem inferência substitutiva. Status individuais: `validation-results.json`.

## Preservação e arquitetura

O novo spike reside em `spikes/05-motion-simulation` e reutiliza Next 16.5.0, React 19.3.1, Three 0.187.0, React Three Fiber 9.8.2 e Drei 10.7.9 do SPK-04. `npm ci` instalou as versões do lockfile sem adicionar dependências ao projeto. Nenhum artefato das etapas anteriores foi modificado. O GLB copiado mede 515.484 bytes e mantém SHA-256 `F24EA6D2B51564D45F9B52B2D3D42BB90DB80CD8FD06861F6F5FEE356332D2C1`; o contrato copiado também tem hash idêntico ao do SPK-04. A inspeção direta confirmou 21 nós, 16 meshes glTF, 24 primitivas, 15.536 vértices, 29.536 triângulos, 7 materiais, nenhum buffer externo e nenhuma extensão obrigatória.

`lib/kinematics.ts` contém equações, validação de entradas e transições puras do relógio. `use-simulation.ts` mantém um único estado físico em ref. `simulation-driver.tsx` avança esse estado com `performance.now()` antes da atualização das rodas e da pista em cada quadro. `vehicle.tsx` carrega o GLB, clona e descarta apenas materiais da instância e aplica o quaternion original combinado ao ângulo em Z local. `environment.tsx` cria a pista relativa. Câmera, diagnóstico, instrumentação, controles e inspector estão em componentes próprios. `studio.tsx` compõe a cena e controla o carregamento.

## Equações e semântica física

Para velocidade `v` em km/h, raio `r = 0,32 m`, tempo simulado `t` e percurso `S`: `u = v/3,6`, `s(t) = min(u·t,S)`, `ω = u/r`, `θz = −s/r`, `N = |θz|/(2π)` e `RPM = 60ω/(2π)`. O estado conserva `θz` acumulado sem arredondamento; só o quaternion visual usa `θz mod 2π`. O sinal negativo é o sentido de rolagem em `+X` no GLB. Tempo real ativo e tempo físico simulado aparecem separadamente. Pausa exclui o intervalo suspenso; a conclusão limita distância e ângulo ao ponto final exato. Velocidade zero é válida e não encerra percurso positivo por si só.

A representação visual mantém o veículo perto da origem e move nove segmentos idênticos de 12 m em `−X`. O deslocamento de cada segmento é calculado com `s mod 12`, usando a mesma distância do motor matemático. As faixas e referências se repetem com o mesmo período, evitando exigir quilômetros de geometria. Essa é uma representação relativa: a distância matemática continua sendo a percorrida pelo veículo. Não há aceleração, frenagem, esterçamento, colisões, aerodinâmica ou consumo.

## Testes executados

- `npm run typecheck`: PASS após a alteração final.
- `npm run build`: PASS após a alteração final.
- `npm run test:math`: 5/5 PASS. Casos A–D conferidos; tolerância matemática de `1e-9` para valores principais. Sequências equivalentes a 30, 60, 120 e 144 FPS, além de intervalos irregulares, resultaram na mesma distância e posição angular dentro das tolerâncias explícitas nos testes.
- `npm run test:browser`: 10/10 PASS no Chrome real. Testes leram quaternions, matrizes, posições dos pivôs, contato de cada pneu, direção das câmeras, frustum após resize, distância física e deslocamento dos segmentos. A tolerância geométrica do asset é `0,001 m`. A sincronização entre evento de pausa e próximo quadro visual é verificada após um quadro; a tolerância de fase usada é `0,05 m`.
- `node scripts/validate-glb.mjs`: 8 comparações binárias PASS. Resultado em `evidence/glb-inspection.json`.

As correções da auditoria do SPK-04 estão discriminadas em `audit-fixes.md`. A URL em edição não dispara carga; falha limpa as referências da cena e a URL válida recupera o asset. O controle coletivo modifica os quatro quaternions efetivos e a restauração recupera as matrizes originais. Vistas lateral, frontal e superior têm direção ortográfica exata; o frustum acompanha o resize. Os testes manuais herdados do SPK-04 continuam passando.

## Desempenho e comparação com SPK-04

Medição em Chrome Headless 158, Windows, ANGLE/D3D11 sobre NVIDIA GeForce GTX 1050 Ti, WebGL 2, viewport 1600×900, DPR 1 e build de produção. Três janelas de `requestAnimationFrame` de 5 s, com Canvas em renderização contínua (`frameloop="always"`): repouso, simulação a 36 km/h e interação orbital durante a simulação.

| Condição | FPS médio observado | p95 por intervalo | Draw calls | Triângulos renderizados |
| --- | ---: | ---: | ---: | ---: |
| Repouso SPK-05 | 60,00 | 16,8 ms | 70 | 59.154 |
| Simulação SPK-05 | 60,00 | 16,8 ms | 69 | 59.132 |
| Câmera durante simulação SPK-05 | 60,00 | 16,8 ms | 98 | 59.270 |
| Referência SPK-04 em repouso | 60,00 | 16,8 ms | 50 | 59.074 |

Os intervalos `requestAnimationFrame` ficaram próximos do limite de atualização do navegador nas condições medidas, sem quedas acima de 33,3 ms na amostra final. **Isso não prova tempo exclusivo de GPU nem garante 60 FPS em outros dispositivos.** A pista elevou draw calls em 20 no quadro de repouso e em até 48 no quadro observado durante a câmera, em comparação com a referência do SPK-04. Parte da variação entre condições decorre de culling e passes de sombra; triângulos renderizados incluem a cena e passes adicionais, não são a topologia do GLB. O download local do GLB levou 24,9 ms; requisição até `asset-ready`, 311,3 ms; navegação até interface pronta, 1.233 ms. Detalhes e distribuição estão em `performance-report.json`.

**Renderização sob demanda:** foi avaliada como alternativa para repouso. O relógio atual avança no loop de renderização, e alternar `frameloop` exigiria invalidação explícita e testes específicos nas transições pronto/pausado/retomado. Foi mantida renderização contínua para preservar previsibilidade e comparação direta com o SPK-04. Essa otimização permanece pendente, sem alegação de economia medida.

## Evidências visuais e problemas observados

As imagens em `evidence/` mostram estado pronto, deslocamento, pausa, retomada, conclusão, fórmulas, diagnóstico e vista superior. `evidence/motion-demo.webm` registra a interação real. O veículo mantém a silhueta e os materiais observados no SPK-04; as diferenças de reflexo decorrem do ambiente de iluminação do navegador, sem alteração do GLB. O console do percurso válido registrou **zero erros** e um aviso de depreciação `THREE.Clock` vindo do stack Three/R3F. O aviso de `PCFSoftShadowMap` observado no SPK-04 deixou de ocorrer após configurar `PCFShadowMap` explicitamente.

## Limites e compatibilidade posterior

O primeiro frame efetivamente apresentado pela GPU e o tempo exclusivo de GPU por frame são **BLOCKED** com a instrumentação disponível. O descarte dos materiais clonados está implementado e foi verificado em código e por recuperação funcional após falha; não houve perfil de memória prolongado. As geometrias do cache do loader não são descartadas pela instância. A pista modular foi validada pela regra de fase e por capturas em deslocamento, mas não por comparação pixel a pixel no ponto exato da reciclagem. A fidelidade visual em outras GPUs e navegadores não foi testada.

O estado matemático e o rig preservam a convenção `+X` frente, `+Y` vertical e eixo Z local para as quatro rodas, fornecendo uma base isolada para estudos posteriores. Este spike não implementa dinâmica veicular completa, otimização por derivadas nem SPK-06.
