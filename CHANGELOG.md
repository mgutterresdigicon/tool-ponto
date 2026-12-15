# Changelog

Histórico das principais alterações do projeto.

Este arquivo segue o formato [Keep a Changelog](https://keepachangelog.com/pt-BR),
e este projeto segue o [versionamento semântico](https://semver.org/lang/pt-BR/).

## [Não publicado]

## [2.6.0] - 2026-12-15

### Adicionado

- Carga horária/dia por período: o campo "Carga/Dia" agora pertence ao período selecionado e é salvo em `cargaDia` no documento `pontos/{uid}/periodos/{ano_mes}`, junto às linhas. Alterar a carga de um período não afeta os totais nem a HE Acum. dos outros.
- Herança de carga: um período sem carga salva herda a do período anterior mais recente que tenha uma (até 12 para trás, atravessando o ano) ou 08:48 se não houver nenhuma. A herança só é gravada ao clicar em Salvar.
- Backup JSON inclui a carga de cada período (chaves `pontoCargaAAAA_MM`, ex.: `"pontoCarga2026_05": "08:48"`). Backups antigos, sem carga, continuam importando normalmente.

### Modificado

- Importar JSON passou a validar as chaves: só importa `pontoAAAA_MM` (lista de linhas) e `pontoCargaAAAA_MM` (formato `HH:MM`); chaves desconhecidas são ignoradas.
- Salvar grava com `merge`, preservando a carga já gravada nos períodos que não foram abertos na sessão.

## [2.5.3] - 2026-10-01

### Adicionado

- Botão **Registrar**: animação de press (scale + ripple verde) ao acionar; cooldown visual de 60s após o registro mostrando a contagem regressiva `(59s… 1s)`, prevenindo registros duplicados no mesmo minuto.
- Botão **Mostrar linhas**: estado visual on/off — borda e texto em `#00d4ff` quando ativo, voltando ao estilo padrão ao desativar.
- Transição suave (`transition`) em todos os botões da barra de ações.

## [2.5.2] - 2026-10-01

### Corrigido

- Modal de configurações de notificações: botão ✕ agora fica fixo no topo durante o scroll. O conteúdo foi envolvido em `.settings-modal-body` com `overflow-y: auto`, enquanto o header usa `position: sticky` e o modal em si não rola mais.

## [2.5.1] - 2026-10-01

### Corrigido

- `calcHe` no backend usava `new Date()` (UTC do servidor) em vez do horário BRT já calculado, causando offset de 3h no cálculo de HE para turnos abertos.
- `checkHeZero` / `checkHeAcumZero`: removida tolerância de ±5min redundante; `calcHe` já retorna `0` quando `|diff| < 6min`, então a comparação `heNow === 0` é o critério correto. A tolerância anterior fazia disparar com até −3:05 de HE.

## [2.5.0] - 2026-10-01

### Adicionado

- Notificação **HE Diária Zerada** (⚖️): avisa quando as horas extras do dia cruzam zero, tanto de positivo→zero quanto de negativo→zero. Configurável no modal de notificações.
- Notificação **HE Acumulada Zerada** (⚖️): avisa quando o saldo acumulado do período inteiro cruza zero. Configurável independentemente.
- Merge automático: quando HE diária e acumulada zeram no mesmo minuto, é enviada uma única notificação combinada em vez de duas separadas.
- Deduplicação por transição de sinal: cada cruzamento de zero dispara apenas uma vez por dia (armazenado em `notif_fired_{dateKey}` no Firestore).

### Corrigido

- Duplicação de notificações no foreground: payload FCM agora usa apenas `data` (sem campo `notification`), impedindo que o Firebase SDK exiba automaticamente uma notificação sem ícone. O display é 100% controlado por `onMessage` (app aberto) e `onBackgroundMessage` (app fechado).
- Ícones de notificação no Android: trocados de SVG para PNGs com canal alfa (`icon-notification-96.png` / `72.png`), corrigindo o quadrado sólido que aparecia antes.

## [2.4.5] - 2026-09-26

### Alterado

- Notificações agora têm o FCM backend como **única fonte de verdade**, eliminando duplicações.
  - App aberto (foreground): `initFCMForeground()` escuta `onMessage` do FCM e exibe a notificação recebida do backend via Service Worker. O frontend não calcula nem dispara mais nada enquanto online.
  - App fechado (background): `onBackgroundMessage` no `sw.js` exibe normalmente via push FCM (sem alteração).
  - Offline / SW indisponível: `checkNotifications()` continua como fallback (comportamento preservado).
- `notifications.js`: removida dependência circular em `ponto.js` — `timeToMin` agora é cópia local.
- `auth.js`: chama `initFCMForeground(messaging)` após o registro do SW e do token FCM.

## [2.4.4] - 2026-09-10

### Corrigido

- Duplicação/triplicação de notificações causada pelo reset global do `fired` via `rowSig`: qualquer alteração nos horários zerava todas as chaves, fazendo regras cujo alvo já passou dispararem novamente.
- Nova lógica de deduplicação por **target**: `fired[key] = target` (minutos). Uma notificação só é bloqueada se o `target` calculado agora for igual ao que foi salvo no disparo anterior. Se os horários mudaram (novo `target`), dispara automaticamente para o novo horário sem resetar outras regras.
- Mesma lógica aplicada no frontend (`notifications.js`) e backend (`functions/index.js`).

## [2.4.3] - 2026-09-09

### Corrigido

- Jornada máxima: regra agora exige entrada aberta (sem saída correspondente), igual à carga diária. Não dispara mais após o expediente encerrado.
- Backend: reset do `fired` agora usa assinatura completa da linha (`e1,s1,e2,s2,e3,s3`) em vez de apenas `s1`. Qualquer alteração nos horários registrados invalida o cache e evita atraso nas notificações por deduplicação obsoleta.

## [2.4.2] - 2026-09-09

### Corrigido

- Duplicação de notificações: `send()` agora usa exclusivamente o Service Worker quando disponível. Antes, `new Notification()` e `reg.showNotification()` eram chamados em paralelo com tags diferentes, resultando em 2 notificações para o mesmo evento.
- Carga diária completa: regra agora exige que o turno correspondente esteja **aberto** (sem saída registrada) para disparar. Antes disparava mesmo após o expediente encerrado.

## [2.4.1] - 2026-09-08

### Corrigido

- Regra 1 (retorno do intervalo): passa a usar `s2` como referência quando T3 está ativo (intervalo T2→T3), caso contrário `s1`. `before=0` dispara apenas o aviso exato.
- Regra 2 (carga diária): alvo corrigido para **Saída Normal** da tabela (`e1 + carga + intervalos`), em vez de valor fixo. Só notifica quando `e2` está preenchida (ou `e3` com T3 ativo).
- Regra 3 (turno máximo): limitado a T1 e T2 conforme especificação. T3 removido. `before=0` dispara apenas o aviso exato.
- Regra 4 (jornada máxima): alvo corrigido para **Saída Extra** da tabela (`e1 + 600 + intervalos`), em vez de valor fixo.
- Regra 5 (intervalo mínimo entre jornadas): cálculo passa a usar a última saída do **dia atual** (`s3 > s2 > s1`) em vez do dia anterior. `before=0` dispara apenas o aviso exato.
- Removida janela de tolerância (`WINDOW_MIN`) no frontend — notificações agora disparam no minuto exato sem atraso.
- Janela do backend (Cloud Scheduler) reduzida de 60s para 30s.

## [2.4.0] - 2026-09-07

### Adicionado

- Notificações do sistema via FCM (Firebase Cloud Messaging) — funcionam mesmo com o app completamente fechado no celular.
- Cloud Function `checkNotifications` agendada a cada minuto que verifica os horários registrados e envia push para todos os dispositivos do usuário.
- 5 regras de notificação configuráveis: retorno do intervalo, carga diária completa, turno máximo, jornada máxima e intervalo mínimo entre jornadas.
- Cada regra dispara dois avisos: antecipado (X min antes) e no momento exato.
- Modal de configurações de notificações com botão X, textos de ajuda por seção e campos `type="time"` para duração.
- Botão ⚙️ movido para a barra de ações principais (ao lado do 📁).
- Toasts substituem modais informativos (✔ Salvo, ⚠ Aviso, ⚠ Erro).
- PWA: `manifest.json` e ícone SVG — remove botão "Cancelar inscrição" nas notificações do Android.
- Service Worker (`sw.js`) para exibir notificações no Chrome desktop via `showNotification()`.
- Configurações de notificação salvas por usuário no Firestore (`config/{uid}/data/ponto_notification_settings`).
- FCM tokens salvos por dispositivo no Firestore (`config/{uid}/fcm_tokens/{token}`).
- `firestore.rules` versionado no repositório.
- `tools/full-tool.js`: backup corrigido para capturar documentos implícitos via `listDocuments()`.
- `tools/seed-data.js`: popula o emulador com dados de produção, detecta backup mais recente automaticamente.

### Corrigido

- Tick de minuto sincronizado no segundo `:00` do relógio (era baseado em epoch Unix, podia disparar em qualquer segundo).
- Bug de falso positivo na detecção de nova versão: `normalizeVersion()` remove todo whitespace, fetch inicial usa `?t=Date.now()` para evitar cache.
- Configurações de notificação agora sempre priorizadas do Firestore ao abrir o modal (sync entre dispositivos).
- `toggleSetting` atualiza o botão diretamente sem recarregar do Firestore (evitava race condition).
- Mapa `TOGGLE_BTN_IDS` para associar corretamente `settingId` ao ID do botão HTML (camelCase vs snake_case).

## [2.3.1] - 2026-07-07

### Corrigido

- Ao editar período, o dia exibido ficava 1 a menos do selecionado devido a interpretação de data em UTC (fuso horário -03:00).
- Ao reduzir o fim de um período, dias que ficaram fora do intervalo eram mantidos na visualização em vez de serem movidos para o próximo período.
- `ensureToday` não verificava se o dia atual pertencia ao período selecionado, podendo adicionar o dia corrente em um período incorreto.

## [2.3.0] - 2026-07-02

### Corrigido

- Períodos editados não estavam sendo salvos no firebase, apenas no localStorage.

### Adicionado

 - Campo de HE Acumulada para o usuário saber a quantidade de horas extras acumuladas até os dias aneriores.

## [2.2.5] - 2026-07-01

### Corrigido

- Ajuste de visualização das linhas quando turno3 estiver habilitado em alguma linha.

## [2.2.4] - 2026-07-01

### Corrigido

- Horários de saída agora somam intervalo2, quando entrada do turno 3 for adicionado.

## [2.2.3] - 2026-06-23

### Corrigido

- Footer cortado no navegador mobile: usa `100dvh` para descontar barra de navegação

## [2.2.2] - 2026-06-23

### Corrigido

- Dia atual agora é garantido na tabela após carga de dados e após sync realtime
- Dia atual não desaparece mais quando o listener do Firestore atualiza a tabela

## [2.2.1] - 2026-06-22

### Adicionado

- Verificação automática de nova versão a cada 60s (compara arquivo VERSION)
- Botão 🔄 com pulso verde quando há atualização disponível
- Texto "Mostrar linhas" no botão de toggle de dias

### Modificado

- Bloco de botões (Registrar, Salvar, etc.) movido para após Carga/Bônus em nova linha

## [2.2.0] - 2026-06-22

### Adicionado

- Botão 📋 para mostrar/ocultar dias anteriores (padrão: só dia atual visível)
- Confirmação ao remover linha com dados preenchidos ("Deseja remover o dia X?")
- Novo dia adicionado automaticamente à meia-noite
- Tooltips descritivos em todos os botões

### Modificado

- Dias futuros vazios não são mais exibidos (nem gerados, nem carregados do banco)
- Campo Carga estilizado igual aos campos calculados (Total1, Total2)
- Removidos placeholders "HH:MM" dos campos de horário

## [2.1.1] - 2026-06-22

### Modificado

- Períodos sem dados salvos geram linhas apenas até o dia atual (dias futuros vazios não aparecem)
- Ao carregar dados salvos, linhas de dias futuros sem dados preenchidos são filtradas
- Novo dia é adicionado automaticamente à meia-noite (se for dia útil)
- Linhas adicionadas manualmente pelo usuário são sempre preservadas

### Adicionado

- Botão "⏱ Registrar" para marcar ponto com hora atual automaticamente
- Sincronização em tempo real entre dispositivos via Firestore onSnapshot
- Gerenciamento de usuários com aprovação/rejeição de solicitações
- Botão de solicitação de acesso para novos usuários
- Polling de solicitações pendentes (badge no botão admin)
- Arquivo VERSION para controle de versão dinâmico
- Layout responsivo com header fixo e footer fixo
- Botão 🔄 para refresh no celular
- Botão 📁 para colapsar/expandir opções de exportação

### Modificado

- Layout reformulado: header fixo (usuário + título + botões), tabela com scroll central, footer com totais
- Cabeçalho da tabela agora é uma única linha com "Saída" integrado
- Summary no footer com wrap adequado no mobile

## [2.0.0] - 2026-06-17

### Adicionado

- Migração para Firebase (Auth Google + Firestore + Hosting)
- Separação em múltiplos arquivos JS (ES modules)
- Login com autenticação Google e controle de acesso por email
- Persistência no Firestore com fallback para localStorage
- Exportação/importação JSON e CSV
- Admin pode gerenciar usuários autorizados via interface

### Modificado

- Estrutura reorganizada: `public/` com HTML + CSS + JS separados
- Dados salvos como string JSON no Firestore (evita nested arrays)

## [1.0.1] - 2026-05-28

### Adicionado

- Tolerância de 6 minutos para hora-extra
- Turno 3 sob demanda (botão ³ por linha)
- Auto-formatação de horário (0600 → 06:00)
- Navegação por Enter entre campos
- Períodos configuráveis com ajuste automático de adjacentes
- Carga calculada automaticamente (|8:48 - Bônus + Comp|)
- Saída Normal e Extra calculadas com intervalo real
- Atualização em tempo real usando hora atual como saída provisória
- Exportar/importar JSON como backup
- Modal customizado para alertas e confirmações
- Seletor de ano com navegação por setas

## [1.0.0] - 2026-05-28

### Adicionado

- Versão inicial standalone (ponto.html)
- Tabela com colunas: Dia, Bônus, Carga, Comp, E1/S1, E2/S2, Total, Azure, Hora-Extra
- Cálculos automáticos baseados na planilha Ponto_2026.xlsm
- Geração automática de dias úteis por período
- Armazenamento em localStorage
- Exportação CSV

[Não publicado]: https://github.com/mgutterresdigicon/tool-ponto/compare/v2.6.0...HEAD
[2.6.0]: https://github.com/mgutterresdigicon/tool-ponto/releases/tag/v2.6.0
[2.2.3]: https://github.com/mgutterresdigicon/tool-ponto/compare/v2.2.2...v2.2.3
[2.2.2]: https://github.com/mgutterresdigicon/tool-ponto/compare/v2.2.1...v2.2.2
[2.2.1]: https://github.com/mgutterresdigicon/tool-ponto/compare/v2.2.0...v2.2.1
[2.2.0]: https://github.com/mgutterresdigicon/tool-ponto/compare/v2.1.1...v2.2.0
[2.1.1]: https://github.com/mgutterresdigicon/tool-ponto/compare/v2.1.0...v2.1.1
[2.0.0]: https://github.com/mgutterresdigicon/tool-ponto/releases/tag/v2.0.0
[1.0.1]: https://github.com/mgutterresdigicon/tool-ponto/releases/tag/v1.0.1
[1.0.0]: https://github.com/mgutterresdigicon/tool-ponto/releases/tag/v1.0.0
