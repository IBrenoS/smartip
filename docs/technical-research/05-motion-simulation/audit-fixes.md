# Correções herdadas do SPK-04

| Ponto da auditoria | Correção no SPK-05 | Evidência |
| --- | --- | --- |
| `studio.tsx` concentrava carregamento, câmera, rig, UI, diagnóstico e desempenho | Separação em `vehicle`, `environment`, `camera-rig`, `diagnostics`, `control-panel`, `inspector-panel`, `performance-monitor`, `simulation-driver` e `use-simulation` | Código e build TypeScript |
| URL em edição era a URL carregada | `draftUrl` e `loadedUrl` independentes; botão explícito inicia carga | `motion.spec.ts`: edição sem carga |
| Referência obsoleta após falha | Cena, métricas e `window.__smarttrip` limpos no erro; recuperação testada com URL válida | `motion.spec.ts`: falha e recuperação |
| Materiais clonados sem descarte | `Vehicle` descarta somente os materiais clonados ao desmontar; geometrias permanecem no cache de `useGLTF` | `components/vehicle.tsx` |
| Vistas técnicas tinham inclinação | Câmeras ortográficas nos eixos exatos; frustum recalculado no resize sem alterar escala do veículo | `motion.spec.ts`: direções e aspect ratio |
| Slider coletivo podia divergir dos individuais | O valor coletivo é derivado dos quatro valores; mostra `Misto` quando são diferentes | `control-panel.tsx`; teste de quaternions dos quatro pivôs |
| Testes conferiam valores HTML sem verificar cena | Testes leem quaternions, matrizes, origens, contato de cada pneu, câmeras e pista | `tests/motion.spec.ts` |

Nenhum arquivo dos SPK-01 a SPK-04 foi modificado. O GLB e o contrato usados no SPK-05 são cópias íntegras.
