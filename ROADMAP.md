# Roadmap

Legenda: 🗓 Planejado · 🔧 Em desenvolvimento · ✅ Implementado · 🧪 Testado · ⏳ Aguardando aprovação · 🚀 Publicado

## Fase 1 — Segurança e privacidade
- 🧪⏳ Remover dados reais do repositório (LEIA-ME) e nomes do código
- ⏳ Saneamento do histórico (force push) — **aguarda autorização**
- 🧪⏳ Auditoria de criptografia, sincronização, hospedagem (SECURITY.md)
- 🧪⏳ Anti-clickjacking em JS; Enter nos formulários; clique duplo bloqueado
- 🧪⏳ Código-fonte, build, testes sintéticos e documentação no repositório
- ✅⏳ CI no GitHub Actions (build/integridade, varredura de segredos, testes)
- 🗓 Proteção de branch na `main` (configuração do dono)

## Fase 2 — Confiabilidade
- 🗓 Histórico local de versões do cofre (últimas N gravações) + restauração
- 🗓 Backup automático antes de importação, correção e atualização
- 🗓 Revisão do cofre (contador de revisão) na sincronização; indicador de alterações pendentes
- 🗓 Testes WebKit (Safari) automatizados
- 🗓 Valores monetários em centavos inteiros nas somas críticas

## Fase 3 — Automação
- 🗓 Importar OFX/CSV (Itaú, BB, Mercado Pago, XP) com detecção de duplicidade e conferência
- 🗓 Importar XLSX da fatura Itaú e relatório de NFS-e (sem nomes de pacientes)
- 🗓 Importar PDF (contracheque JF, extrato BB) com pdf.js empacotado localmente
- 🗓 Conciliação previsto × realizado; previsão 30/60/90/365 dias; "quanto posso gastar"

## Fase 4 — Planejamento
- 🗓 Painel **Liberdade Financeira** (liberação por mês/ano, % comprometida, cenários 25/50/75/100% investidos)
- 🗓 Central de dívidas: amortização recorrente, uso de investimentos, estratégia "maior liberação de caixa"
- 🗓 Central médica (lucro, margem, ticket médio, sazonalidade, ponto de equilíbrio)
- 🗓 Previdência e independência financeira (RPPS + Funpresp + Benefício Especial com parâmetros manuais e fontes oficiais)

## Fase 5 — Experiência premium
- 🗓 Face ID via WebAuthn PRF (com teste em iPhone real)
- 🗓 Ocultar valores, dashboard personalizável, pesquisa global
- 🗓 Relatórios trimestrais/semestrais, XLSX
- 🗓 Notificações (limitações de Web Push no iOS: requer app instalado e servidor de push)
