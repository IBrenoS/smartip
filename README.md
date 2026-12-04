# SmartTrip — Vehicle Studio (SPK-04)

Spike isolado de integração web do `smarttrip-vehicle.glb` do SPK-03. Renderiza o GLB real em escala métrica, com inspeção da hierarquia, câmeras, camadas de diagnóstico e controle manual independente das quatro rodas. Não há backend, banco, autenticação, assets externos nem motor físico.

## Ambiente verificado

- Windows 10/11 identificado pelo Chrome como `Windows NT 10.0`; Node.js 24.12.0; npm 11.6.2.
- Next.js 16.5.0, React/React DOM 19.3.1, Three.js 0.187.0, React Three Fiber 9.8.2, Drei 10.7.9, TypeScript 7.0.2 e Playwright 1.65.2. Versões exatas resolvidas no `package-lock.json`.
- Chrome 158.0.8127.108 instalado; a automação identificou `HeadlessChrome/158.0.0.0`.

## Executar

```powershell
cd D:\smartip\spikes\04-web-integration
npm ci
npm run dev
```

Acesse `http://localhost:3000`. Para executar a versão de produção e os testes:

```powershell
npm run typecheck
npm run build
npm test
```

Os testes Playwright iniciam `next start` na porta 3214 e usam o canal Chrome instalado. `node scripts/validate-glb.mjs` confere a estrutura binária e o contrato diretamente no arquivo copiado.

## Uso

- Selecione uma das cinco vistas. Lateral, frontal e superior usam câmera ortográfica. Arraste no canvas para orbitar e use a roda do mouse para zoom. **Restaurar câmera** reenquadra o asset.
- Habilite wireframe, grade, eixos e bounding box no painel esquerdo.
- Cada slider aplica `−ângulo` ao eixo Z **local** do respectivo pivô, sem alterar a posição original. Os botões restauram uma roda ou todas; o controle conjunto aplica o mesmo ângulo às quatro.
- O painel direito mede a cena Three.js carregada e lê a quantidade de meshes e primitivas do documento glTF recebido pelo loader. O renderer mede draw calls e triângulos submetidos no quadro atual.
- Para testar uma falha, altere a URL do GLB e clique **Carregar URL**. O estado de erro aparece na interface.

## Arquivos de auditoria

- `asset-contract.json` e `public/smarttrip-vehicle.glb`: cópias íntegras do SPK-03.
- `validation-results.json`: 18 verificações funcionais e status individual.
- `validation-report.md`: diagnóstico, resultados, diferenças visuais e limites.
- `performance-report.json`: medição observada em Chrome, com condições e distribuições.
- `evidence/`: inspeção binária, capturas reais e demonstração `.webm`.

O asset permanece experimental. O código não altera o GLB nem os artefatos SPK-01 a SPK-03.
