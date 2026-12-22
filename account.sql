-- Apply once to a dedicated Supabase project.
begin;
create schema vg;
revoke all on schema vg from public, anon, authenticated;
create table vg.players(
 id uuid primary key references auth.users on delete cascade,
 tag uuid unique not null default gen_random_uuid(),
 handle text not null check(char_length(handle) between 2 and 20),
 avatar int not null default 0 check(avatar between 0 and 5),
 listed boolean not null default false,
 seen timestamptz not null default now()
);
create unique index vg_name on vg.players(lower(handle));
create table vg.links(
 sender uuid references vg.players on delete cascade,
 recipient uuid references vg.players on delete cascade,
 accepted boolean not null default false,
 room text check(room ~ '^[A-Z0-9]{5}$'),
 inviter uuid,
 until_at timestamptz,
 primary key(sender,recipient),check(sender<>recipient)
);
create unique index vg_pair on vg.links(least(sender,recipient),greatest(sender,recipient));
create table vg.results(
 player uuid references vg.players on delete cascade,
 match uuid not null, round_no int not null check(round_no>0),
 opponent uuid references vg.players on delete set null,
 kind text not null check(kind in ('bot','daily','private','random')),
 score int not null check(score in (-1,0,1)),
 created timestamptz not null default clock_timestamp(),
 primary key(player,match,round_no),check(player<>opponent)
);
create index vg_results_time on vg.results(player,created desc);
alter table vg.players enable row level security;
alter table vg.links enable row level security;
alter table vg.results enable row level security;

-- Independent, complementary reports from two accounts are required.
create view vg.ranked as
 select a.player,a.match,a.round_no,a.score
 from vg.results a join vg.results b
 on b.player=a.opponent and b.opponent=a.player and b.match=a.match
 and b.round_no=a.round_no and b.kind=a.kind and b.score=-a.score
 where a.kind in ('private','random');

create function public.vg_account(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 target uuid;
 handle_in text:=btrim(payload->>'name');
 result jsonb;
begin
 if me is null then raise exception 'login_required'; end if;
 if action='profile' then
   insert into vg.players(id,handle,avatar,listed)
   values(me,handle_in,(payload->>'avatar')::int,(payload->>'listed')::boolean)
   on conflict(id) do update set handle=excluded.handle,avatar=excluded.avatar,listed=excluded.listed;
 end if;
 if not exists(select from vg.players where id=me) then return '{"setup":true}'; end if;
 if action='away' then
   update vg.players set seen=now()-interval '2 minutes' where id=me;
   return '{}';
 end if;
 update vg.players set seen=now() where id=me;
 if action='report' then
   if payload->>'kind' in ('private','random') then
     select id into target from vg.players where tag=(payload->>'opponent')::uuid and id<>me;
   end if;
   insert into vg.results(player,match,round_no,opponent,kind,score)
   values(me,(payload->>'match')::uuid,(payload->>'round')::int,target,payload->>'kind',(payload->>'score')::int)
   on conflict do nothing;
 elsif action='request' then
   select id into target from vg.players where lower(handle)=lower(handle_in) and id<>me;
   if target is null then raise exception 'unknown_player'; end if;
   insert into vg.links(sender,recipient) values(me,target) on conflict do nothing;
 elsif action in ('accept','remove','invite','decline') then
   select id into target from vg.players where tag=(payload->>'tag')::uuid;
   if action='accept' then
     update vg.links set accepted=true where sender=target and recipient=me;
   elsif action='remove' then
     delete from vg.links where (sender=me and recipient=target) or (sender=target and recipient=me);
   elsif action='invite' then
     update vg.links set room=payload->>'room',inviter=me,until_at=now()+interval '3 minutes'
     where accepted and ((sender=me and recipient=target) or (sender=target and recipient=me));
   else
     update vg.links set room=null where (sender=me and recipient=target) or (sender=target and recipient=me);
   end if;
 elsif action='cancel' then
   update vg.links set room=null where inviter=me and room=payload->>'room';
 end if;
 select jsonb_build_object('tag',p.tag,'name',p.handle,'avatar',p.avatar,'listed',p.listed) into result from vg.players p where p.id=me;
 result:=result||jsonb_build_object('friends',coalesce((
   select jsonb_agg(jsonb_build_object('tag',p.tag,'name',p.handle,'avatar',p.avatar,
   'state',case when l.accepted then 'friend' when l.sender=me then 'out' else 'in' end,
   'online',l.accepted and p.seen>now()-interval '70 seconds',
   'room',case when l.accepted and l.inviter<>me and l.until_at>now() then l.room end) order by p.handle)
   from vg.links l join vg.players p on p.id=case when l.sender=me then l.recipient else l.sender end
   where me in (l.sender,l.recipient)),'[]'::jsonb));
 if action='ping' then return result; end if;
 select result||jsonb_build_object('wins',count(*) filter(where score=1),'draw',count(*) filter(where score=0),
   'loss',count(*) filter(where score=-1),'xp',coalesce(sum(case score when 1 then 30 when 0 then 15 else 5 end),0))
 into result from vg.results where player=me;
 with series as (select score,count(*) filter(where score<>1) over(order by created) grp from vg.results where player=me),
 runs as (select grp,count(*) filter(where score=1) n from series group by grp)
 select result||jsonb_build_object('best',coalesce(max(n),0),'streak',coalesce((select n from runs order by grp desc limit 1),0)) into result from runs;
 return result||jsonb_build_object('history',coalesce((
   select jsonb_agg(to_jsonb(h) order by h.created desc) from (
    select a.created,a.kind,a.score,p.handle as name,r.player is not null as ranked
    from vg.results a left join vg.players p on p.id=a.opponent
    left join vg.ranked r using(player,match,round_no)
    where a.player=me order by a.created desc limit 25) h),'[]'::jsonb),
   'leaders',coalesce((select jsonb_agg(to_jsonb(t) order by t.points desc,t.name) from (
    select p.handle as name,p.avatar,sum(case r.score when 1 then 3 when 0 then 1 else 0 end) as points,
      count(*) filter(where r.score=1) as wins
    from vg.ranked r join vg.players p on p.id=r.player where p.listed
    group by p.id order by points desc,p.handle limit 100) t),'[]'::jsonb));
end $$;
revoke all on function public.vg_account(text,jsonb) from public,anon;
grant execute on function public.vg_account(text,jsonb) to authenticated;
create schema vg_internal;
revoke all on schema vg_internal from public,anon,authenticated;
grant usage on schema vg_internal to authenticated;
alter view vg.ranked set (security_invoker=true);
alter function public.vg_account(text,jsonb) set schema vg_internal;
create function public.vg_account(action text,payload jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$
 select vg_internal.vg_account(action,payload)
$$;
revoke all on function public.vg_account(text,jsonb) from public,anon;
grant execute on function public.vg_account(text,jsonb) to authenticated;
commit;
