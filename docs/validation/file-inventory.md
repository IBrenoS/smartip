# Inventário da consolidação

| Origem | Destino ou decisão | Motivo |
| --- | --- | --- |
| `spikes/05-motion-simulation/{app,components,lib,scripts,tests}` | `simulation-lab/` | Base funcional mais completa, preservando separação de responsabilidades. |
| `spikes/05-motion-simulation/public/smarttrip-vehicle.glb` | `simulation-lab/public/` | Única cópia ativa do GLB homologado, hash preservado. |
| `spikes/03-asset-export/smarttrip-spk03.blend` | `simulation-lab/assets/` | Modelo editável correspondente ao GLB atual. |
| `spikes/02-vehicle-prototype/smarttrip-spk02.blend` | `simulation-lab/assets/` | Entrada necessária para o exportador histórico. |
| `spikes/03-asset-export/smarttrip_spk03.py` | `simulation-lab/assets/` | Exportação e validação geométrica reutilizáveis; caminhos corrigidos e saída isolada. |
| Contrato do pacote 05 | `simulation-lab/assets/asset-contract.json` | Fonte das dimensões e do raio; caminho interno atualizado. |
| Relatórios, resultados, imagens e vídeos das etapas 01–05 | `docs/technical-research/<etapa>/` | Evidência histórica preservada fora da aplicação ativa. |
| Relatório de desempenho e capturas atuais | `simulation-lab/performance-report.json` e `simulation-lab/evidence/` | Evidências da aplicação consolidada em execução. |
| Código e GLBs redundantes dos pacotes 03 e 04 | Arquivo de recuperação externo; removidos da arquitetura ativa | O código equivalente está no 05, e as evidências exclusivas foram preservadas. |
| Scripts e modelos anteriores da etapa 01, script da etapa 02 | Arquivo de recuperação externo | Não são necessários para editar ou exportar o asset atual; os relatórios e evidências permanecem em `docs/`. |
| `node_modules`, `.next`, `test-results`, `tsconfig.tsbuildinfo` antigos | Fora da arquitetura ativa | Artefatos regeneráveis. |
| `spikes/05-motion-simulation.zip` | Arquivo de recuperação externo | Cópia redundante após a consolidação. |

As referências a caminhos antigos nos relatórios históricos registram o ambiente da investigação original e não são instruções de execução atuais.
