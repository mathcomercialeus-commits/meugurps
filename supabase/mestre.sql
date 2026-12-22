-- Execute apenas no SQL Editor do projeto novo, com o UUID da conta confirmada.
do $$
declare alvo uuid := 'SUBSTITUA_PELO_UUID';
begin
 update public.profiles p set role='master' from auth.users u
 where p.id=alvo and u.id=p.id and u.email_confirmed_at is not null and u.email is not null;
 if not found then raise exception 'Conta ausente ou e-mail ainda não confirmado'; end if;
end $$;
