# HEXAEDRO · nova instalação

Esta versão exige um projeto Supabase novo. Não aplique as migrações no projeto original.

1. Execute os dois arquivos de supabase/migrations em ordem no SQL Editor. Mantenha a confirmação de e-mail ligada e desative o acesso público aos canais do Realtime.
2. Preencha public/config.js com a URL e a chave publicável sb_publishable_ do projeto. Nunca inclua chaves secretas. Configure Site URL no Supabase para o endereço do Render.
3. Publique usando render.yaml no Render. Crie sua conta pelo site e confirme o e-mail.
4. Em Authentication → Users, confira seu e-mail e copie o UUID. No SQL Editor, execute supabase/mestre.sql substituindo o marcador pelo UUID. Saia e entre de novo.

O mestre pode gerenciar campanhas e ver todas as fichas. Jogadores veem suas próprias fichas. Campanhas e rolagens são compartilhadas entre as contas autenticadas da mesa. O histórico antigo não é migrado.
