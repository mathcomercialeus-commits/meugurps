# Hexaedro no Render

Esta cópia usa o Supabase do site original. Contas e dados continuam no mesmo serviço. Antes de publicar, confirme que você controla esse projeto e que as regras de acesso estão corretas. Se o projeto estiver indisponível, a tela pode abrir mesmo com o login sem funcionar.

## Publicação pelo GitHub

1. Extraia o ZIP. Crie um repositório privado no GitHub.
2. Em “Add file” → “Upload files”, envie a pasta public inteira, render.yaml e README.md. Salve em “Commit changes”. Confira se render.yaml e public aparecem juntos na raiz do repositório.
3. Em https://dashboard.render.com/ escolha “New” → “Blueprint”. Conecte o repositório, confira o site estático e confirme a criação.
4. Abra o endereço onrender.com gerado. Confira a página inicial e teste com sua própria conta.
5. No Supabase, em Authentication → URL Configuration, adicione o endereço novo às Redirect URLs para os fluxos de autenticação usados. Preserve o endereço antigo se ainda estiver em uso. Revise o Site URL antes de trocar o destino padrão dos e-mails.

## Configuração manual alternativa

Escolha New → Static Site, conecte o mesmo repositório e deixe Root Directory vazio.
Use Build Command `test -s public/index.html` e Publish Directory `public`.
Em Redirects/Rewrites adicione origem `/*`, destino `/index.html`, ação Rewrite.

## Teste local

Execute `python -m http.server 8000 --bind 127.0.0.1 --directory public` na pasta extraída e abra http://127.0.0.1:8000/.

O JavaScript é a versão compilada e formatada. A configuração pública do Supabase está embutida em programa.js. Nunca coloque uma chave secreta ou service_role em public. Um banco independente exige recriar estrutura, políticas, autenticação e migrar dados separadamente.
