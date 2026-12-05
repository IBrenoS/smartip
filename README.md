# SmartTrip

Única aplicação ativa do SmartTrip, localizada na raiz do repositório. Usa o veículo GLB homologado para inspeção tridimensional e simulação cinemática de velocidade constante. O veículo permanece próximo à origem enquanto a pista modular se desloca em −X. Consumo, otimização e comparação estão planejados, conforme os documentos oficiais.

## Documentação oficial

- [Visão do produto](docs/product-vision.md): propósito, escopo, ambientes e estado das funcionalidades.
- [Fundamentação física](docs/physical-foundation.md): hipóteses, cinemática e forças do Incremento 01.
- [Fundamentação matemática](docs/mathematical-foundation.md): modelo proposto, unidades, derivadas e validação.
- [Padrão de veículos 3D](docs/vehicle-standard.md): qualidade, contrato de asset e catálogo planejado.
- [Planejamento incremental](docs/development-roadmap.md): frentes de trabalho, sequência proposta e homologação.

Relatórios e capturas de etapas anteriores permanecem em `docs/technical-research/` e `docs/validation/` como evidência histórica; caminhos antigos nesses registros indicam a localização à época.

## Executar e validar

Requer Node.js 24. As versões das dependências permanecem fixadas em `package-lock.json`.

```powershell
cd D:\smartip
npm ci
npm run dev
```

Abra `http://localhost:3000`. Para validar:

```powershell
npm run typecheck
npm run build
npm run test:math
npm run test:browser
node scripts/validate-glb.mjs
```

Playwright usa Chrome e `next start` na porta 3215. O teste de evidências escreve novas capturas em `evidence/` e o relatório `performance-report.json`. Evidências das investigações anteriores estão em `docs/technical-research/`.

## Arquitetura e contrato

- `lib/kinematics.ts`: equações e transições puras do relógio, sem React ou Three.
- `lib/use-simulation.ts` e `components/simulation-driver.tsx`: estado físico único, atualizado por `performance.now()`.
- `components/vehicle.tsx`: GLB, rig e rotação das rodas. `components/environment.tsx`: pista modular relativa.
- `components/camera-rig.tsx`: vistas e controles orbitais. `components/studio.tsx`: composição e ciclo de carregamento.
- `components/control-panel.tsx`, `components/inspector-panel.tsx`, `components/diagnostics.tsx` e `components/performance-monitor.tsx`: interface, telemetria e inspeção.
- `assets/asset-contract.json`: referência das dimensões e do raio físico. `public/smarttrip-vehicle.glb`: única cópia ativa para o navegador.

O modelo editável atual é `assets/smarttrip-spk03.blend`. A entrada `assets/smarttrip-spk02.blend` permite reproduzir o exportador histórico `assets/smarttrip_spk03.py`. Execute o script Blender com `--output-dir` apontando para um diretório isolado; ele não deve substituir o GLB ativo. O raio do motor vem do contrato. Somente o asset local homologado, com geometria correspondente ao contrato, habilita a simulação; URLs diferentes continuam disponíveis para inspeção.

`window.__smarttrip` é exposto apenas em `?diagnostics=1` para testes e diagnóstico. A interface e a simulação não dependem dessa variável global.

Modelo atual: pista plana, velocidade constante positiva, rolamento e arrasto aproximados sem vento, sem aceleração, frenagem, esterçamento, colisões, CFD ou consumo. O perfil físico genérico é hipotético e não calibrado. Velocidade zero mantém o cenário cinemático parado até o reinício e fica fora do domínio do equilíbrio físico em movimento. O estado conserva a posição angular acumulada; somente a rotação visual usa o ângulo módulo 2π. A interface arredonda valores apenas na apresentação. Consulte o [contrato físico](docs/validation/physics-parameters.md), o [relatório de validação](docs/validation/physics-lab-report.md) e o [relatório de desempenho](docs/validation/physics-performance.md).
