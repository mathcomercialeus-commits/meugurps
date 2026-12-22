create policy mesa_leitura on realtime.messages for select to authenticated
using (realtime.topic()='mesa-hexaedro-live' and extension='broadcast');
create policy mesa_envio on realtime.messages for insert to authenticated
with check (realtime.topic()='mesa-hexaedro-live' and extension='broadcast'
 and (public.hexa_master() or event in ('dice_roll','dice_roll_live')));
