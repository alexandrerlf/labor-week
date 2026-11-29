# Escala Certa — Guia de identidade visual

## Posicionamento
**Organização que funciona. Sempre.**

Escala Certa é uma ferramenta operacional para gestores organizarem equipes, turnos e folgas com previsibilidade. A marca transmite rigor, transparência e facilidade de uso, sem parecer um sistema burocrático ou um calendário genérico.

## Símbolo
O símbolo combina:
- **calendário** (moldura branca com dois aros): organização de jornadas e escalas;
- **check** azul-celeste: validação e conformidade;
- **curva** azul-celeste que envolve o calendário por baixo: continuidade e fluidez da operação.

O calendário é aberto embaixo: a curva fecha a forma, com uma pequena folga entre os dois.

### Versões
| Arquivo | Uso |
|---|---|
| `assets/escala-certa-icon.svg` | **Ícone principal**: fundo em degradê navy, calendário branco. Ícone do app, favicon, avatar. |
| `assets/escala-certa-icon-simple.svg` | **Ícone simplificado**: símbolo azul sobre fundo claro. |
| `assets/escala-certa-icon-mono.svg` | **Versão monocromática** navy sobre fundo claro (impressão, documentos). |
| `assets/escala-certa-mark.svg` | Símbolo sem fundo para fundos escuros (aros azul-claro). |
| `assets/escala-certa-mark-light.svg` | Símbolo sem fundo para fundos claros (calendário navy). |
| `assets/escala-certa-mark-white.svg` | Símbolo todo branco, para fundos escuros em uma cor. |
| `assets/escala-certa-wordmark-dark.svg` | Assinatura "Escala / Certa" para fundo navy. |
| `assets/escala-certa-wordmark.svg` | Assinatura para fundo claro. |
| `assets/favicon.svg` | Favicon (igual ao ícone principal). |

A assinatura é empilhada: **"Escala"** (branco no escuro, navy no claro) sobre **"Certa"** em azul-celeste, em Plus Jakarta Sans ExtraBold, com o símbolo à esquerda na altura das duas linhas. Os textos dos SVGs já estão convertidos em curvas.

Não distorça, não gire, não mude as cores do símbolo e não coloque o calendário branco sobre fundo claro (use a versão para fundo claro).

## Paleta

| Token | Hex | Uso |
|---|---|---|
| Azul Principal (`ink-900`) | `#0B1F44` | Navegação, títulos fortes, fundos institucionais |
| Azul de ação (`brand-600`) | `#1C6EF2` | Botões, seleção e item ativo do menu |
| Azul Destaque (`brand-500`) | `#3B82F6` | Links e elementos ativos |
| Celeste da marca (`brand-400`) | `#1E96FE` | "Certa", check e curva do símbolo |
| Azul Claro (`brand-300`) | `#93C5FD` | Detalhes, aros do símbolo no escuro |
| Sucesso (`ok-500`) | `#22C55E` | Conformidade, "Tudo certo!", sincronização |
| Atenção (`warn-500`) | `#F59E0B` | Avisos preventivos, ausências |
| Neutro (`neutral-600`) | `#64748B` | Texto secundário e metadados |
| Fundo (`canvas`) | `#F5F7FB` | Fundo geral da aplicação |

Verde e laranja da marca são para preenchimentos e ícones. Em texto pequeno use as versões escuras (`ok-600 #15803D`, `warn-600 #B45309`), que têm contraste suficiente sobre branco. Vermelho (`bad-600`) só para violações de regra.

## Tipografia
- **Plus Jakarta Sans** em toda a interface: Bold e ExtraBold em títulos e na assinatura, SemiBold em rótulos e botões, Medium e Regular em textos.
- Horários e contagens usam a mesma família com algarismos tabulares (classe `.num`), para alinhar as colunas da escala.

## Direção de interface
- Sidebar navy com a assinatura em alto contraste; item ativo em azul sólido.
- Área de trabalho clara, com cartões brancos e bordas discretas.
- Azul como cor de ação; verde só para estados positivos reais ("Tudo certo!").
- Laranja e vermelho apenas para alertas e violações.
- Evitar gradientes decorativos (o degradê fica restrito ao ícone do app), sombras pesadas e excesso de selos.
- Priorizar a legibilidade de horários, cobertura e avisos legais.

## Tom de voz
Direto, calmo e profissional. Preferir mensagens como:
- "Escala gerada. Confira os alertas antes de publicar."
- "Cobertura abaixo do mínimo neste dia."
- "Tudo certo! Sua escala está atualizada."

Evitar promessas absolutas de conformidade jurídica. O produto é uma ferramenta de apoio e deve orientar a validação com o RH e a convenção coletiva.

## Arquivos
- `assets/`: símbolos, ícones e assinaturas em SVG.
- `styles/brand-tokens.css`: tokens compatíveis com Tailwind CSS v4 (fonte única da paleta no app).
- `public/icons/`: ícones PNG do app instalável, gerados a partir de `escala-certa-icon.svg`.
