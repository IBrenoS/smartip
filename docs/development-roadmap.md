# SmartTrip — planejamento incremental

## Ponto de partida e regra de evolução

A investigação tecnológica inicial estabeleceu integração com Blender, produção de asset próprio, exportação GLB, renderização web com Three.js/React Three Fiber, cinemática controlada matematicamente e aplicação consolidada na raiz. A [visão do produto](product-vision.md) define o escopo; a [fundamentação física](physical-foundation.md), a [fundamentação matemática](mathematical-foundation.md) e o [padrão 3D](vehicle-standard.md) orientam os incrementos. Os relatórios em `docs/technical-research/` e `docs/validation/` são evidências históricas, preservadas sem reescrever seus caminhos de origem.

**Decisão aprovada:** evoluir a aplicação existente de modo incremental, preservando funções homologadas. Nenhum módulo ou arquitetura de catálogo é implementado pela consolidação documental. Sequência e marcos abaixo são planejamento, sujeitos à validação por incremento, não comprovação de funcionalidades existentes.

## Três frentes de desenvolvimento

| Frente | Trabalhos planejados | Dependências relevantes |
| --- | --- | --- |
| Engenharia física e matemática | Representar fenômenos e forças; modelar e validar consumo; implementar motor de otimização; demonstrar resolução analítica; fazer análise comparativa | Parâmetros com unidades e origem; domínio e limites; motor único de resultados |
| Engenharia tridimensional | Definir catálogo; refinar veículo existente; padronizar contratos; produzir modelos; refinar ambientes; otimizar gráficos | Contrato por asset; verificação de geometria e pivôs; orçamento de desempenho |
| Engenharia de produto e design | Pesquisar referências; definir arquitetura da informação e fluxos; criar wireframes, identidade visual e Design System; prototipar no Figma; implementar e executar Design QA | Começar antes de completar todos os módulos; validar clareza do raciocínio matemático |

A experiência deve transmitir engenharia, precisão, sofisticação e clareza. Evitar excesso de cartões, contornos, informação simultânea e efeitos sem função. Os cinco ambientes da visão são módulos conceituais; telas e navegação permanecem decisão de UX/UI.

## Sequência proposta para próximos incrementos

1. Definir contratos de parâmetros físicos e unidades, critérios de calibração e cenários sintéticos isolados; confirmar fontes e limites antes de associar dados a modelos comerciais. **Incremento 01:** contrato e perfil sintético implementados; calibração comercial pendente.
2. Implementar e testar as forças e o consumo sobre o motor existente, preservando uma fonte única de resultados e distinguindo a cinemática já homologada. **Incremento 01:** forças, potência mecânica e trabalho implementados; consumo permanece planejado.
3. Implementar o objetivo, as derivadas e a otimização restrita; validar casos internos, limites do domínio e precisão numérica.
4. Construir a demonstração analítica e os gráficos a partir dos resultados do mesmo motor, com UX/UI definida em paralelo.
5. Expandir catálogo e comparação após homologar contratos, assets, parâmetros e desempenho.

Esta sequência é uma **recomendação de dependências**, não autorização para iniciar o próximo incremento automaticamente.

## Homologação integrada por incremento

| Dimensão | Critério de aceitação |
| --- | --- |
| Matemática | Equações, derivadas, domínio, extremos, unidades e resultados numéricos coerentes, inclusive casos de fronteira |
| Científica | Origem, condições de aplicação, incertezas e limites dos parâmetros; aderência avaliada separadamente da correção algébrica |
| Funcional | Fluxos, estados vazios e de erro, regressões e consistência entre controles e resultados |
| Tridimensional | Dimensões, hierarquia, pivôs, materiais, GLB e relação correta com o motor físico |
| Visual | Clareza, acessibilidade, responsividade e inspeção do resultado renderizado |
| Desempenho | Métricas reproduzíveis no navegador e limites definidos por cenário, inclusive comparação simultânea |
| Acadêmica | Cobertura dos conteúdos obrigatórios e demonstração rastreável da solução |

## Decisões e evidências pendentes

Selecionar veículos e versões; calibrar parâmetros e faixa de validade; decidir tratamento da eficiência de recarga e custos; obter as sete aulas; definir fluxos e sistema visual; estabelecer orçamento de desempenho e critérios para dois cenários simultâneos. Dados PBE Veicular podem apoiar confronto contextual, mas não devem ser tratados como medições a velocidade constante. As fontes externas e suas limitações estão registradas nas fundamentações.
