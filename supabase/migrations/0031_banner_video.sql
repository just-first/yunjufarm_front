-- 메인 배너 영상. 관리자 → 콘텐츠 관리 → 메인 배너에서 영상(mp4·webm)이나 움직이는 GIF를 붙일 수 있습니다.
-- 영상이 있으면 메인 큰 화면에서 소리 없이 반복 재생하고, image_url은 영상이 뜨기 전·움직임 줄이기 사용자에게 보이는 대표 사진으로 씁니다.
-- 적용: Supabase 대시보드 → SQL Editor에 이 파일 전체를 붙여 넣고 Run. 여러 번 실행해도 안전합니다.

alter table public.banners add column if not exists video_url text;
comment on column public.banners.video_url is '배너 영상(mp4·webm) 또는 GIF 주소. 비우면 image_url 사진만 보인다.';

-- 영상 저장소(공개 읽기). 서버 함수는 4.5MB 넘는 요청을 못 받아서,
-- 관리자 화면이 서버에서 받은 1회용 업로드 주소(signed upload URL)로 브라우저에서 바로 올립니다. (/api/admin/banner-video)
-- 무료 요금제 전송량(월 5GB)을 아끼려고 한 파일 8MB까지만 받습니다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('banner-videos', 'banner-videos', true, 8388608, array['video/mp4', 'video/webm', 'image/gif'])
on conflict (id) do nothing;
