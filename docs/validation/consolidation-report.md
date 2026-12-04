# Consolidação arquitetural do Simulation Lab

Data: 2026-12-04. Aplicação ativa: `simulation-lab/`.

## Diagnóstico das implementações

O pacote 04 fornecia carregamento e inspeção do GLB, quatro pivôs controláveis, OrbitControls, vistas técnicas, camadas de diagnóstico, recuperação de falha e testes de cena. O pacote 05 preservava essas funções e acrescentava motor cinemático puro, relógio monotônico, pista modular, controle de velocidade, distância e escala temporal, transições iniciar/pausar/retomar/reiniciar/concluir, telemetria e demonstração matemática. A separação em componentes do 05 substitui o `studio.tsx` concentrado do 04.

As dependências e versões declaradas nos dois `package.json` eram iguais. Arquivos exclusivos do 04 eram 11 capturas e um vídeo de interação, preservados em `docs/technical-research/04-web-integration/evidence/`. O 05 acrescentava oito componentes especializados, três módulos de simulação, testes matemáticos e de movimento, evidências e relatório próprios. Os arquivos compartilhados de layout, estilo, testes de veículo, configuração Playwright e documentação diferiam; a versão 05 foi a base. O GLB dos pacotes 03, 04 e 05 tinha o mesmo SHA-256. Não foi identificada funcionalidade exclusiva do 04 ausente no 05 após execução dos testes de cena herdados.

## Correções na aplicação consolidada

- Raio padrão obtido de `assets/asset-contract.json`; a geometria efetiva carregada é comparada com dimensões, pivôs, raio e inventário do contrato. A cinemática exige a URL local homologada.
- O estado `completed` entrega exatamente a distância configurada, restante zero, progresso 100% e ângulo final `−S/r`. Cálculos intermediários continuam sem arredondamento.
- Telemetria distingue velocidade configurada, velocidade angular do cenário, rotação efetiva e escala temporal. A rotação efetiva mostra zero em pronto, pausado e concluído.
- O rótulo das vistas ortográficas informa quando a órbita retirou a câmera do eixo técnico; a restauração recupera a orientação exata.
- `window.__smarttrip` só é publicada com `?diagnostics=1`. Os testes usam esse modo e as funcionalidades não leem a variável para operar.
- Pacote, metadados, título, README e caminhos de testes foram atualizados para Simulation Lab.

## Validações executadas

### Instalação pelo lockfile

`npm ci --no-audit --no-fund`: PASS, 96 pacotes instalados.

### Typecheck

`npm run typecheck`: PASS após correção do cálculo de progresso. `npm run build` repetiu a checagem TypeScript após a alteração final de código de produção.

### Build de produção

`npm run build`: PASS após as alterações finais de produção e contrato. Rota `/` pré-renderizada.

### Matemática

`npm run test:math`: 6/6 PASS. Inclui regressão 1 km/h por 27 m, outros três percursos com resíduos de ponto flutuante, tempo, pausas, reinício e escalas temporais.

### GLB binário

`node scripts/validate-glb.mjs`: 8/8 PASS. SHA-256 `F24EA6D2B51564D45F9B52B2D3D42BB90DB80CD8FD06861F6F5FEE356332D2C1`, 515.484 bytes, 21 nós, 16 meshes, 29.536 triângulos, 15.536 vértices, 7 materiais, sem buffers externos.

### Navegador real

Chrome via Playwright em build de produção: a primeira execução teve 10/11 PASS; o único erro era o caminho antigo do relatório de desempenho. Após a correção, a execução final de `npm run test:browser` passou 13/13 testes, incluindo o bloqueio cinemático de URL alternativa e a instrumentação global opt-in. As capturas atuais estão em `simulation-lab/evidence/`; `01-pronto.png` foi inspecionada visualmente.

### Assets e scripts

Blender 5.2.1 abriu `assets/smarttrip-spk03.blend` e confirmou `Vehicle_Root` e 21 objetos. `ast.parse` aceitou o exportador Python após trocar caminhos absolutos por `assets/` e exigir `--output-dir` isolado. A cadeia completa de exportação/reimportação não foi reexecutada, pois regeneraria o veículo durante esta consolidação; sua reprodutibilidade integral permanece pendente.

## Histórico Git e recuperação

O Git do pacote 04 tinha `main` em `06e85db`, alinhado a `origin/main`. Havia `next-env.d.ts` modificado e `AGENTS.md` não rastreado; ambos foram salvos no ponto de recuperação antes da movimentação. O pacote 05 não tinha `.git`. O diretório `.git` do 04 foi movido intacto para a raiz do SmartTrip. Nenhum push foi realizado.

Após a validação, as cinco pastas experimentais foram movidas para `D:\smartip-recovery\2026-12-04-consolidation\spikes-original/`; a pasta `spikes/` foi removida da raiz. Os artefatos antigos continuam recuperáveis, mas há uma única aplicação executável na árvore do projeto.

Antes de movimentar os pacotes, `D:\smartip-recovery\2026-12-04-consolidation\spk04-history.bundle` foi criado e verificado com `git bundle verify`; SHA-256 `BCE72BD2EFE8FE36A9DB7C2DD4FC35E0E7422DA4289F5C5BC6849610602C9769`. `project-sources.zip` guarda os cinco pacotes sem caches instalados; SHA-256 `7DAFE71762994314EA1AC66E8F8829312994E83D5A1FA3BF522E001D4DCA1504`.

## Limitações reais

Medições de primeiro frame apresentado e tempo exclusivo de GPU continuam indisponíveis. A inspeção visual atual cobriu a captura inicial em Chrome; outros dispositivos e GPUs não foram reavaliados. A geometria e a URL são validadas antes da cinemática, mas o navegador não calcula o SHA-256 de cada GLB carregado em tempo de execução; o script binário verifica o arquivo local no processo de validação.
