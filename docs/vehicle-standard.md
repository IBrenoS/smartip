# SmartTrip — padrão de engenharia tridimensional

## Direção e estado

**Decisão aprovada:** produzir modelos próprios no Blender, usando automóveis reais como referências visuais, refinar progressivamente o veículo existente e desenvolver modelos distintos. A seleção definitiva de automóveis está pendente. Referência visual não equivale a calibração física de uma versão comercial; não atribuir especificações de fabricante sem fonte verificável.

**Existente:** [modelo editável](../assets/smarttrip-spk03.blend), [GLB ativo](../public/smarttrip-vehicle.glb), [contrato geométrico](../assets/asset-contract.json), carregamento e inspeção em Three.js/React Three Fiber e rotação independente das quatro rodas. As validações históricas estão em `docs/technical-research/03-asset-export/`, `04-web-integration/` e `05-motion-simulation/`; o relatório de consolidação está em [docs/validation/consolidation-report.md](validation/consolidation-report.md). Esses registros descrevem as respectivas etapas e não substituem nova homologação após alterar o asset.

## Critérios de qualidade planejados

Proporções automotivas coerentes, superfícies refinadas, topologia adequada, caixas de roda, faróis e lanternas detalhados, portas, capô e divisões estruturais, vidros convincentes, materiais PBR, pivôs independentes, escala métrica, exportação GLB e desempenho adequado no navegador. Avaliar qualidade visual e custo gráfico conjuntamente.

## Contrato por veículo

Cada asset deve ter identificador, versão, origem editável, arquivo GLB, unidades, dimensões verificadas, convenções de eixos, nó raiz, nomes e transformações dos pivôs manipuláveis, raio geométrico de roda, inventário de geometria e materiais, evidência de validação e limitações conhecidas. O contrato atual fixa frente em `+X`; Blender usa `+Z` vertical, enquanto o GLB usa `+Y` vertical. Os pivôs `Wheel_FL`, `Wheel_FR`, `Wheel_RL` e `Wheel_RR` rolam em `−Z` local no Three.js para avanço em `+X`. Os detalhes canônicos e medidas do veículo atual permanecem em [assets/asset-contract.json](../assets/asset-contract.json), sem duplicar o JSON neste documento.

**Separação obrigatória:** dimensões, eixos e identificadores são propriedades verificáveis do asset; massa, `C_rr`, `C_d`, área frontal, eficiências, combustível e carga auxiliar são parâmetros físicos ou energéticos de cenário. Um GLB visualmente inspirado em um veículo real não é automaticamente um modelo cientificamente calibrado. Todo parâmetro físico deverá declarar origem, unidade, versão/condição e incerteza ou limitação.

As fontes e contratos 3D ficam em `assets/`; os modelos servidos ao navegador ficam em `public/`. O catálogo futuro deve reutilizar o mesmo motor físico, matemático e 3D, mas sua arquitetura não é antecipada por esta entrega.

## Comparação planejada e pendências

Comparar o mesmo veículo em velocidades distintas, veículos diferentes e motorizações diferentes. A visualização de dois cenários simultâneos depende de homologação de desempenho no navegador. Para resultados energéticos, respeitar unidades e bases de comparação: litros e kWh não devem aparecer como equivalentes diretos. Permanecem pendentes o catálogo final, as versões de referência, a calibração científica e metas quantitativas de desempenho.
