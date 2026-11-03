-- 회원가입 동의 항목 중 "마케팅 정보 수신 동의" 문구도 이용약관·개인정보처리방침처럼 policies 테이블에서
-- 버전별로 관리한다(관리자 → 콘텐츠 관리 → 정책 페이지, 손님 화면 /policy/marketing).
-- 회원의 동의 기록(consents.kind = 'marketing')은 이 문서의 버전과 짝을 맞춘다.

alter type public.policy_kind add value if not exists 'marketing';

-- 되돌리기: enum 값은 지울 수 없다. 쓰지 않으면 그대로 둬도 무해하다.
