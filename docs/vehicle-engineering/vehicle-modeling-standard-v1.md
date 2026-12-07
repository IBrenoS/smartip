# SmartTrip — VE-03 | Vehicle Modeling Standard v1.0

**Estado:** Aprovado. **Escopo:** especificação de produção e homologação, não implementação. Base: `smartip(3).zip` (baseline DE-02), `docs/vehicle-standard.md`, `assets/asset-contract.json`, `docs/physical-foundation.md`, `lib/asset.ts`, `components/studio.tsx`, decisões VE-01 e VE-02. Este documento complementa o padrão existente; não substitui o contrato ativo nem altera o repositório.

## 1. Objetivo e catálogo

Produzir modelos próprios, reconhecíveis e adequados a renderização interativa, com exterior de qualidade automotiva, escala métrica, rig de quatro rodas e dados rastreáveis. Reconstruir a carroceria do primeiro veículo em fonte independente; preservar o protótipo experimental e reaproveitar técnicas ou peças apenas quando adequadas às novas dimensões e à referência visual.

Ordem aprovada: Polo Highline 170 TSI MY2025 brasileiro (Flex), Dolphin GS MY2025 brasileiro (elétrico), Corolla XEi 2.0 MY2025 brasileiro (Flex), Hilux SRX 2.8 MY2025 brasileira, cabine dupla, sem Plus (Diesel). Não misturar mercados, anos ou versões. O modelo é inspirado na referência comercial, não um asset oficial ou calibração científica do fabricante.

Incluído: exterior completo, quatro rodas animáveis, cabine simplificada visível pelos vidros, acabamento inferior básico. Excluído inicialmente: portas funcionais, motor interno, suspensão dinâmica, direção funcional, colisão, CFD, deformação de pneus, animações predefinidas de deslocamento e reprodução integral de componentes internos.

## 2. Reference Board e gate de proporções

Antes do blockout, registrar fontes por veículo: URL, autoria, versão/mercado, vista, data de consulta, uso permitido, limitação (perspectiva, oclusão, escala desconhecida). Priorizar dimensões e diagramas de fabricante; fotografias da versão selecionada corroboram detalhes. Não usar imagem gerada por IA como referência dimensional ou prova de qualidade. Não redistribuir fotos/CAD/texturas de terceiros sem licença. Fotografias de perspectiva não são blueprints; não esticar imagens para forçar alinhamento. Vistas não documentadas permanecem aproximações declaradas.

Referências mínimas: frontal, traseira, lateral esquerda/direita, superior quando disponível, três quartos dianteiro/traseiro e detalhes de faróis, lanternas, rodas e molduras. A ausência de ortografia superior completa não impede estudo conceitual, mas impede alegação de reprodução dimensional integral. O agente deve preparar os planos de referência alinhados à escala com eixos de rodas e limites principais, sem exportá-los no GLB.

## 3. Convenções de coordenadas e rig

| Propriedade | Blender | GLB/Three.js |
|---|---|---|
| Unidade | metro, Unit Scale 1 | metro |
| Frente | +X | +X |
| Vertical | +Z | +Y |
| Esquerda | +Y | −Z |
| Direita | −Y | +Z |
| Rolamento para frente | rotação positiva em +Y local | rotation.z decrescente (−Z) |

Mapeamento (X,Y,Z) Blender → (X,Z,−Y) GLB. A origem horizontal dos novos veículos é proposta no ponto médio dos eixos dianteiro/traseiro, no plano do solo; o protótipo permanece com sua origem histórica. Não aplicar translação de correção no frontend para ocultar asset fora do contrato. Nó único `Vehicle_Root`, pivôs filhos independentes `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`. Cada pivô contém pelo menos `<Wheel>_Tire` e `<Wheel>_Rim`; peças que giram acompanham a roda, pinças de freio ficam na hierarquia fixa. Discos podem girar com o cubo. Aros e pneus não giram duas vezes. Raiz e pivôs: escala (1,1,1), quaternion repouso (0,0,0,1), sem espelhamento negativo residual; eixo local preservado. Pivôs no centro geométrico do conjunto. Solo Blender Z=0 / GLB Y=0, rodas tangentes ao plano. Rodas iguais em raio nesta versão do motor; bitolas podem ser distintas. Sem animação de movimento embutida; o motor controla a rotação.

## 4. Modelagem e topologia

1. Blockout: volumes primários, eixos, rodas, balanços, teto, capô, cabine, caixas de roda; aprovar vistas ortográficas e medidas antes de detalhar. Balanços individuais não devem ser inventados como valores oficiais.
2. Carroceria: malha de controle editável preferencialmente em quads nas superfícies curvas, loops orientados pelas linhas de caráter, suporte a Mirror/Subdivision onde apropriado, continuidade visual e reflexos limpos. Não exigir quads no GLB triangulado. Evitar pinching, ondulações, z-fighting, normais invertidas, faces degeneradas e auto-interseções não justificadas.
3. Painéis: portas, capô, tampa traseira, para-choques, para-lamas, vincos, frisos, maçanetas, retrovisores, limpadores, grade, entradas de ar, tampa de combustível/recarga, molduras e colunas. Separações convincentes, preferencialmente recessos ou seams modelados nas regiões visíveis. Pequenas interseções intencionais de montagem são aceitáveis se documentadas e invisíveis; não exigir manifold em todas as folhas de vidro.
4. Óptica: alojamento, lente, refletor/elementos internos e assinatura luminosa coerentes com a versão. Não substituir o conjunto por bloco emissivo. Faróis apagados como padrão de inspeção.
5. Rodas: pneus, aros, cubos, porcas, freios coerentes com versão (não inventar discos traseiros quando houver tambor); relevo discreto no pneu, caixas de roda sem colisões visíveis. Não girar pinça junto do aro. Interior simplificado com bancos, painel e volante, suficiente para vidro translúcido quando usado.

## 5. Materiais e direção artística

Pintura prata/cinza metálico neutro; luzes de estúdio externas ao asset. Principled BSDF exportável como metallic/roughness PBR; valores são escolhas artísticas, não medições. Pintura com verniz opcional (`KHR_materials_clearcoat`), metal dos aros separado de borracha e plástico, vidros dielétricos escurecidos e lentes ópticas diferenciadas. Transmission opcional somente após teste na versão instalada do Three.js; alternativa opaca convincente é aceitável se documentada. Usar emissão moderada apenas nos elementos luminosos, sem simular reflexo por emissão. Texturas seletivas: UVs válidas, base color sRGB, mapas de dados lineares, normal map e roughness quando úteis, sem sombras de estúdio gravadas na pintura. Não depender de shaders exclusivos do Blender nem de HDRI, câmera ou piso embutidos no GLB. Evidência visual sob luz neutra e luz rasante para verificar reflexos.

## 6. Orçamento de recursos (metas propostas, não desempenho comprovado)

| Indicador por veículo | Meta inicial | Gatilho de revisão |
|---|---|---|
| Triângulos exportados | até 100.000; faixa de planejamento 50–100 mil, menor é permitido | acima de 100 mil |
| GLB | até 5 MB decimais | acima de 5 MB |
| Materiais distintos | até 15 | acima de 15 |
| Primitivas de malha | até 60, sem fragmentação artificial | acima de 60 |
| Texturas | seletivas, preferir 1024–2048 px; justificar 4K | qualquer 4K ou custo desproporcional |
| Recursos externos | zero | qualquer dependência externa bloqueia |

Registrar triângulos por componente, primitiva/instância, tamanho em bytes e memória estimada de texturas (incluindo mipmaps se aplicável). Contar draw calls reais no navegador, não equiparar materiais ou primitivas a draw calls. Medir cena isolada e duas cenas simultâneas na mesma configuração de hardware, viewport, DPR, navegador, build, iluminação e duração; separar carregamento, cadência rAF, GPU se disponível e memória. A baseline histórica de 29.536 triângulos e 515.484 bytes não comprova orçamento futuro. LOD, Draco/Meshopt ou KTX2 só se houver benefício medido e decoder suportado; não introduzir dependência unilateral. Exceder metas exige justificativa e aprovação; não é permitido sacrificar qualidade apenas para atingir números. Não declarar homologação de duas cenas antes do teste real.

## 7. Contrato por asset e integração

Manter os nomes e semântica já existentes no contrato (`asset_id`, `version`, `format`, `unit`, `dimensions_m`, `coordinate_conventions`, `orientation`, `root_node_id`, `wheel_pivots`, `materials`, `geometry_inventory`, `known_limitations`, `glb_file`, `glb_size_bytes`, `glb_sha256`). Cada novo asset registra valores medidos do próprio GLB, não os valores alvo do fabricante. Incluir a origem `.blend` e versão de ferramenta/exportador em metadados ou manifesto adjacente; referência comercial, alvos, fontes, condição e incerteza em manifesto separado. Diferenciar aprovação visual, técnica e científica. Proposta de organização: `assets/vehicles/<id>/vehicle.blend`, `asset-contract.json`, `reference-manifest.md`, script de exportação relativo e determinístico; `public/vehicles/<id>.glb` somente após revisão de integração. Evidências em `docs/vehicle-engineering/evidence/<id>/`. Não mover/sobrescrever `assets/asset-contract.json` ou `public/smarttrip-vehicle.glb` no VE-04. Usar staging de exportação em `assets/vehicles/<id>/exports/` até VE-07.

O snapshot DE-02 possui `matchesVehicleContract()` vinculado ao contrato experimental (tolerância absoluta de 0,001 m para medidas) e `Studio` restringe a compatibilidade cinemática à URL original. O agente de aplicação precisa parametrizar a validação pelo contrato cadastrado e selecionar o raio do asset homologado; não remover a proteção nem declarar um GLB novo compatível antes da integração. Mudança de geometria/raio invalida execução anterior: reset ou novo cenário explícito. Verificar estado real do DE-03 antes de alterar contratos. A frente de modelagem não modifica app/components/lib. Usar worktree/branch separada com integração revisada, sem criar aplicativo paralelo.

Separação física: massa, Cd, Crr, área de referência, combustível, eficiência e potência auxiliar têm fonte/condição/unidade/limitação próprias; não derivar da aparência do GLB. Dados comerciais documentados não validam a curva de consumo. Raio geométrico nominal usado como raio efetivo apenas sob hipótese de rolamento ideal. Não usar área da caixa delimitadora como área frontal projetada sem declarar aproximação.

## 8. Exportação e validação

Salvar fonte editável com coleções organizadas (BODY, GLASS, LIGHTS, TRIM, INTERIOR, WHEELS, REFERENCES/STUDIO excluídos da exportação). Preservar modificadores editáveis quando úteis; preparar cópia de exportação, avaliar malhas, converter curvas e triangulação quando necessário; aplicar transformações respeitando pivôs. Exportar GLB 2.0 autocontido, materiais PBR e normais, UVs quando houver texturas. Excluir câmera, luz, plano, guias e geometria de referência. Registrar versão Blender/exportador, parâmetros, script reproduzível, hash SHA-256 e inventário do binário final. Reimportar em cena limpa, confrontar medidas e hierarquia. Rodar Khronos glTF Validator: zero erros, warnings avaliados individualmente. Validar contrato por veículo e reexecutar regressão do GLB experimental. Testar visualmente o GLB em navegador (não só render Blender), em ambos os temas, câmera orbital/frontal/lateral/traseira, rotação independente das quatro rodas, troca de asset e retomada segura. Se validador ou navegador indisponível, registrar BLOCKED; não declarar homologação plena.

## 9. Critérios de aceite e evidências

Tolerâncias de produção propostas, contra alvos de referência declarados: comprimento, largura e altura de teto ±10 mm; entre-eixos e cada bitola ±2 mm; raio ±1 mm; largura nominal do pneu ±3 mm; contato com solo ±1 mm; vão livre representativo ±10 mm quando aplicável. Medidas de contrato são medições do asset final; comparação runtime versus contrato mantém tolerância própria de 1 mm enquanto compatível com a implementação. Antena/espelhos/acessórios e definição de clearance devem ser discriminados. Tolerâncias são metas de engenharia do modelo, não precisão de levantamento do carro real.

Bloqueadores: arquivo inválido, fonte ausente, recursos externos não declarados, pivôs/eixos errados, dimensões fora de tolerância sem aprovação, índices/coordenadas inválidos, faces degeneradas não justificadas, interseções visualmente críticas, material incompatível, evidências ausentes, incompatibilidade com runtime ou resultados cinemáticos. Qualquer item obrigatório não verificado impede aprovação plena do respectivo gate.

Matriz visual/técnica proposta: fidelidade automotiva 25%, topologia 20%, materiais 15%, rig 15%, exportação/desempenho 15%, dimensões/documentação 10%. Nota 0–4 por dimensão: 0 ausente, 1 inadequado, 2 parcial, 3 atende, 4 excelente. Meta de homologação 85/100, todas as dimensões >=3 e zero bloqueadores. Não substituir inspeção por pontuação; nota não atribuída sem evidência.

Entregar renders/capturas reais: frontal, traseira, ambos lados, superior, 3/4 dianteiro e traseiro, wireframe da malha de controle, luz rasante, detalhes de óptica/rodas/vincos/vidros, Outliner, pivôs e sequência de rotação individual; comparativos fonte/reimportação/runtime em mesmo enquadramento. Renders de aprovação devem mostrar modelo inteiro e detalhes, sem esconder problemas por fundo escuro, motion blur ou pós-processamento. Registrar casos de falha, método e medidas. Não usar imagens geradas como prova.

## 10. Checkpoints VE-04/VE-05

A — Reference Board e blockout: aprovação de proporções, balanços aproximados e roda. B — Carroceria: aprovação em clay e wireframe, painéis e reflexos. C — Detalhes e materiais: aprovação visual do exterior e cabine básica. D — Rig/exportação: contrato próprio, validação geométrica, GLB em staging. VE-05 — revisão independente e integração de teste coordenada com agente DE; somente após aceite expandir o catálogo (VE-06). VE-07 — registro definitivo dos assets e testes integrados. Cada checkpoint termina com evidências e aprovação; não avançar automaticamente diante de erro crítico.

# Anexo A — Primeiro veículo: Polo Highline 170 TSI, MY2025 brasileiro

## Alvos dimensionais

Manual oficial VW revisão 25C, figura 211, p. impressa 296 (página 297 do PDF): comprimento 4,074 m; largura sem espelhos 1,751 m; com espelhos 1,964 m; altura até o teto 1,471 m; entre-eixos 2,566 m; bitola dianteira 1,524 m; traseira 1,506 m; vão livre de referência 0,153 m. Manual declara valores do modelo básico e possíveis variações por versão/equipamento/rodas. São alvos de modelagem de referência, não medições específicas da Highline. Pneus 195/55 R16 corroborados por fontes da versão. Raio nominal = (16 × 25,4 / 2 + 195 × 0,55)/1000 = 0,31045 m; diâmetro 0,62090 m, largura nominal 0,195 m. Não confundir diâmetro de assentamento do aro (406,4 mm) com diâmetro exterior da geometria do aro.

Origem proposta no meio dos eixos e solo: x dianteiro +1,283 m e traseiro −1,283 m. Soma dos balanços = 4,074 − 2,566 = 1,508 m. Distribuição individual a aproximar por referências, sem supor igualdade ou inventar dado oficial. A carroceria pode ter centro de bounding box deslocado em X.

| Pivô | Blender (X,Y,Z), m | GLB (X,Y,Z), m |
|---|---|---|
| Wheel_FL | (1,283; 0,762; 0,31045) | (1,283; 0,31045; −0,762) |
| Wheel_FR | (1,283; −0,762; 0,31045) | (1,283; 0,31045; 0,762) |
| Wheel_RL | (−1,283; 0,753; 0,31045) | (−1,283; 0,31045; −0,753) |
| Wheel_RR | (−1,283; −0,753; 0,31045) | (−1,283; 0,31045; 0,753) |

A 72 km/h, u=20 m/s, omega=64,422612 rad/s (615,190632 RPM). Em 100 m, t=5 s e theta_z=−322,113062 rad, sem escorregamento. São valores esperados a partir do raio nominal alvo; testes finais devem usar raio medido no contrato. Não transportar a massa experimental 1500 kg nem Cd/Crr do protótipo como especificações oficiais do Polo.

## Referências para o Polo (consultadas em 05/12/2026)

- [Manual oficial VW MY2025 — dimensões](https://www.vw.com.br/idhub/content/dam/onehub_pkw/importers/br/literatura-de-bordo/manual-novo-polo/my25/Polo_BR_25C.5B1.POL_66_LOW.pdf#page=297): figura 211 e cotas; página inspecionada visualmente.
- [Manual VW — frontal](https://www.vw.com.br/idhub/content/dam/onehub_pkw/importers/br/literatura-de-bordo/manual-novo-polo/my25/Polo_BR_25C.5B1.POL_66_LOW.pdf#page=9) e [lateral](https://www.vw.com.br/idhub/content/dam/onehub_pkw/importers/br/literatura-de-bordo/manual-novo-polo/my25/Polo_BR_25C.5B1.POL_66_LOW.pdf#page=10): figuras 2 e 3 inspecionadas; diagramas de identificação, não desenhos CAD. Página traseira 11 indicada pelo índice, captura não obtida nesta consulta.
- [Vrum — avaliação Polo Highline 2025, 12/03/2025, fotografias Luiz Forelli](https://www.vrum.com.br/avaliacoes/2025/03/7081876-volkswagen-polo-highline-continua-bom-mas-nao-brilha-como-antes.html): referência fotográfica de versão e acabamento; não é fonte dimensional de engenharia. Rear 3/4 verificado na busca de imagens.
- [Autos Segredos — linha Polo 2025](https://www.autossegredos.com.br/materias-especiais-3/vw-polo-2025-ficara-ate-r-2-300-mais-caro/): corrobora configuração Highline 195/55 R16. Confirmar configuração visual das rodas na sessão de referências antes de modelar.
- [Blender Manual — glTF 2.0](https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html): materiais/exportação; utilizar documentação correspondente à versão instalada.
- [Khronos glTF Validator](https://github.com/KhronosGroup/glTF-Validator): validação estrutural oficial; [especificação glTF](https://www.khronos.org/registry/glTF/specs/2.0/glTF-2.0.html).

Não foi obtido conjunto ortográfico completo da Highline, nem CAD oficial, cotas individuais de balanços, medição de pneu real ou calibração física. Não foram criados ou exportados assets nesta etapa. O orçamento, origem proposta, tolerâncias e matriz de aprovação devem ser aprovados antes de VE-04. O código consultado é o snapshot DE-02, não eventual trabalho posterior do agente DE-03.
