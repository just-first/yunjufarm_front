-- 상품 상세의 '긴 상세 이미지'(상품 설명 맨 위에 통으로 보이는 세로로 긴 사진) 자리를 추가한다.
-- 윤주 홈페이지 상품처럼 상세 설명을 이미지 한 장으로 만든 상품을 그대로 옮기기 위해서다.
-- 갤러리(hero·texture·contents·farm·usage)와 달리 썸네일로 쓰지 않는다.
alter type public.image_slot add value if not exists 'detail';
