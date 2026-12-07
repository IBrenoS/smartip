# Reference Manifest — Volkswagen Polo Highline 170 TSI (MY2025 Brasil)

- **Identificador do veículo:** `polo-highline-2025`
- **Veículo de referência:** Volkswagen Polo Highline 170 TSI Flex, ano-modelo 2025, mercado brasileiro
- **Data de consolidação:** 2026-12-05
- **Padrão aplicável:** [Vehicle Modeling Standard v1.0](../../../docs/vehicle-engineering/vehicle-modeling-standard-v1.md)

> **Aviso de escopo e licenciamento:** O modelo `polo-highline-2025` utiliza o veículo comercial apenas como referência visual e dimensional de modelagem. Não se trata de asset oficial do fabricante nem de calibração científica de parâmetros físicos. Nenhuma imagem, PDF ou fotografia de terceiros foi incorporada ao repositório Git ou empacotada no arquivo `.blend` sem autorização de redistribuição.

---

## 1. Alvos dimensionais adotados no VE-04A

Fonte primária de alvos de engenharia: Manual oficial Volkswagen do Polo MY2025 (revisão `25C.5B1.POL.66`, Fig. 211, página impressa 296 / página 297 do PDF) e especificação aprovada em `vehicle-modeling-standard-v1.md` (Anexo A). O manual registra explicitamente que os valores da tabela valem para o modelo básico e podem divergir conforme versão, pneus/rodas e equipamentos; por isso, são tratados exclusivamente como **alvos de engenharia do modelo**.

| Grandeza | Alvo (m) | Tolerância (VE-03) | Origem / observação |
|---|---:|---:|---|
| Comprimento total | `4,074` | `±0,010` | Manual VW MY2025 Fig. 211 (cota E) |
| Largura sem retrovisores | `1,751` | `±0,010` | Manual VW MY2025 Fig. 211 (cota B) |
| Largura com retrovisores | `1,964` | `±0,010` | Manual VW MY2025 Fig. 211 (cota A) |
| Altura até o teto | `1,471` | `±0,010` | Manual VW MY2025 Fig. 211 (cota D; sem antena) |
| Entre-eixos | `2,566` | `±0,002` | Manual VW MY2025 Fig. 211 (cota F) |
| Bitola dianteira | `1,524` | `±0,002` | Manual VW MY2025 Fig. 211 (cota C dianteira) |
| Bitola traseira | `1,506` | `±0,002` | Manual VW MY2025 Fig. 211 (cota C traseira) |
| Vão livre representativo | `0,153` | `±0,010` | Manual VW MY2025 Fig. 211 (cota G, peso em ordem de marcha) |
| Configuração de pneu (Highline 2025) | `195/55 R16` | — | Corroborado por Autos Segredos e fotografia Vrum |
| Largura nominal do pneu | `0,195` | `±0,003` | Derivada da especificação `195/55 R16` |
| Diâmetro nominal do pneu | `0,62090` | `±0,002` | `2 × 0,31045 m` |
| Raio geométrico nominal | `0,31045` | `±0,001` | `(16 × 25,4 / 2 + 195 × 0,55) / 1000` |
| Diâmetro de assentamento do aro (`16"`) | `0,40640` | — | `16 × 25,4 / 1000` (distinto do flange externo visível ~`0,432 m`) |

### Balanços dianteiro e traseiro (aproximação declarada)

- Soma oficial dos balanços: `4,074 − 2,566 = 1,508 m`.
- O manual VW não publica os valores numéricos individuais dos balanços dianteiro e traseiro.
- A partir de medição direta das linhas de projeção azul da **Fig. 211 (vista lateral)** do manual oficial (`página 297`, `738×355 px`):
  - Entre-eixos medido na ilustração: `222,70 px` (`2,566 m`, escala `0,011522 m/px`).
  - Comprimento total medido na ilustração: `356,07 px` (`4,074 m`, escala `0,011442 m/px`).
  - Balanço dianteiro na ilustração: `72,26 px` (`54,33%` dos balanços combinados).
  - Balanço traseiro na ilustração: `61,11 px` (`45,67%` dos balanços combinados).
- Distribuição geométrica adotada para o blockout (aproximação visual calibrada, **não** cota oficial do fabricante):
  - **Balanço dianteiro aproximado:** `~0,817 m` (`X_max = +1,283 + 0,817 = +2,100 m`)
  - **Balanço traseiro aproximado:** `~0,691 m` (`X_min = −1,283 − 0,691 = −1,974 m`)
  - **Centro geométrico da carroceria em X:** `+0,063 m` à frente do ponto médio entre os eixos.

---

## 2. Inventário de referências consultadas

| ID | Fonte / Título | Autoria | URL | Data de consulta | Vistas / Cobertura | Uso no projeto e condições | Limitações documentadas |
|---|---|---|---|---|---|---|---|
| `REF-VW-211` | Manual do Proprietário VW Polo MY2025 (`25C.5B1.POL.66`), Fig. 211 (p. 296/297) | Volkswagen do Brasil | https://www.vw.com.br/idhub/content/dam/onehub_pkw/importers/br/literatura-de-bordo/manual-novo-polo/my25/Polo_BR_25C.5B1.POL_66_LOW.pdf#page=297 | 2026-12-05 | Tabela dimensional oficial + vistas frontal e lateral esquerda com cotas A–I | Base para alvos dimensionais, proporção dos balanços, altura de teto, bitolas, caixas de roda e silhueta lateral esquerda. Uso exclusivamente referencial; arquivo PDF/bitmap não redistribuído no repositório. | Cotas válidas para versão básica; balanços individuais e pontos secundários não são tabelados numericamente; capô e tampa traseira estão abertos na vista lateral da Fig. 211 (silhueta fechada complementada pela Fig. 3). |
| `REF-VW-02` | Manual VW Polo MY2025, Fig. 2 — Vista frontal (p. 8/9) | Volkswagen do Brasil | https://www.vw.com.br/idhub/content/dam/onehub_pkw/importers/br/literatura-de-bordo/manual-novo-polo/my25/Polo_BR_25C.5B1.POL_66_LOW.pdf#page=9 | 2026-12-05 | Vista frontal (faróis, grade superior, entrada inferior, para-brisa, retrovisores) | Referência para alinhamento frontal do capô, conjuntos ópticos, grade, para-choque e *tumblehome*. Bitmap mantido fora do repositório. | Diagrama ilustrativo de manual (não é desenho CAD certificado); apresenta leve projeção 3D e destaques azuis de legenda. |
| `REF-VW-03` | Manual VW Polo MY2025, Fig. 3 — Vista lateral (p. 9/10) | Volkswagen do Brasil | https://www.vw.com.br/idhub/content/dam/onehub_pkw/importers/br/literatura-de-bordo/manual-novo-polo/my25/Polo_BR_25C.5B1.POL_66_LOW.pdf#page=10 | 2026-12-05 | Vista lateral direita (capô e tampa fechados, portas, coluna C, portinhola de combustível, caixas de roda, rodas 16") | Referência primária de silhueta lateral direita fechada, linha de cintura, vincos, posição de retrovisor e arcos de roda. Bitmap mantido fora do repositório. | Ilustração possui leve perspectiva (banda de rodagem interna dos pneus parcialmente visível), exigindo calibração conjunta com a Fig. 211. |
| `REF-VW-04` | Manual VW Polo MY2025, Fig. 4 — Vista traseira (p. 10/11) | Volkswagen do Brasil | https://www.vw.com.br/idhub/content/dam/onehub_pkw/importers/br/literatura-de-bordo/manual-novo-polo/my25/Polo_BR_25C.5B1.POL_66_LOW.pdf#page=11 | 2026-12-05 | Vista traseira (vidro traseiro, lanternas bipartidas, tampa, para-choque, difusor) | Referência de proporções traseiras, altura das lanternas, inclinação da coluna C e degrau do para-choque. Bitmap mantido fora do repositório. | Ilustração de manual com leve projeção 3D e destaques azuis; não é desenho ortográfico de engenharia. |
| `REF-VRUM-2025` | Avaliação "Volkswagen Polo Highline continua bom, mas não brilha como antes" | Portal Vrum (texto editorial; fotos: Luiz Forelli / Vrum) | https://www.vrum.com.br/avaliacoes/2025/03/7081876-volkswagen-polo-highline-continua-bom-mas-nao-brilha-como-antes.html | 2026-12-05 | Perspectiva 3/4 dianteira esquerda (`img_6883`), 3/4 traseira direita (`img_6889`), frontal (`img_6911`), detalhe farol/grade (`img_6912`), roda/pneu dianteiro esquerdo e balanço/retrovisor (`img_6914`) | Corroboração visual específica do Polo Highline 170 TSI MY2025 brasileiro: motorização 170 TSI, rodas 16" diamantadas de 5 raios duplos direcionais, pneus `195/55 R16` (unidade avaliada com `GitiComfort 228`), freio traseiro a tambor, acabamento de grade e para-choques. Uso apenas para inspeção local; fotos não redistribuídas. | Fotografias em perspectiva e lente real (sujeitas a distorção focal); não utilizadas para medição ortográfica. |
| `REF-AS-2025` | Matéria "VW Polo 2025 ficará até R$ 2.300 mais caro" | Marlos Ney Vidal / Autos Segredos | https://www.autossegredos.com.br/materias-especiais-3/vw-polo-2025-ficara-ate-r-2-300-mais-caro/ | 2026-12-05 | Perspectiva 3/4 dianteira esquerda de estúdio (`VW-Polo-Highline-AT-2025-1024x561.jpg`) e ficha de versão | Corroborou o pacote visual oficial de estúdio do Polo Highline AT 2025 brasileiro, a motorização 1.0 Turbo Flex 170 TSI e os pneus `195/55 R16` com rodas de liga leve 16". Foto não redistribuída. | Fotografia em perspectiva de estúdio; ausência de vistas traseira e superior na imagem da versão Highline. |
| `REF-TOP-GAP` | **Ausência de vista superior ortográfica oficial** | — | — | 2026-12-05 | Vista superior (`+Z` → `-Z`) | Documentação explícita de lacuna de referência. | O manual oficial VW MY2025 e as fontes públicas consultadas não fornecem blueprint ou fotografia ortográfica superior completa do Polo Highline 2025 brasileiro. O afunilamento em planta (capô, para-lamas, linha do teto e para-choques) é uma **aproximação geométrica** construída a partir das larguras ortográficas frontais/traseiras (`REF-VW-211`, `REF-VW-02`, `REF-VW-04`) e das perspectivas 3/4 (`REF-VRUM-2025`, `REF-AS-2025`), sem inventar uma referência oficial. |

---

## 3. Cobertura por vista exigida (Gate VE-04A)

- **Vista frontal:** `REF-VW-211` (Fig. 211 cota A/B/C/D), `REF-VW-02` (Fig. 2), `REF-VRUM-2025` (`img_6911`).
- **Vista traseira:** `REF-VW-04` (Fig. 4), corroborada por `REF-VRUM-2025` (`img_6889`).
- **Vista lateral esquerda:** `REF-VW-211` (Fig. 211 vista lateral esquerda), `REF-VRUM-2025` (`img_6914`, `img_6883`), `REF-AS-2025`.
- **Vista lateral direita:** `REF-VW-03` (Fig. 3 vista lateral direita), `REF-VRUM-2025` (`img_6889`).
- **Vista superior:** **Não disponível em blueprint oficial** (`REF-TOP-GAP`); aproximação derivada das larguras medidas e perspectivas 3/4.
- **Perspectiva dianteira 3/4:** `REF-VRUM-2025` (`img_6883`), `REF-AS-2025`.
- **Perspectiva traseira 3/4:** `REF-VRUM-2025` (`img_6889`).
- **Rodas e caixas de roda:** `REF-VRUM-2025` (`img_6914`, `img_6889`), `REF-VW-03`, `REF-VW-211`.
- **Silhueta da cabine, capô e para-choques:** `REF-VW-211`, `REF-VW-02`, `REF-VW-03`, `REF-VW-04`, `REF-VRUM-2025`, `REF-AS-2025`.

## 4. Exclusões e integridade de catálogo

- Não foram utilizadas imagens de **Polo Track**, **Polo Robust**, **Polo GTS**, gerações anteriores ou variantes europeias com carroceria/para-choques distintos como referência dimensional da versão Highline.
- Nenhuma imagem gerada por IA foi utilizada como referência dimensional ou evidência.
- Nenhuma fotografia em perspectiva foi tratada como desenho ortográfico ou esticada para forçar alinhamento.
