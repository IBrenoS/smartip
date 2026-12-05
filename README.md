# SmartTrip — Simulation Lab

Única aplicação ativa do SmartTrip. Usa o veículo GLB homologado para inspeção tridimensional e simulação cinemática de velocidade constante. O veículo permanece próximo à origem enquanto a pista modular se desloca em −X.

## Executar e validar

Requer Node.js 24. As versões das dependências permanecem fixadas em `package-lock.json`.

```powershell
cd D:\smartip\simulation-lab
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

Playwright usa Chrome e `next start` na porta 3215. O teste de evidências escreve novas capturas em `evidence/` e o relatório `performance-report.json`. Evidências das investigações anteriores estão em `../docs/technical-research/`.

## Arquitetura e contrato

- `lib/kinematics.ts`: equações e transições puras do relógio, sem React ou Three.
- `lib/use-simulation.ts` e `components/simulation-driver.tsx`: estado físico único, atualizado por `performance.now()`.
- `components/vehicle.tsx`: GLB, rig e rotação das rodas. `components/environment.tsx`: pista modular relativa.
- `components/camera-rig.tsx`: vistas e controles orbitais. `components/studio.tsx`: composição e ciclo de carregamento.
- `components/control-panel.tsx`, `components/inspector-panel.tsx`, `components/diagnostics.tsx` e `components/performance-monitor.tsx`: interface, telemetria e inspeção.
- `assets/asset-contract.json`: referência das dimensões e do raio físico. `public/smarttrip-vehicle.glb`: única cópia ativa para o navegador.

O modelo editável atual é `assets/smarttrip-spk03.blend`. A entrada `assets/smarttrip-spk02.blend` permite reproduzir o exportador histórico `assets/smarttrip_spk03.py`. Execute o script Blender com `--output-dir` apontando para um diretório isolado; ele não deve substituir o GLB ativo. O raio do motor vem do contrato. Somente o asset local homologado, com geometria correspondente ao contrato, habilita a simulação; URLs diferentes continuam disponíveis para inspeção.

`window.__smarttrip` é exposto apenas em `?diagnostics=1` para testes e diagnóstico. A interface e a simulação não dependem dessa variável global.

Modelo: pista plana, velocidade constante, rolamento ideal sem deslizamento, sem aceleração, frenagem, esterçamento, colisões, aerodinâmica ou consumo. Velocidade zero mantém o cenário parado até o reinício. O estado conserva a posição angular acumulada; somente a rotação visual usa o ângulo módulo 2π. A interface arredonda valores apenas na apresentação.
