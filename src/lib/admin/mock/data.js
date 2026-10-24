// 관리자 화면 확인용 목데이터입니다. 실제 데이터가 아닙니다.
// 판매자·상품·주문·회원은 id로 서로 연결되어 있습니다.
// 날짜 기준일: 2026-10-24

export const TODAY = '2026-10-24'

export const sellers = [
  { id: 's1', name: '성환 배 농가', owner: '김성환', phone: '010-2381-4410', region: '충남 천안 성환', bizNumber: '312-81-22014', status: 'active', appliedAt: '2026-03-02', approvedAt: '2026-03-05', productCount: 2, monthSales: 4_820_000, orderCount: 132, rating: 4.9, responseRate: 98 },
  { id: 's2', name: '천안 사과 농가', owner: '이정민', phone: '010-5512-0937', region: '충남 천안', bizNumber: '312-90-44102', status: 'active', appliedAt: '2026-03-11', approvedAt: '2026-03-13', productCount: 2, monthSales: 3_150_000, orderCount: 104, rating: 4.8, responseRate: 95 },
  { id: 's3', name: '금산 깻잎 농가', owner: '박영숙', phone: '010-7720-1185', region: '충남 금산', bizNumber: '305-11-87321', status: 'active', appliedAt: '2026-04-01', approvedAt: '2026-04-03', productCount: 1, monthSales: 1_240_000, orderCount: 210, rating: 4.7, responseRate: 72 },
  { id: 's4', name: '논산 딸기농장', owner: '최민호', phone: '010-3348-9021', region: '충남 논산', bizNumber: '308-24-55190', status: 'active', appliedAt: '2026-04-20', approvedAt: '2026-04-22', productCount: 2, monthSales: 2_680_000, orderCount: 141, rating: 4.6, responseRate: 88 },
  { id: 's5', name: '당진 해풍농원', owner: '정해림', phone: '010-9014-3376', region: '충남 당진', bizNumber: '311-08-66412', status: 'active', appliedAt: '2026-05-08', approvedAt: '2026-05-10', productCount: 3, monthSales: 3_970_000, orderCount: 288, rating: 4.8, responseRate: 91 },
  { id: 's6', name: '부여 토마토하우스', owner: '한지우', phone: '010-6630-2287', region: '충남 부여', bizNumber: '309-77-10458', status: 'suspended', suspendReason: '미발송 주문 반복 (3회)', appliedAt: '2026-05-21', approvedAt: '2026-05-24', productCount: 1, monthSales: 0, orderCount: 37, rating: 3.9, responseRate: 41 },
  { id: 's7', name: '예산 사과마을', owner: '오세진', phone: '010-4417-6609', region: '충남 예산', bizNumber: '314-55-20931', status: 'pending', appliedAt: '2026-10-22', productCount: 0, monthSales: 0, orderCount: 0, rating: null, responseRate: null, note: '사과·사과즙 판매 희망, 통신판매업 신고증 첨부' },
  { id: 's8', name: '청양 고추농원', owner: '윤다은', phone: '010-8892-1043', region: '충남 청양', bizNumber: '316-42-77815', status: 'pending', appliedAt: '2026-10-23', productCount: 0, monthSales: 0, orderCount: 0, rating: null, responseRate: null, note: '건고추·고춧가루 판매 희망' },
  { id: 's9', name: '홍성 한우목장', owner: '서준혁', phone: '010-2205-7741', region: '충남 홍성', bizNumber: '317-19-30562', status: 'rejected', rejectReason: '축산물 판매업 허가증 누락', appliedAt: '2026-10-02', productCount: 0, monthSales: 0, orderCount: 0, rating: null, responseRate: null },
]

export const products = [
  { id: 'potato', name: '감자', sellerId: 's5', category: '채소', price: 12900, unit: '3kg', stock: 84, status: 'selling', sold30d: 96, priceCrawl: { status: 'ok', marketPrice: 13500, checkedAt: '2026-10-24 06:00' } },
  { id: 'sweet-potato', name: '고구마', sellerId: 's5', category: '채소', price: 15900, unit: '3kg', stock: 61, status: 'selling', sold30d: 120, priceCrawl: { status: 'ok', marketPrice: 16800, checkedAt: '2026-10-24 06:00' } },
  { id: 'onion', name: '양파', sellerId: 's5', category: '채소', price: 9900, unit: '3kg', stock: 0, status: 'soldout', sold30d: 72, priceCrawl: { status: 'failed', error: '가락시장 시세 페이지 응답 없음', checkedAt: '2026-10-24 06:00' } },
  { id: 'lettuce', name: '상추', sellerId: 's4', category: '채소', price: 4900, unit: '500g', stock: 40, status: 'selling', sold30d: 54, priceCrawl: { status: 'ok', marketPrice: 5200, checkedAt: '2026-10-24 06:00' } },
  { id: 'strawberry', name: '딸기', sellerId: 's4', category: '과일', price: 18900, unit: '1kg', stock: 25, status: 'selling', sold30d: 87, priceCrawl: { status: 'failed', error: '품목 코드 불일치', checkedAt: '2026-10-24 06:00' } },
  { id: 'perilla', name: '깻잎', sellerId: 's3', category: '채소', price: 5900, unit: '300g', stock: 130, status: 'selling', sold30d: 210, priceCrawl: { status: 'ok', marketPrice: 6100, checkedAt: '2026-10-24 06:00' } },
  { id: 'pear', name: '성환 배', sellerId: 's1', category: '과일', price: 39000, unit: '5kg', stock: 32, status: 'selling', sold30d: 98, priceCrawl: { status: 'ok', marketPrice: 42000, checkedAt: '2026-10-24 06:00' } },
  { id: 'pear-gift', name: '성환 배 선물세트', sellerId: 's1', category: '선물세트', price: 59000, unit: '7.5kg', stock: 18, status: 'selling', sold30d: 34, priceCrawl: { status: 'none' } },
  { id: 'apple', name: '천안 사과', sellerId: 's2', category: '과일', price: 29000, unit: '3kg', stock: 47, status: 'selling', sold30d: 81, priceCrawl: { status: 'ok', marketPrice: 31500, checkedAt: '2026-10-24 06:00' } },
  { id: 'apple-juice', name: '사과즙 30포', sellerId: 's2', category: '가공식품', price: 32000, unit: '30포', stock: 60, status: 'hidden', hiddenReason: '"혈압 개선" 효능 표현 사용 (금지어)', sold30d: 23, priceCrawl: { status: 'none' } },
  { id: 'cherry-tomato', name: '방울토마토', sellerId: 's6', category: '채소', price: 13900, unit: '2kg', stock: 12, status: 'hidden', hiddenReason: '판매자 정지', sold30d: 0, priceCrawl: { status: 'ok', marketPrice: 14200, checkedAt: '2026-10-24 06:00' } },
  { id: 'cucumber', name: '오이', sellerId: 's4', category: '채소', price: 7900, unit: '10개', stock: 70, status: 'selling', sold30d: 45, priceCrawl: { status: 'ok', marketPrice: 8300, checkedAt: '2026-10-24 06:00' } },
]

// 신고된 상품·리뷰
export const reports = [
  { id: 'r1', target: 'product', targetId: 'apple-juice', targetLabel: '사과즙 30포', reason: '과장 광고 (효능 표현)', detail: '상세페이지에 "혈압이 내려간다"는 문구가 있어요.', reporter: '고객 m3', status: 'resolved', resolution: '상품 숨김', createdAt: '2026-10-19' },
  { id: 'r2', target: 'review', targetId: 'rv-311', targetLabel: '딸기 리뷰 · "최악. 다신 안 삼"', reason: '욕설·비방', detail: '리뷰 본문에 욕설이 포함되어 있습니다.', reporter: '판매자 논산 딸기농장', status: 'pending', createdAt: '2026-10-23' },
  { id: 'r3', target: 'product', targetId: 'perilla', targetLabel: '깻잎', reason: '상품 정보와 다름', detail: '300g이라고 했는데 200g 정도밖에 안 와요.', reporter: '고객 m5', status: 'pending', createdAt: '2026-10-24' },
  { id: 'r4', target: 'review', targetId: 'rv-298', targetLabel: '성환 배 리뷰 · 외부 링크 포함', reason: '광고·스팸', detail: '다른 쇼핑몰 링크가 들어간 리뷰입니다.', reporter: '판매자 성환 배 농가', status: 'pending', createdAt: '2026-10-22' },
]

export const members = [
  { id: 'm1', name: '김하늘', email: 'sky.kim@example.com', phone: '010-1111-2034', joinedAt: '2026-04-02', orderCount: 7, totalSpent: 212_400, inquiryCount: 1, lastOrderAt: '2026-10-21', status: 'active' },
  { id: 'm2', name: '이도윤', email: 'doyoon@example.com', phone: '010-2222-3145', joinedAt: '2026-05-14', orderCount: 3, totalSpent: 88_700, inquiryCount: 2, lastOrderAt: '2026-10-20', status: 'active' },
  { id: 'm3', name: '박서연', email: 'seoyeon.p@example.com', phone: '010-3333-4256', joinedAt: '2026-05-30', orderCount: 12, totalSpent: 431_000, inquiryCount: 0, lastOrderAt: '2026-10-23', status: 'active' },
  { id: 'm4', name: '최지호', email: 'jiho.choi@example.com', phone: '010-4444-5367', joinedAt: '2026-06-18', orderCount: 1, totalSpent: 39_000, inquiryCount: 1, lastOrderAt: '2026-10-12', status: 'active' },
  { id: 'm5', name: '정유나', email: 'yuna.j@example.com', phone: '010-5555-6478', joinedAt: '2026-07-07', orderCount: 5, totalSpent: 143_600, inquiryCount: 3, lastOrderAt: '2026-10-22', status: 'active' },
  { id: 'm6', name: '강민준', email: 'minjun.k@example.com', phone: '010-6666-7589', joinedAt: '2026-08-21', orderCount: 2, totalSpent: 47_800, inquiryCount: 0, lastOrderAt: '2026-10-15', status: 'active' },
  { id: 'm7', name: '윤채원', email: 'chaewon.y@example.com', phone: '010-7777-8690', joinedAt: '2026-09-03', orderCount: 4, totalSpent: 101_500, inquiryCount: 1, lastOrderAt: '2026-10-19', status: 'active' },
  { id: 'm8', name: '임서준', email: 'seojun.lim@example.com', phone: '010-8888-9701', joinedAt: '2026-09-28', orderCount: 0, totalSpent: 0, inquiryCount: 0, lastOrderAt: null, status: 'dormant' },
  { id: 'm9', name: '한예린', email: 'yerin.han@example.com', phone: '010-9999-0812', joinedAt: '2026-10-11', orderCount: 1, totalSpent: 18_900, inquiryCount: 1, lastOrderAt: '2026-10-18', status: 'active' },
  { id: 'm10', name: '오지환', email: 'jihwan.oh@example.com', phone: '010-1212-3434', joinedAt: '2026-10-20', orderCount: 1, totalSpent: 29_000, inquiryCount: 0, lastOrderAt: '2026-10-23', status: 'active' },
]

// status: paid(결제완료) · preparing(배송준비) · shipping(배송중) · delivered(배송완료) · confirmed(구매확정)
//         refund_requested(환불요청) · disputed(분쟁) · refunded(환불완료) · cancelled(취소)
export const orders = [
  { id: 'O-20261024-0012', memberId: 'm3', sellerId: 's1', items: [{ productId: 'pear', qty: 1 }], amount: 39000, shippingFee: 0, status: 'paid', orderedAt: '2026-10-24 09:12' },
  { id: 'O-20261023-0098', memberId: 'm10', sellerId: 's2', items: [{ productId: 'apple', qty: 1 }], amount: 29000, shippingFee: 0, status: 'preparing', orderedAt: '2026-10-23 21:40' },
  { id: 'O-20261023-0071', memberId: 'm3', sellerId: 's5', items: [{ productId: 'sweet-potato', qty: 2 }], amount: 31800, shippingFee: 0, status: 'shipping', trackingNo: 'CJ 6820-1193-4471', orderedAt: '2026-10-23 10:05' },
  { id: 'O-20261022-0144', memberId: 'm5', sellerId: 's3', items: [{ productId: 'perilla', qty: 3 }], amount: 17700, shippingFee: 3000, status: 'delivered', orderedAt: '2026-10-22 18:33' },
  { id: 'O-20261021-0033', memberId: 'm1', sellerId: 's4', items: [{ productId: 'strawberry', qty: 2 }], amount: 37800, shippingFee: 0, status: 'disputed', orderedAt: '2026-10-21 08:51', dispute: { reason: '딸기 절반 이상 물러서 도착', buyerClaim: '사진 첨부했고 전액 환불 원해요.', sellerClaim: '택배 지연 때문이라 50%만 환불 가능합니다.', requestedAmount: 37800, openedAt: '2026-10-22' } },
  { id: 'O-20261020-0120', memberId: 'm2', sellerId: 's5', items: [{ productId: 'potato', qty: 1 }, { productId: 'onion', qty: 1 }], amount: 22800, shippingFee: 0, status: 'refund_requested', orderedAt: '2026-10-20 14:20', dispute: { reason: '양파 일부 썩음', buyerClaim: '양파 반 정도가 썩어 있었어요.', sellerClaim: '확인 중', requestedAmount: 9900, openedAt: '2026-10-23' } },
  { id: 'O-20261019-0087', memberId: 'm7', sellerId: 's1', items: [{ productId: 'pear-gift', qty: 1 }], amount: 59000, shippingFee: 0, status: 'confirmed', orderedAt: '2026-10-19 11:02' },
  { id: 'O-20261018-0052', memberId: 'm9', sellerId: 's4', items: [{ productId: 'strawberry', qty: 1 }], amount: 18900, shippingFee: 3000, status: 'preparing', orderedAt: '2026-10-18 16:47', delayDays: 6 },
  { id: 'O-20261017-0019', memberId: 'm5', sellerId: 's3', items: [{ productId: 'perilla', qty: 2 }], amount: 11800, shippingFee: 3000, status: 'paid', orderedAt: '2026-10-17 07:30', delayDays: 7 },
  { id: 'O-20261015-0101', memberId: 'm6', sellerId: 's2', items: [{ productId: 'apple', qty: 1 }], amount: 29000, shippingFee: 0, status: 'confirmed', orderedAt: '2026-10-15 20:15' },
  { id: 'O-20261012-0064', memberId: 'm4', sellerId: 's1', items: [{ productId: 'pear', qty: 1 }], amount: 39000, shippingFee: 0, status: 'refunded', orderedAt: '2026-10-12 13:09' },
  { id: 'O-20261010-0045', memberId: 'm1', sellerId: 's5', items: [{ productId: 'sweet-potato', qty: 1 }], amount: 15900, shippingFee: 0, status: 'confirmed', orderedAt: '2026-10-10 09:58' },
  { id: 'O-20261008-0011', memberId: 'm6', sellerId: 's6', items: [{ productId: 'cherry-tomato', qty: 1 }], amount: 13900, shippingFee: 3000, status: 'cancelled', orderedAt: '2026-10-08 17:22' },
]

// period: 정산 기간 (월 2회 정산 가정), status: scheduled(지급 예정) · paid(지급 완료) · held(보류)
export const settlements = [
  { id: 'st-1', sellerId: 's1', period: '2026-10-01 ~ 10-15', sales: 2_410_000, refunds: 39_000, commissionRate: 10, status: 'scheduled', payoutDate: '2026-10-25', bank: '농협 301-****-4410-11' },
  { id: 'st-2', sellerId: 's2', period: '2026-10-01 ~ 10-15', sales: 1_620_000, refunds: 0, commissionRate: 10, status: 'scheduled', payoutDate: '2026-10-25', bank: '국민 512-****-0937' },
  { id: 'st-3', sellerId: 's3', period: '2026-10-01 ~ 10-15', sales: 640_000, refunds: 0, commissionRate: 10, status: 'scheduled', payoutDate: '2026-10-25', bank: '농협 352-****-1185-02' },
  { id: 'st-4', sellerId: 's4', period: '2026-10-01 ~ 10-15', sales: 1_380_000, refunds: 0, commissionRate: 10, status: 'held', holdReason: '분쟁 중인 주문 1건 (O-20261021-0033)', payoutDate: '2026-10-25', bank: '신한 110-****-9021' },
  { id: 'st-5', sellerId: 's5', period: '2026-10-01 ~ 10-15', sales: 2_050_000, refunds: 0, commissionRate: 10, status: 'scheduled', payoutDate: '2026-10-25', bank: '농협 301-****-3376-41' },
  { id: 'st-6', sellerId: 's1', period: '2026-09-16 ~ 09-30', sales: 2_890_000, refunds: 0, commissionRate: 10, status: 'paid', payoutDate: '2026-10-10', paidAt: '2026-10-10', bank: '농협 301-****-4410-11' },
  { id: 'st-7', sellerId: 's2', period: '2026-09-16 ~ 09-30', sales: 1_870_000, refunds: 29_000, commissionRate: 10, status: 'paid', payoutDate: '2026-10-10', paidAt: '2026-10-10', bank: '국민 512-****-0937' },
  { id: 'st-8', sellerId: 's5', period: '2026-09-16 ~ 09-30', sales: 2_330_000, refunds: 0, commissionRate: 10, status: 'paid', payoutDate: '2026-10-10', paidAt: '2026-10-10', bank: '농협 301-****-3376-41' },
]

// scope: site(사이트 전반, 관리자가 답변) · seller(판매자에게 온 문의, 판매자가 답변)
export const inquiries = [
  { id: 'q1', scope: 'site', memberId: 'm2', category: '회원', title: '비밀번호를 잊어버렸어요', body: '가입한 이메일로 재설정 메일이 안 와요.', status: 'waiting', createdAt: '2026-10-24 08:40' },
  { id: 'q2', scope: 'site', memberId: 'm5', category: '결제', title: '카드 결제가 두 번 됐어요', body: '10/22 깻잎 주문인데 카드 문자가 두 번 왔습니다.', status: 'waiting', createdAt: '2026-10-23 19:02' },
  { id: 'q3', scope: 'site', memberId: 'm9', category: '배송', title: '배송지 변경 가능한가요?', body: '딸기 주문 배송지를 회사로 바꾸고 싶어요.', status: 'answered', answer: '배송 준비 전이라 변경해 드렸습니다. 감사합니다.', answeredAt: '2026-10-19 10:15', createdAt: '2026-10-18 21:30' },
  { id: 'q4', scope: 'seller', sellerId: 's3', memberId: 'm5', category: '배송', title: '깻잎 언제 발송되나요?', body: '17일에 주문했는데 아직 발송 전이에요.', status: 'waiting', createdAt: '2026-10-21 09:14' },
  { id: 'q5', scope: 'seller', sellerId: 's4', memberId: 'm1', category: '상품', title: '딸기 상태가 안 좋아요', body: '절반이 물러서 왔어요. 사진 첨부합니다.', status: 'waiting', createdAt: '2026-10-22 08:10' },
  { id: 'q6', scope: 'seller', sellerId: 's1', memberId: 'm7', category: '상품', title: '선물세트 포장 문의', body: '보자기 포장도 가능한가요?', status: 'answered', answer: '네, 보자기 포장으로 보내드려요.', answeredAt: '2026-10-19 13:40', createdAt: '2026-10-19 11:20' },
  { id: 'q7', scope: 'seller', sellerId: 's5', memberId: 'm2', category: '교환/환불', title: '양파가 썩어 있어요', body: '환불 신청했는데 확인 부탁드려요.', status: 'waiting', createdAt: '2026-10-23 15:55' },
  { id: 'q8', scope: 'site', memberId: 'm4', category: '기타', title: '입점은 어떻게 하나요?', body: '저희 농가도 입점하고 싶어요.', status: 'answered', answer: '판매자 입점 신청 메뉴에서 신청해 주시면 2~3일 내 검토합니다.', answeredAt: '2026-10-13 09:00', createdAt: '2026-10-12 22:41' },
]

// 판매자 미답변 기준: 문의를 받은 뒤 이 시간이 지나도록 답이 없으면 알림
export const SELLER_REPLY_LIMIT_HOURS = 24

// result: ok · failed(답을 못 찾음) · unhelpful(고객이 "도움 안 됨" 선택)
export const chatLogs = [
  { id: 'c1', at: '2026-10-24 09:31', question: '배송비 얼마예요?', answer: '3만 원 이상 구매 시 무료배송이며, 그 미만은 3,000원입니다.', result: 'ok', source: 'cache' },
  { id: 'c2', at: '2026-10-24 09:02', question: '감자 보관 어떻게 해요?', answer: '빛이 들지 않는 서늘한 곳에 보관하세요. 사과와 함께 두면 싹이 덜 납니다.', result: 'ok', source: 'knowledge' },
  { id: 'c3', at: '2026-10-23 22:14', question: '사과즙 먹으면 혈압 내려가요?', answer: '죄송해요, 효능에 대해서는 안내해 드릴 수 없어요.', result: 'unhelpful', source: 'ai' },
  { id: 'c4', at: '2026-10-23 20:47', question: '주문 취소하고 싶어요', answer: '마이페이지 > 주문내역에서 배송 준비 전까지 취소할 수 있어요.', result: 'ok', source: 'cache' },
  { id: 'c5', at: '2026-10-23 18:30', question: '딸기 언제부터 팔아요?', answer: '죄송해요, 해당 질문에 대한 답을 찾지 못했어요.', result: 'failed', source: 'ai' },
  { id: 'c6', at: '2026-10-23 15:12', question: '현금영수증 되나요', answer: '결제 시 현금영수증 신청이 가능합니다.', result: 'ok', source: 'cache' },
  { id: 'c7', at: '2026-10-23 11:05', question: '성환 배 선물 포장 돼요?', answer: '선물세트 상품은 기본 선물 포장으로 발송됩니다.', result: 'unhelpful', source: 'ai' },
  { id: 'c8', at: '2026-10-22 23:48', question: '농장 방문 체험 있어요?', answer: '죄송해요, 해당 질문에 대한 답을 찾지 못했어요.', result: 'failed', source: 'ai' },
  { id: 'c9', at: '2026-10-22 17:20', question: '반품 주소 알려주세요', answer: '반품은 판매자별로 주소가 달라요. 주문내역에서 판매자 문의를 이용해 주세요.', result: 'ok', source: 'knowledge' },
  { id: 'c10', at: '2026-10-22 10:03', question: '깻잎 몇 장 들어있어요?', answer: '300g 기준 약 150~180장입니다.', result: 'ok', source: 'ai' },
]

export const cachedAnswers = [
  { id: 'ca1', question: '배송비 얼마예요?', answer: '3만 원 이상 구매 시 무료배송이며, 그 미만은 3,000원입니다.', hits: 412, updatedAt: '2026-10-01' },
  { id: 'ca2', question: '주문 취소하고 싶어요', answer: '마이페이지 > 주문내역에서 배송 준비 전까지 취소할 수 있어요.', hits: 238, updatedAt: '2026-09-20' },
  { id: 'ca3', question: '현금영수증 되나요', answer: '결제 시 현금영수증 신청이 가능합니다.', hits: 97, updatedAt: '2026-09-11' },
  { id: 'ca4', question: '언제 배송돼요?', answer: '판매자마다 다르며 보통 결제 후 1~3일 안에 발송됩니다.', hits: 351, updatedAt: '2026-10-05' },
  { id: 'ca5', question: '교환 되나요?', answer: '신선식품 특성상 단순 변심 교환은 어렵고, 상품 문제 시 판매자 문의로 접수해 주세요.', hits: 129, updatedAt: '2026-09-28' },
]

export const knowledge = [
  { id: 'k1', title: '배송 정책', body: '3만 원 이상 무료배송, 미만 3,000원. 제주·도서산간 추가 3,000원. 결제 후 1~3일 내 발송.', updatedAt: '2026-10-01' },
  { id: 'k2', title: '환불·교환', body: '신선식품은 단순 변심 반품 불가. 상품 하자 시 수령 후 24시간 이내 사진과 함께 접수.', updatedAt: '2026-09-15' },
  { id: 'k3', title: '보관 방법', body: '각 상품 상세페이지의 보관 방법을 안내. 과일은 냉장, 감자·고구마는 서늘한 곳.', updatedAt: '2026-09-02' },
  { id: 'k4', title: '효능 질문 응대', body: '건강 효능·질병 관련 질문에는 답하지 않고, 상품 정보만 안내한다.', updatedAt: '2026-10-20' },
]

export const quickButtons = [
  { id: 'qb1', label: '배송 조회', message: '내 주문 배송 조회해줘', order: 1, enabled: true },
  { id: 'qb2', label: '배송비 안내', message: '배송비 얼마예요?', order: 2, enabled: true },
  { id: 'qb3', label: '주문 취소', message: '주문 취소하고 싶어요', order: 3, enabled: true },
  { id: 'qb4', label: '제철 농산물', message: '지금 제철인 농산물 추천해줘', order: 4, enabled: true },
  { id: 'qb5', label: '판매자 입점', message: '입점은 어떻게 하나요?', order: 5, enabled: false },
]

export const banners = [
  { id: 'b1', title: '가을 햇사과 첫 수확', subtitle: '천안 사과 농가 직송, 10% 할인', image: '/images/farm-apple.jpg', link: '/products/apple', order: 1, active: true, period: '2026-10-15 ~ 10-31' },
  { id: 'b2', title: '성환 배 선물세트 사전예약', subtitle: '추석 이후에도 계속되는 인기', image: '/images/farm-orchard.jpg', link: '/products/pear', order: 2, active: true, period: '2026-10-01 ~ 11-15' },
  { id: 'b3', title: '여름 토마토 기획전', subtitle: '부여 토마토하우스', image: '/images/farm-tomato.jpg', link: '/products/cherry-tomato', order: 3, active: false, period: '2026-07-01 ~ 08-31' },
]

export const homeSections = [
  { id: 'hs1', title: '이번 주 제철 농산물', type: '상품 목록', order: 1, visible: true },
  { id: 'hs2', title: '함께하는 농가', type: '농가 소개', order: 2, visible: true },
  { id: 'hs3', title: '고객 후기', type: '리뷰', order: 3, visible: false },
]

export const notices = [
  { id: 'n1', title: '추석 연휴 배송 안내', pinned: true, views: 1204, createdAt: '2026-09-20', visible: true },
  { id: 'n2', title: '판매자 입점 신청 오픈', pinned: false, views: 532, createdAt: '2026-10-01', visible: true },
  { id: 'n3', title: '개인정보처리방침 개정 안내', pinned: false, views: 210, createdAt: '2026-10-10', visible: true },
  { id: 'n4', title: '[임시] 서버 점검 안내', pinned: false, views: 0, createdAt: '2026-10-24', visible: false },
]

export const faqs = [
  { id: 'f1', category: '배송', question: '배송비는 얼마인가요?', answer: '3만 원 이상 무료, 미만 3,000원입니다.', order: 1 },
  { id: 'f2', category: '배송', question: '언제 받을 수 있나요?', answer: '결제 후 1~3일 내 발송, 발송 후 1~2일 내 도착합니다.', order: 2 },
  { id: 'f3', category: '주문', question: '주문 취소는 어떻게 하나요?', answer: '배송 준비 전까지 마이페이지에서 취소할 수 있습니다.', order: 3 },
  { id: 'f4', category: '환불', question: '상품이 상해서 왔어요.', answer: '수령 후 24시간 이내 사진과 함께 판매자 문의로 접수해 주세요.', order: 4 },
  { id: 'f5', category: '회원', question: '비밀번호를 잊어버렸어요.', answer: '로그인 화면의 "비밀번호 찾기"를 이용해 주세요.', order: 5 },
]

export const policies = [
  { id: 'p1', title: '이용약관', slug: 'terms', updatedAt: '2026-09-01', version: 'v1.2' },
  { id: 'p2', title: '개인정보처리방침', slug: 'privacy', updatedAt: '2026-10-10', version: 'v1.3' },
  { id: 'p3', title: '판매자 이용약관', slug: 'seller-terms', updatedAt: '2026-10-01', version: 'v1.0' },
  { id: 'p4', title: '환불 정책', slug: 'refund', updatedAt: '2026-09-15', version: 'v1.1' },
]

export const surveys = [
  { id: 'sv1', question: '어떤 농산물을 가장 자주 사시나요?', type: 'single', options: ['과일', '채소', '선물세트', '가공식품'], responses: [412, 356, 98, 61], active: true },
  { id: 'sv2', question: '구매할 때 가장 중요하게 보는 것은?', type: 'multiple', options: ['신선도', '가격', '산지', '농가 이야기', '배송 속도'], responses: [520, 388, 241, 117, 302], active: true },
  { id: 'sv3', question: '받아보고 싶은 정보는?', type: 'single', options: ['제철 알림', '할인 소식', '레시피'], responses: [143, 201, 88], active: false },
]

export const bannedWords = [
  { id: 'w1', word: '혈압', category: '효능 표현', reason: '질병 예방·치료 효능 오인', addedAt: '2026-09-01', hits: 3 },
  { id: 'w2', word: '당뇨', category: '효능 표현', reason: '질병 예방·치료 효능 오인', addedAt: '2026-09-01', hits: 1 },
  { id: 'w3', word: '항암', category: '효능 표현', reason: '질병 예방·치료 효능 오인', addedAt: '2026-09-01', hits: 0 },
  { id: 'w4', word: '면역력 강화', category: '효능 표현', reason: '건강기능식품 오인', addedAt: '2026-09-01', hits: 5 },
  { id: 'w5', word: '다이어트', category: '효능 표현', reason: '체중 감량 효능 오인', addedAt: '2026-09-03', hits: 2 },
  { id: 'w6', word: '피로회복', category: '효능 표현', reason: '건강기능식품 오인', addedAt: '2026-09-03', hits: 4 },
  { id: 'w7', word: '해독', category: '효능 표현', reason: '의학적 효능 오인', addedAt: '2026-09-10', hits: 0 },
  { id: 'w8', word: '100% 유기농', category: '과장 광고', reason: '인증 없이 사용 불가', addedAt: '2026-09-10', hits: 1 },
  { id: 'w9', word: '최저가 보장', category: '과장 광고', reason: '근거 없는 최상급 표현', addedAt: '2026-09-12', hits: 2 },
  { id: 'w10', word: '무농약', category: '인증 표현', reason: '인증서 확인된 판매자만 사용 가능', addedAt: '2026-09-20', hits: 6 },
]

export const settings = {
  shipping: { baseFee: 3000, freeOver: 30000, remoteExtra: 3000 },
  schedule: { autoConfirmDays: 7, sellerReplyAlertHours: 24, unshippedAlertDays: 3 },
  commissionRate: 10,
  business: {
    name: '윤주(주)농업회사법인',
    ceo: '배윤주',
    address: '충남 천안시 서북구 동서대로 163, 충남타워 1002호',
    phone: '041-544-2566',
    email: 'olive7083@naver.com',
    bizNumber: '235-87-03341',
    mailOrderNumber: '2025-충남천안-2000',
  },
  recipients: [
    { id: 'rc1', name: '배윤주', email: 'olive7083@naver.com', phone: '010-0000-2566', channels: ['email', 'alimtalk'], topics: ['all'] },
    { id: 'rc2', name: '운영 담당', email: 'ops@yunjufarm.co.kr', phone: '010-0000-1234', channels: ['alimtalk'], topics: ['refund-disputes', 'seller-delays'] },
  ],
}

// AI 사용량 (챗봇). 월 예산을 넘기기 전에 경고합니다.
export const aiUsage = {
  monthlyBudget: 150_000, // 원
  costPerCall: 6.2, // 원 (평균)
  warnAt: 0.8, // 예산의 80% 이상이면 경고
  daily: [
    ['10-11', 512], ['10-12', 604], ['10-13', 731], ['10-14', 688], ['10-15', 702], ['10-16', 819], ['10-17', 944],
    ['10-18', 1020], ['10-19', 986], ['10-20', 871], ['10-21', 905], ['10-22', 1133], ['10-23', 1210], ['10-24', 618],
  ].map(([date, calls]) => ({ date, calls })),
  monthToDate: 19_840,
  lastMonth: 17_320,
}

// 매출 통계 (2차 대시보드)
export const salesStats = {
  weekly: [
    { label: '9/28 주', amount: 3_420_000 },
    { label: '10/5 주', amount: 4_110_000 },
    { label: '10/12 주', amount: 4_680_000 },
    { label: '10/19 주', amount: 5_260_000 },
  ],
}
