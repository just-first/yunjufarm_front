-- 1) 1:1 문의 사진 첨부
--    사진에는 주문 화면·주소 같은 개인정보가 찍힐 수 있어 비공개 버킷에 둔다.
--    inquiries.images에는 버킷 안 경로({uid}/{파일})만 저장하고, 화면에 보일 때 서버가 잠깐 쓰는 주소(signed URL)를 만든다.
alter table public.inquiries add column if not exists images text[] not null default '{}';
comment on column public.inquiries.images is '1:1 문의 첨부 사진 경로(inquiry-images 버킷, 최대 3장)';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('inquiry-images', 'inquiry-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "문의 사진 조회" on storage.objects for select to authenticated
  using (bucket_id = 'inquiry-images' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));
create policy "문의 사진 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'inquiry-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "문의 사진 삭제" on storage.objects for delete to authenticated
  using (bucket_id = 'inquiry-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 2) 단골 농부(농부 소개 페이지의 [단골 맺기]). 로그인한 회원만, 본인 것만 보고 바꾼다.
create table if not exists public.farmer_follows (
  user_id    uuid not null references auth.users(id) on delete cascade,
  farmer_id  uuid not null references public.farmers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, farmer_id)
);
comment on table public.farmer_follows is '단골 농부. 탈퇴하면 함께 지운다.';

create index if not exists farmer_follows_farmer_id_idx on public.farmer_follows (farmer_id);

alter table public.farmer_follows enable row level security;

create policy "본인 단골" on public.farmer_follows
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
