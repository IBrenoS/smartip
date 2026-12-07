# SmartTrip — visão do produto

**SmartTrip — Laboratório interativo de otimização de deslocamentos.** Projeto de Cálculo de Uma Variável, tema Otimização no Cotidiano. O problema central é escolher como ir de um ponto a outro com o menor consumo de combustível ou energia, considerando trajetos, velocidades e condições de trânsito. Engenharia física e 3D apoiam a resolução matemática.

## Estado verificado no M01

A aplicação ativa é a da raiz. Existem: visualização do hatchback GLB experimental; simulação cinemática de velocidade constante em pista plana, com reprodução, pausa, reinício, escala temporal, pista e rodas sincronizadas; seleção de perfis energéticos comerciais **estimados**, fonte compatível e preço; cálculo de consumo e custo com o mesmo cenário. O GLB não representa nenhum dos veículos comerciais. Axis fornece identidade e temas claro/escuro. Não existem navegação urbana, condições dinâmicas de trânsito, otimização executável, comparação de cenários nem apresentação acadêmica funcional.

## Estado no M04

M02 e M03 foram homologados; funções, derivadas, gráficos, resolução A–G e estudos confirmados continuam ativos. M04 associa os quatro perfis comerciais a assets próprios por ID estável. Polo e Corolla possuem modelos inspirados nas versões 2025; Dolphin e Hilux usam blockouts aproximados identificados. A seleção visual é separada do estudo confirmado e da simulação em andamento. Não há navegação urbana, trânsito dinâmico, comparação de cenários ou apresentação acadêmica concluída.

## Ambientes

| Ambiente | Estado em M01 | Próximo responsável |
| --- | --- | --- |
| Visão geral | Disponível | M01 |
| Veículos | GLB experimental e informações essenciais | M04 para catálogo definitivo |
| Simulação | Cinemática e estimativa energética em percurso uniforme | M06 para integração com trajetos |
| Matemática | Estado preparatório | M02 e M03 |
| Comparação | Estado preparatório | M07 |
| Apresentação | Estado preparatório | M08 |

## Regras científicas

Parâmetros internos devem manter origem, unidade, método e limites. Dados oficiais de ciclo PBEV são referências contextuais, não calibração do modelo de velocidade constante. Massa, coeficientes, área frontal, eficiência e consumo basal dos perfis são estimativas; geometria do GLB não mede essas grandezas. Litros e kWh exigem base comum explícita para comparação. Os cálculos devem alimentar simulação, gráficos e demonstração de uma fonte única, conforme [fundamentações física](physical-foundation.md) e [matemática](mathematical-foundation.md). A cobertura dos seis conteúdos está em [requisitos acadêmicos](academic-requirements.md); o sequenciamento está no [roadmap](development-roadmap.md).
