# HEXAEDRO no Render

A branch `render-postgres` usa um Web Service Node.js e PostgreSQL. O servidor atende a interface e a API no mesmo domínio. Não requer Supabase. A versão compilada da interface foi adaptada a partir do site recuperado. O banco começa vazio.

## Instalação

1. Use um PostgreSQL dedicado no Render. Escolha a mesma região para banco e site. Copie a Internal Database URL. Verifique os custos e a validade do plano antes de criar recursos.
2. Em New → Blueprint, selecione o repositório meugurps, branch render-postgres e render.yaml. O modelo usa um serviço web gratuito que pode hibernar. Se preferir configurar manualmente, use Node 24, build `npm ci --omit=dev`, start `npm start`, health check `/health` e uma instância.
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

Há uma mesa compartilhada. O cadastro de jogadores é aberto e dispensa confirmação por e-mail. Todos os cadastrados veem campanhas e rolagens. Fichas ficam disponíveis para o dono e o mestre. Não há recuperação automática de senha por e-mail. A transmissão ao vivo usa Server-Sent Events em uma única instância. Faça backups do PostgreSQL antes de mudanças.

## Teste de integração

Use somente um banco descartável. Exporte as variáveis acima com valores fictícios, NODE_ENV=test e PORT=3000. Rode npm ci e npm start. Em outro terminal com as mesmas variáveis, execute LOCAL_TEST=1 npm test. Os testes gravam dados no banco.
