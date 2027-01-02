# Segurança e privacidade

## Modelo
- Dados só no aparelho, cifrados com **AES-256-GCM** (IV aleatório de 96 bits por gravação, AAD amarrando contexto), chave **não exportável** derivada da senha com **PBKDF2-SHA256, 600.000 iterações, salt aleatório de 128 bits por cofre**.
- A senha nunca é armazenada. Sem ela, IndexedDB, backups e o Gist contêm só texto cifrado.
- Backups e sincronização usam o mesmo envelope cifrado (`mfin-backup`); a integridade é garantida pela tag do GCM (arquivo adulterado não abre).

## Auditoria — Fase 1 (15/12/2026)
| Item | Resultado |
|---|---|
| Dados financeiros no repositório | **Encontrado**: `LEIA-ME.md` (commit inicial) tinha 4 linhas com valores reais usados como exemplo de teste. Removido nesta versão. **Continua no histórico do Git** — ver "Saneamento do histórico". |
| Nomes de terceiros no código | 2 menções em textos de ajuda; trocadas por termos genéricos. |
| Tokens / credenciais / CPF / números de cartão | **Nenhum** em qualquer versão do repositório. O token do GitHub do usuário fica só dentro do cofre cifrado. |
| Arquivo de base inicial, PDFs, planilhas | Nunca versionados; agora bloqueados no `.gitignore`. |
| AES-GCM / IV / PBKDF2 / chave não exportável | Corretos. Testado: o IndexedDB não contém texto legível; o cofre decifra com a senha fora do app (Node), provando o formato; IV muda a cada gravação. |
| Fallback localStorage | Guarda o mesmo conteúdo cifrado. Aceitável. |
| Tentativas de senha | Atraso progressivo após 3 erros, mas o contador fica no aparelho: **protege contra tentativas manuais, não contra ataque offline** a uma cópia do cofre. A defesa real é a força da senha (mínimo 10 caracteres + medidor). |
| Nome de usuário | Guardado como hash SHA-256 (não é segredo; serve para evitar engano de conta). |
| Memória | Ao bloquear, chave e estado são descartados (`lock()`); campos de senha são limpos. JavaScript não permite apagar memória de forma garantida — limitação da plataforma. |
| XSS | Nenhum `innerHTML`/`eval`/`document.write` com dados; DOM só via `textContent`. Verificado em CI. Conteúdo externo (CoinGecko) é usado só como número. |
| Pacotes de correção | Não alteram `settings` (sincronização/segurança), `meta`, `audit`; simulados antes; desfazíveis. |
| Dependências externas | Nenhuma em produção. |

## Hospedagem (GitHub Pages)
| Proteção | Funciona no GitHub Pages? |
|---|---|
| HTTPS | Sim (forçado). |
| CSP via `<meta>` (hashes de script/estilo, `connect-src` restrito, `object-src 'none'`, `base-uri 'none'`) | **Sim**. |
| `frame-ancestors` / `X-Frame-Options` (clickjacking) | **Não** (só via cabeçalho, que o Pages não permite). Mitigado: o app se recusa a rodar dentro de iframe. |
| `_headers` (HSTS, nosniff, Referrer-Policy, Permissions-Policy) | **Não** no Pages. Mantido porque funciona se o site for movido para Cloudflare Pages ou Netlify. `Referrer-Policy` está também em `<meta>`. |
| `_redirects` | Não funcionava; removido. |
| `robots.txt`/`noindex` | Só pedem que buscadores não indexem; **não tornam o site privado**. O site é público por natureza; a proteção está na criptografia dos dados, não em esconder o código. |
| Termos do GitHub Pages | Proíbem uso comercial e dizem que o Pages não deve ser usado para "transações sensíveis como enviar senhas ou números de cartão". Este app **não envia senha nem dados a servidor** (tudo é processado no aparelho), então o uso pessoal é compatível. Alternativas gratuitas com cabeçalhos de segurança reais: **Cloudflare Pages** (lê o `_headers`). |

## Riscos remanescentes (e mitigação)
1. **Cadeia de publicação**: quem conseguir alterar a `main` pode publicar um app que capture a senha. Mitigar: 2FA no GitHub (obrigatório), proteção de branch na `main` exigindo PR aprovado, agentes trabalhando só em branches, revisão do diff antes do merge.
2. **Aparelho comprometido** (malware, extensão maliciosa, aparelho desbloqueado com app aberto): fora do alcance de qualquer app web. Mitigar: bloqueio automático curto.
3. **Esquecimento da senha**: sem recuperação por design. Mitigar: backups periódicos + senha em gerenciador.
4. **Gist "secreto"** é acessível a quem tiver o link (conteúdo cifrado; metadado visível: data da última alteração). Token com escopo mínimo (*Gists: read/write*) e prazo de validade.

## Saneamento do histórico (aguarda autorização)
Os valores do `LEIA-ME.md` continuam nos commits antigos. Opção: recriar a `main` com um único commit limpo (*force push*).
- Impacto: histórico antigo some do repositório; links para commits antigos deixam de funcionar; branches de outros agentes precisam ser recriadas a partir da nova `main`; o site continua igual.
- Limite: o GitHub pode manter cópias em cache de commits órfãos por um tempo; quem já clonou o repositório mantém a cópia. Remoção completa do cache requer pedido ao suporte do GitHub.
- Alternativa: tornar o repositório **privado** (o GitHub Pages em repositório privado exige plano pago) — por isso a recomendação é o force push.

## Autenticação futura
- **Face ID / Touch ID**: possível com WebAuthn + extensão **PRF** (passkey que deriva um segredo), suportada em Safari recente. A passkey cifra uma cópia da chave do cofre; a senha mestra continua obrigatória como alternativa. Exige teste em iPhone real antes de liberar.
- **2FA**: sem servidor, a "segunda etapa" não tem quem verificar; vale para a conta GitHub (sincronização). Com backend (Supabase), MFA TOTP no login do servidor + cofre cifrado ponta a ponta.

## Supabase × Gist (comparação)
| | Gist (atual) | Supabase |
|---|---|---|
| Custo | Grátis | Plano grátis (projetos pausam por inatividade) |
| Autenticação | Token pessoal | Login + MFA, RLS por usuário |
| Histórico de versões do cofre | Revisões do Gist (manual) | Tabela de versões |
| Conflitos | Detecção por data | Controle por revisão no servidor |
| Privacidade | Só cifrado | Só cifrado (E2E mantido) |
Recomendação: manter o Gist e adicionar histórico local de versões; migrar só se houver necessidade de mais aparelhos/pessoas.

## Incidentes e conformidade
Ver PLANO_DE_INCIDENTES.md e CONFORMIDADE.md. O servidor registra acessos (tipo, hora e nome do aparelho, sem IP) por 180 dias e exclui tudo com `POST /v1/erase`.

## Como reportar
Problemas de segurança: abra issue **sem** dados reais.

## Biblioteca de terceiros: pdf.js (v1.5.0)
- Cópia fixa do build *legacy* de `pdfjs-dist` 6.2.108 (Mozilla, Apache-2.0) em `src/vendor/pdfjs-6.2.108/` — não é baixada de CDN; atualização só por commit revisado.
- Carregada sob demanda (`import()` do mesmo domínio, permitido por `script-src 'self'`); worker do mesmo domínio. `isEvalSupported:false` e `disableFontFace:true`; a CSP continua bloqueando `eval`/`new Function` e fontes externas.
- O PDF é lido no aparelho; nada é enviado. Só são guardados os valores financeiros — CPF, conta, endereço e número completo de contrato não são gravados.

## Dados de mercado (v1.8.0)
- Consultas diretas do aparelho a `brapi.dev` (cotações B3), `api.coingecko.com` (cripto) e `api.bcb.gov.br` (IPCA/CDI/Selic). Só códigos de ativos/séries são enviados; nenhum dado pessoal.
- O token da brapi é do próprio usuário, fica dentro do cofre cifrado (e no backup/sincronização cifrados) e é exibido mascarado. Como app pessoal isso é aceitável; num produto comercial, o token iria para um servidor intermediário (ver PRODUCT.md).
- Atualizações automáticas usam `mutate` com `noUndo`/`noAudit` e não redesenham a tela com um campo em foco.
