# SmartTrip

Laboratório interativo de otimização de deslocamentos, projeto de Cálculo de Uma Variável. A aplicação integra quatro perfis comerciais e quatro modelos 3D próprios: Polo Highline e Corolla XEi são modelos inspirados nas versões 2025; Dolphin GS e Hilux SRX são representações aproximadas, identificadas na interface. O motor calcula estimativas de consumo e custo em movimento uniforme e alimenta o laboratório de otimização matemática. Trajetos urbanos e trânsito dinâmico estão planejados, conforme [roadmap](docs/development-roadmap.md).

## Executar

Requer Node.js 24. Com dependências instaladas por `npm ci`:

```powershell
npm run dev
```

Acesse `http://localhost:3000`. Ambientes: Visão geral, Veículos, Simulação, Matemática, Comparação e Apresentação. Matemática contém o laboratório M03; Comparação e Apresentação continuam preparatórios. O [guia de requisitos acadêmicos](docs/academic-requirements.md) distingue o que ainda precisa ser comprovado.

## Validar

```powershell
npm run typecheck
npm run build
npm run test:math
npm run test:axis
npm run test:catalog
npm run test:browser
npm run test:glb
```

Playwright usa Chrome e `next start` na porta 3215. Relatórios gerados ficam em `test-results/`; evidências de validação ficam em `docs/validation/evidence/`. `?diagnostics=1` expõe `window.__smarttrip` somente em desenvolvimento para inspeção automatizada; a interface e o motor não dependem dela.

## Contratos

`lib/kinematics.ts`, `lib/physics.ts` e `lib/energy.ts` contêm motores puros. `lib/vehicle-catalog.ts` associa identidades, contratos e GLBs em `assets/vehicles/<id>/` e `public/vehicles/<id>.glb` aos perfis comerciais de `lib/scientific-market-data.ts`, sem duplicar coeficientes. `components/scenario-provider.tsx` mantém seleção de catálogo, estudo confirmado e simulação separados; `components/vehicle.tsx` representa a rotação de rodas pelo raio do contrato; `components/studio.tsx` compõe a simulação.

Os arquivos `assets/asset-contract.json`, `public/smarttrip-vehicle.glb`, `assets/smarttrip-spk03.blend` e `assets/smarttrip_spk03.py` permanecem preservados exclusivamente como registro histórico do protótipo experimental inicial, sem uso na experiência ativa. Veja [modelo energético](docs/architecture/energy-model.md) e [padrão veicular](docs/vehicle-standard.md).
