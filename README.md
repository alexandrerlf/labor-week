# Escala Certa · escala 5x2 para gestores de loja

PWA para criar e gerenciar a escala do time de acordo com a **EC 141/2026** (fim da escala 6x1), que vale a partir de **16/12/2026**.

## O que o app faz

- **Equipe**: cadastro com nome, função, jornada diária (6h, 8h, 8h24 ou outra), folgas preferidas, turno preferido, contatos, férias, atestados e licenças.
- **Gerador automático 5x2**: um motor de regras determinístico distribui as 2 folgas semanais, os domingos e os turnos e respeita a cobertura mínima por dia. Ajustes manuais ficam travados e são mantidos quando a escala é gerada de novo.
- **Setor com horário fixo** (modelo pronto em Equipe → "Modelo do setor"): cada pessoa tem o próprio horário (ex.: 8h–14h). Quem "varia 1 semana no mês" entra no **rodízio do fim do dia**: uma pessoa por semana cobre a faixa sem ninguém fixo (ex.: 14h–20h), em ordem contínua entre os meses; quem está de férias passa a vez.
- **Cobertura vinculada ao rodízio**: cada pessoa do rodízio pode ter quem cubra o horário normal dela na semana em que fecha o setor (no setor: quando a Thais faz 14–20, o Isaac faz 13–19).
- **Dias da folga na semana**: a folga de quem trabalha o sábado cai só nos dias permitidos (no setor: de terça a sexta, nunca na segunda); o gerador corrige a semana para nenhum dia ficar abaixo do mínimo.
- **Feriados**: só 2 pessoas trabalham (configurável), em revezamento: quem trabalhou no feriado anterior folga no próximo, depois vai quem trabalhou menos. Calendário automático: o app calcula sozinho os feriados nacionais (com a Sexta-feira Santa móvel) e os de Manaus/AM (05/09 e 24/10) de todos os anos. Dá para ignorar um feriado automático ou cadastrar extras à mão (ponte, Carnaval, feriado decretado).
- **Sábado com escala própria**: cada dia pode ter horário diferente (ex.: sábado 8h–18h) e turnos próprios, uma pessoa por turno (no setor: 8–14, 9–15, 11–17 e 12–18, este só com Isaac ou Dallyne). Com "equipes alternadas", quem trabalhou num sábado folga no seguinte, de forma contínua entre os meses; quem trabalha o sábado ganha uma folga num dia útil, e o rodízio do fim do dia pula quem está no sábado daquela semana.
- **Feriado com turnos fixos**: um plantão por turno (padrão 8h–14h e 12h–18h).
- **Aviso ao editar**: se uma mudança manual quebra uma regra (ex.: tirar uma das 2 folgas da semana), aparece um aviso na hora com a opção de desfazer.
- **Nada se perde**: tudo é salvo no aparelho a cada mudança (com cópia da versão anterior), também ao fechar ou minimizar a página; abas abertas ao mesmo tempo ficam iguais; o envio para a nuvem é refeito quando a internet volta; o cadastro de pessoa em andamento vira rascunho; as escalas de cada mês ficam salvas para reabrir e ajustar depois, e gerar de novo mantém os ajustes manuais.
- **Escala mensal**: gere o mês inteiro de uma vez (semanas de segunda a domingo que cobrem o mês).
- **Verificador**: aponta cada problema legal (mais de 5 dias, menos de 2 folgas, limite semanal ou diário, 7 dias seguidos, domingos, 11h entre jornadas, trabalho durante férias, faixa do expediente sem ninguém) e dá uma nota de conformidade.
- **Painel ao vivo**: quem trabalha hoje e quem está em turno agora, cobertura da semana, alertas e próximas férias. Com o Supabase ligado, sincroniza em tempo real entre celular e computador.
- **Exportar e compartilhar**: Excel no formato da planilha do setor (mês em grade: F nas folgas, vazio no horário normal, horários diferentes coloridos e o rodízio mesclado; depois uma aba por semana), PDF, WhatsApp, e-mail, compartilhamento nativo do celular e impressão.
- **Guia "Regras 5x2"** com o que o gestor precisa garantir e as fontes.
- **Tutorial e avisos do app**: tutorial na primeira visita (reabre em "Como usar"), convite para instalar o app com o que ele faz (botão "Instalar" no Android/Chrome e passo a passo no iPhone), aviso de sem internet e de nova versão.
- **Assistente opcional (SLM)**: um modelo pequeno comenta a semana e sugere ajustes. O motor de regras continua sendo a fonte da verdade.

## Regras aplicadas

| Regra | Base |
|---|---|
| 2 folgas remuneradas por semana, no mesmo mês | EC 141/2026 |
| Até 42h/semana de 16/12/2026 a 15/12/2027; 40h depois | EC 141/2026 + decreto de nov/2026 |
| Até 8h/dia (8h24 só com acordo/convenção ou liminar do STF, até 15/12/2027) | EC 141/2026, decreto, liminar STF |
| Folga no domingo ao menos 1x a cada 3 semanas no comércio | Lei 10.101/2000, art. 6º |
| Domingos alternados para mulheres | CLT art. 386 |
| Folga até o 7º dia seguido | OJ 410 SDI-1 TST |
| 11h entre jornadas; intervalo de 1h (>6h) ou 15 min (4h a 6h) | CLT arts. 66 e 71 |

É uma ferramenta de apoio. Confirme com o RH e com a convenção coletiva do sindicato local.

## Rodando

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # testes do gerador e do verificador
npm run build
```

Tudo é salvo no aparelho (localStorage) e, com login, também na conta (Supabase).

### Supabase (login e sincronização)

O app já aponta para o projeto `escala-certa` (URL e chave publishable em `src/lib/supabase.ts`; são públicas, os dados são protegidos por RLS). Variáveis `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` têm prioridade; `NEXT_PUBLIC_SUPABASE_URL=off` desliga a nuvem.

1. Migrações em `supabase/migrations/` (tabela `workspaces` com RLS por usuário e Realtime). Já aplicadas no projeto.
2. Login do gestor por **e-mail e senha** (sem envio de e-mail, então não precisa de SMTP). Crie a conta em Authentication → Users → Add user → Create new user, com senha e "Auto Confirm User", e desligue "Allow new users to sign up" em Authentication → Sign In / Providers. Para redefinir uma senha esquecida, use o mesmo painel; o gestor também troca a senha em Ajustes.

No primeiro login num aparelho que já tem dados diferentes dos da conta, o app pergunta qual versão usar e guarda a outra como cópia.

### Assistente (opcional)

Defina `AI_GATEWAY_API_KEY` e `NEXT_PUBLIC_AI_ENABLED=1`. O modelo padrão é pequeno e barato; troque com `AI_MODEL`.

### Deploy

Importe o repositório na Vercel (framework Next.js) e configure as variáveis acima.

## Identidade visual

O guia da marca está em `BRAND-GUIDELINES.md` ("Organização que funciona. Sempre."). `styles/brand-tokens.css` é a fonte única da paleta (importado por `src/app/globals.css`). Símbolos, ícones (principal, simplificado e monocromático) e assinaturas estão em `assets/`; os ícones do PWA em `public/icons/` são gerados a partir de `assets/escala-certa-icon.svg`.

- Navy (`ink-900`) para estrutura e navegação; azul (`brand-600`) para ação e seleção; celeste (`brand-400`) na marca.
- Verde, laranja e vermelho só para estados reais (conformidade, aviso, violação).
- Plus Jakarta Sans em toda a interface; horários e contagens com algarismos tabulares (classe `.num`).
- Componentes base em `src/components/ui.tsx`; marca em `src/components/Brand.tsx`.

## Estrutura

- `src/lib/rules.ts`: regras legais e verificador
- `src/lib/generator.ts`: gerador da escala 5x2
- `src/lib/holidays.ts`: calendário automático de feriados (nacionais + Manaus/AM)
- `src/lib/rotation.ts`: rodízio do fim do dia, revezamento de feriados, feriados nacionais e semanas do mês
- `src/lib/export.ts`: Excel, PDF, WhatsApp e e-mail
- `src/lib/store.tsx`: dados locais + sincronização Supabase
- `src/app/*`: telas (Painel, Escala, Equipe, Regras, Ajustes)
