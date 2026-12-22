# HEXAEDRO no Render

A branch `render-postgres` usa um Web Service Node.js e PostgreSQL. O servidor atende a interface e a API no mesmo domínio. Não requer Supabase. A versão compilada da interface foi adaptada a partir do site recuperado. O banco começa vazio.

## Instalação

1. Use um PostgreSQL dedicado no Render. Escolha a mesma região para banco e site. Copie a Internal Database URL. Verifique os custos e a validade do plano antes de criar recursos.
2. Em New → Blueprint, selecione o repositório meugurps, branch render-postgres e render.yaml. O modelo usa uma instância web paga de 0,5 CPU e 512 MB. O PostgreSQL é cobrado separadamente. Se preferir configurar manualmente, use Node 24, build `npm ci --omit=dev`, start `npm start`, health check `/health` e uma instância.
3. Defina os valores abaixo em Environment. Nunca salve segredos no repositório nem no navegador dos jogadores.
4. Abra o endereço HTTPS do Web Service e use **Acessar conta** com o e-mail e a senha do mestre. O servidor cria as tabelas e o mestre na primeira inicialização. A opção Criar conta é para jogadores.

| Variável | Valor |
|---|---|
| DATABASE_URL | Vinculada pelo Blueprint ao banco existente Hexaedro vault na Virgínia |
| ADMIN_EMAIL | E-mail do mestre |
| ADMIN_PASSWORD | Senha gerada pelo Render. Consulte em Environment ou substitua por uma senha de 12 a 512 caracteres |
| SESSION_SECRET | Segredo aleatório de pelo menos 32 caracteres. O Blueprint gera automaticamente |
| NODE_ENV | production |

Para trocar a senha do mestre, altere ADMIN_PASSWORD e reinicie o serviço. Sessões do mestre serão invalidadas. A troca de SESSION_SECRET encerra todas as sessões. O servidor armazena hashes de senha com scrypt e usa cookies HttpOnly de sete dias. A senha do mestre também fica no ambiente do serviço. Restrinja o acesso ao painel.

## Escopo

Há uma mesa compartilhada. Novas contas exigem um convite de uso único com validade de 24 horas. O e-mail não é verificado. Todos os cadastrados veem campanhas e rolagens. Fichas ficam disponíveis para o dono e o mestre. Não há recuperação automática de senha por e-mail. A transmissão ao vivo usa Server-Sent Events em uma única instância. Faça backups do PostgreSQL antes de mudanças.

## Segurança da mesa

Em **Painel do mestre → Segurança**, gere um código por pessoa e envie em particular. O servidor guarda apenas o resumo do código. Revogue convites não usados. Suspenda uma conta para invalidar as sessões e impedir novos acessos sem excluir fichas. Reativar exige novo login.

A cota de 5 fichas por jogador vale para todas as campanhas juntas e é verificada no PostgreSQL em transação. Fichas anteriores são preservadas. O mestre não consome a cota. O servidor também limita cada jogador a 10 tentativas de criação por hora, 60 atualizações de ficha por minuto, 180 chamadas autenticadas por minuto, 6 conexões ao vivo e 1.200 registros de rolagem e auditoria por dia. Por IP há 600 chamadas de API por minuto e 35 tentativas de autenticação por 10 minutos. Os limites de frequência ficam em memória por instância e reiniciam com o processo. A cota de fichas e os bloqueios persistem.

O JSON do painel não contém todo o banco. Verifique a janela de recuperação no painel do Render, mantenha exportações PostgreSQL em armazenamento separado e teste restaurações em um banco isolado antes de qualquer troca. Restrinja acesso ao GitHub e Render com autenticação de dois fatores.

## Teste de integração

Use somente um banco descartável. Exporte as variáveis acima com valores fictícios, NODE_ENV=test e PORT=3000. Rode npm ci e npm start. Em outro terminal com as mesmas variáveis, execute LOCAL_TEST=1 npm test. Os testes gravam dados no banco.
