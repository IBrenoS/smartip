# Physics Lab — desempenho

Medição em Chrome headless de produção, 1600×900, DPR 1, no mesmo host da validação anterior. Duas janelas de 3 s em repouso, primeiro com os três vetores de força padrão ativados, depois desativados. `requestAnimationFrame` mediu intervalos de agendamento; `WebGLRenderer.info.render` forneceu draw calls e triângulos do quadro. O teste está em `tests/physics.spec.ts`; números completos em `physics-performance.json`.

| Condição | Amostras | Média por intervalo | FPS estimado | p95 | Draw calls | Triângulos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vetores ativados | 181 | 16,666 ms | 60,001 | 16,8 ms | 76 | 59.184 |
| Vetores desativados | 175 | 17,142 ms | 58,335 | 16,8 ms | 70 | 59.154 |
| Consolidado anterior, repouso | 300 | 16,666 ms | 60,002 | 16,8 ms | 70 | 59.154 |

**PASS:** o custo geométrico adicional dos três vetores medidos é 6 draw calls e 30 triângulos. **Limite:** a janela sem vetores teve média de 58,335 fps, apesar de p95 de 16,8 ms; a diferença entre janelas curtas não sustenta conclusão de regressão ou ganho de cadência. A comparação é indicativa, não um benchmark controlado de tempo GPU. O teste de efeitos adicionais (fluxo e plano frontal) verificou presença e alternância funcional, mas não integrou a janela de desempenho acima. **BLOCKED:** tempo GPU, tempo da primeira apresentação e impacto em dispositivos móveis não foram medidos. Não há meta quantitativa homologada para aprovar dois cenários simultâneos.
