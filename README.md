# SmartTrip

Laboratório interativo de otimização de deslocamentos, projeto de Cálculo de Uma Variável. A aplicação da raiz apresenta hoje um protótipo GLB experimental, simulação de movimento uniforme e estimativas de consumo e custo por perfil energético. Otimização, trajetos urbanos e trânsito dinâmico estão planejados, conforme [roadmap](docs/development-roadmap.md).

## Executar

Requer Node.js 24. Com dependências instaladas por `npm ci`:

```powershell
npm run dev
```

Acesse `http://localhost:3000`. Ambientes: Visão geral, Veículos, Simulação, Matemática, Comparação e Apresentação. Os três últimos são preparatórios. O [guia de requisitos acadêmicos](docs/academic-requirements.md) distingue o que ainda precisa ser comprovado.

## Validar

```powershell
npm run typecheck
npm run build
npm run test:math
npm run test:axis
npm run test:browser
node scripts/validate-glb.mjs
```

Playwright usa Chrome e `next start` na porta 3215. Relatórios gerados ficam em `test-results/`; evidências atuais do M01 ficam em `docs/validation/evidence/m01/` e são ignoradas pelo Git. `?diagnostics=1` expõe `window.__smarttrip` somente em desenvolvimento para inspeção automatizada; a interface e o motor não dependem dela.

## Contratos

`lib/kinematics.ts`, `lib/physics.ts` e `lib/energy.ts` contêm motores puros. `components/scenario-provider.tsx` mantém o cenário da sessão; `components/vehicle.tsx` representa a rotação de rodas; `components/studio.tsx` compõe a simulação. [Contrato do asset](assets/asset-contract.json), [GLB ativo](public/smarttrip-vehicle.glb) e [modelo editável](assets/smarttrip-spk03.blend) são fontes distintas. `assets/smarttrip_spk03.py` usa `assets/smarttrip-spk02.blend` e exige `--output-dir` isolado para reproduzir a exportação histórica; não substitua o GLB ativo sem nova validação. [Dados científicos e de mercado](lib/scientific-market-data.ts) são um snapshot local com proveniência; preços não são atualizados automaticamente. Veja [modelo energético](docs/architecture/energy-model.md) e [padrão veicular](docs/vehicle-standard.md).
