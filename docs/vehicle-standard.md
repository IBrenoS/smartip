# SmartTrip — padrão de engenharia tridimensional

## Direção e estado

**Decisão aplicada no M04:** manter quatro identidades comerciais estáveis e produzir modelos próprios no Blender. Polo e Corolla têm geometria inspirada nas versões identificadas; Dolphin e Hilux têm representação aproximada de categoria. Referência visual não equivale a calibração física de uma versão comercial; não atribuir especificações de fabricante sem fonte verificável.

**Existente:** o protótipo [editável](../assets/smarttrip-spk03.blend), seu [GLB](../public/smarttrip-vehicle.glb) e [contrato](../assets/asset-contract.json) permanecem preservados, sem uso na experiência ativa. O catálogo em [lib/vehicle-catalog.ts](../lib/vehicle-catalog.ts) associa quatro perfis a quatro GLBs em `public/vehicles/`, cada um com fonte editável e contrato em `assets/vehicles/<id>/`. A auditoria de origem do protótipo permanece em `docs/technical-research/01-blender-integration/` a `03-asset-export/`. Nova alteração de asset exige validação independente.

## Critérios de qualidade planejados

Proporções automotivas coerentes, superfícies refinadas, topologia adequada, caixas de roda, faróis e lanternas detalhados, portas, capô e divisões estruturais, vidros convincentes, materiais PBR, pivôs independentes, escala métrica, exportação GLB e desempenho adequado no navegador. Avaliar qualidade visual e custo gráfico conjuntamente.

## Contrato por veículo

Cada asset deve ter identificador, versão, origem editável, arquivo GLB, unidades, dimensões verificadas, convenções de eixos, nó raiz, nomes e transformações dos pivôs manipuláveis, raio geométrico de roda, inventário de geometria e materiais, evidência de validação e limitações conhecidas. O contrato atual fixa frente em `+X`; Blender usa `+Z` vertical, enquanto o GLB usa `+Y` vertical. Os pivôs `Wheel_FL`, `Wheel_FR`, `Wheel_RL` e `Wheel_RR` rolam em `−Z` local no Three.js para avanço em `+X`. Os detalhes canônicos e medidas do veículo atual permanecem em [assets/asset-contract.json](../assets/asset-contract.json), sem duplicar o JSON neste documento.

**Separação obrigatória:** dimensões, eixos e identificadores são propriedades verificáveis do asset; massa, `C_rr`, `C_d`, área frontal, eficiências, combustível e carga auxiliar são parâmetros físicos ou energéticos de cenário. Um GLB visualmente inspirado em um veículo real não é automaticamente um modelo cientificamente calibrado. Todo parâmetro físico deverá declarar origem, unidade, versão/condição e incerteza ou limitação.

As fontes e contratos 3D ficam em `assets/`; os modelos servidos ao navegador ficam em `public/`. O catálogo reutiliza `scientific-market-data.ts` como fonte de coeficientes, sem copiá-los. Os manifestos de [Polo](../assets/vehicles/polo-highline-2025/reference-manifest.md), [Corolla](../assets/vehicles/corolla-xei-2025/reference-manifest.md), [Dolphin](../assets/vehicles/byd-dolphin-gs-2025/reference-manifest.md) e [Hilux](../assets/vehicles/hilux-srx-2025/reference-manifest.md) registram origem, licença, método e limites específicos. O GLB de Dolphin e Hilux é aproximado, não uma reprodução comercial homologada.

## Comparação planejada e pendências

Comparar o mesmo veículo em velocidades distintas, veículos diferentes e motorizações diferentes. A visualização de dois cenários simultâneos depende de homologação de desempenho no navegador. Para resultados energéticos, respeitar unidades e bases de comparação: litros e kWh não devem aparecer como equivalentes diretos. Permanecem pendentes o refinamento visual de Dolphin e Hilux, a calibração científica, os pivôs de esterçamento e metas quantitativas de desempenho em dispositivos representativos.
