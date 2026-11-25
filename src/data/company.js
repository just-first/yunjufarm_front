// 출처: https://yunjufarm.co.kr 하단 정보 및 회사소개 페이지
export const company = {
  name: '윤주(주)농업회사법인',
  ceo: '배윤주',
  address: '충남 천안시 서북구 동서대로 163, 충남타워 1002호 (여성기업종합지원센터)',
  phone: '041-544-2566',
  email: 'olive7083@naver.com',
  bizNumber: '235-87-03341',
  mailOrderNumber: '2025-충남천안-2000',
  // 카카오톡 채널 주소 (예: https://pf.kakao.com/_xxxxx). 넣으면 상품 상세 '구매 안내'에 카카오톡 상담 버튼이 생깁니다.
  kakaoChannel: process.env.NEXT_PUBLIC_KAKAO_CHANNEL_URL || '',
  // 고객센터 업무시간. 푸터·고객센터·상추봇이 이 값을 함께 씁니다.
  hours: {
    weekday: '평일 09:00 ~ 18:00',
    lunch: '점심 13:00 ~ 14:00',
    closed: '토·일·공휴일 휴무',
  },
}
