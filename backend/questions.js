// 12문항 + 점수표 (총 100점)
// 자격 미달(disqualify) 조건이 걸린 보기는 결과등급을 'F'(부적격)로 강제합니다.

const QUESTIONS = [
  {
    id: 'q1_unsecured_debt',
    label: '현재 총 무담보 채무 금액은?',
    help: '신용대출, 카드대금, 사채 등 담보 없는 채무 총합',
    column: '채무구간',
    options: [
      { value: 'u1', text: '3천만원 미만', score: 15 },
      { value: 'u2', text: '3천만원 ~ 7천만원', score: 13 },
      { value: 'u3', text: '7천만원 ~ 1억 5천만원', score: 12 },
      { value: 'u4', text: '1억 5천만원 ~ 3억원', score: 10 },
      { value: 'u5', text: '3억원 ~ 5억원', score: 7 },
      { value: 'u6', text: '5억원 ~ 10억원', score: 4 },
      { value: 'u7', text: '10억원 초과', score: 0, disqualify: '무담보채무 10억원 초과 (개인회생 한도 초과)' },
    ],
  },
  {
    id: 'q2_secured_debt',
    label: '담보 채무(주택담보·자동차담보 등)가 있나요?',
    help: '부동산·자동차 등에 담보로 걸린 대출',
    column: '담보채무',
    options: [
      { value: 's0', text: '없음', score: 10 },
      { value: 's1', text: '5천만원 이하', score: 8 },
      { value: 's2', text: '5천만원 ~ 1억원', score: 6 },
      { value: 's3', text: '1억원 ~ 5억원', score: 4 },
      { value: 's4', text: '5억원 ~ 15억원', score: 2 },
      { value: 's5', text: '15억원 초과', score: 0, disqualify: '담보채무 15억원 초과 (개인회생 한도 초과)' },
    ],
  },
  {
    id: 'q3_creditor_count',
    label: '채권자(돈 빌린 곳) 수는?',
    help: '은행·카드사·대부업체·개인 등 모두 포함',
    column: '채권자수',
    options: [
      { value: 'c1', text: '1 ~ 3곳', score: 3 },
      { value: 'c2', text: '4 ~ 7곳', score: 5 },
      { value: 'c3', text: '8 ~ 15곳', score: 5 },
      { value: 'c4', text: '15곳 초과', score: 4 },
    ],
  },
  {
    id: 'q4_monthly_income',
    label: '본인 월 평균 소득은?',
    help: '세후 실수령액 기준',
    column: '소득구간',
    options: [
      { value: 'i0', text: '소득 없음', score: 0, disqualify: '무소득 (개인회생은 정기소득이 필요 — 개인파산 검토)' },
      { value: 'i1', text: '150만원 미만', score: 6 },
      { value: 'i2', text: '150만원 ~ 250만원', score: 12 },
      { value: 'i3', text: '250만원 ~ 350만원', score: 15 },
      { value: 'i4', text: '350만원 ~ 500만원', score: 13 },
      { value: 'i5', text: '500만원 이상', score: 10 },
    ],
  },
  {
    id: 'q5_income_type',
    label: '소득 형태는?',
    help: '주된 소득의 발생 형태',
    column: '소득형태',
    options: [
      { value: 't1', text: '정규직 급여소득자', score: 10 },
      { value: 't2', text: '비정규직/계약직', score: 8 },
      { value: 't3', text: '자영업 (정기 매출)', score: 7 },
      { value: 't4', text: '프리랜서/일용직', score: 5 },
      { value: 't5', text: '알바/부정기 수입', score: 3 },
    ],
  },
  {
    id: 'q6_dependents',
    label: '부양가족 수는? (본인 포함)',
    help: '주민등록상 생계를 함께하는 가족',
    column: '부양가족',
    options: [
      { value: 'd1', text: '1인 (본인만)', score: 2 },
      { value: 'd2', text: '2인', score: 3 },
      { value: 'd3', text: '3인', score: 4 },
      { value: 'd4', text: '4인 이상', score: 5 },
    ],
  },
  {
    id: 'q7_assets',
    label: '재산 보유 현황은?',
    help: '부동산·예금·차량·보증금 등 순자산 기준',
    column: '재산유무',
    options: [
      { value: 'a0', text: '재산 없음', score: 10 },
      { value: 'a1', text: '2천만원 이하', score: 8 },
      { value: 'a2', text: '2천만원 ~ 5천만원', score: 6 },
      { value: 'a3', text: '5천만원 ~ 1억원', score: 4 },
      { value: 'a4', text: '1억원 ~ 2억원', score: 2 },
      { value: 'a5', text: '2억원 초과', score: 0 },
    ],
  },
  {
    id: 'q8_delinquency',
    label: '채무 연체 기간은?',
    help: '가장 오래된 연체 기준',
    column: '연체여부',
    options: [
      { value: 'n0', text: '연체 없음', score: 3 },
      { value: 'n1', text: '3개월 미만', score: 4 },
      { value: 'n2', text: '3개월 ~ 6개월', score: 5 },
      { value: 'n3', text: '6개월 ~ 1년', score: 5 },
      { value: 'n4', text: '1년 이상', score: 4 },
    ],
  },
  {
    id: 'q9_legal_action',
    label: '법적 절차가 진행 중인가요?',
    help: '채권자 측에서 진행한 법적 조치',
    column: '법적절차여부',
    options: [
      { value: 'l0', text: '없음', score: 5 },
      { value: 'l1', text: '독촉장/내용증명 수령', score: 7 },
      { value: 'l2', text: '지급명령/소송 진행 중', score: 9 },
      { value: 'l3', text: '압류/가압류 집행됨', score: 10 },
      { value: 'l4', text: '강제경매 진행 중', score: 8 },
    ],
  },
  {
    id: 'q10_past_filing',
    label: '과거 개인회생/파산 이력이 있나요?',
    help: '법원 절차 신청 이력',
    column: '과거회생이력',
    options: [
      { value: 'p0', text: '없음', score: 10 },
      { value: 'p1', text: '5년 이상 전 면책 받음', score: 6 },
      { value: 'p2', text: '5년 이내 면책 받음', score: 0, disqualify: '5년 이내 면책 이력 (회생/파산 재신청 제한)' },
      { value: 'p3', text: '신청 후 기각/취하', score: 4 },
      { value: 'p4', text: '현재 진행 중', score: 0, disqualify: '현재 회생/파산 진행 중 (중복 신청 불가)' },
    ],
  },
  {
    id: 'q11_credit_status',
    label: '현재 신용 상태는?',
    help: '개인 신용 관리 상태',
    column: '신용상태',
    options: [
      { value: 'r1', text: '정상', score: 2 },
      { value: 'r2', text: '연체 중 (신용정보사 등록)', score: 5 },
      { value: 'r3', text: '신용회복위원회 진행 중', score: 3 },
      { value: 'r4', text: '개인워크아웃 진행 중', score: 3 },
    ],
  },
  {
    id: 'q12_channel',
    label: '가장 먼저 어떤 절차를 알아보고 계신가요?',
    help: '참고용 — 점수에 영향 없음',
    column: '희망절차',
    scoring: false,
    options: [
      { value: 'w1', text: '개인회생 (일부 변제 후 탕감)' },
      { value: 'w2', text: '개인파산 (상환 불가, 면책)' },
      { value: 'w3', text: '신용회복위원회 (워크아웃)' },
      { value: 'w4', text: '잘 모르겠음 / 전문가 상담 원함' },
    ],
  },
];

// 등급 기준 (100점 만점)
const GRADES = [
  { grade: 'A', min: 85, label: '매우 유리', message: '개인회생 인가 가능성이 매우 높습니다. 지금 바로 상담을 진행하시는 것을 권장합니다.' },
  { grade: 'B', min: 70, label: '유리', message: '개인회생 인가 가능성이 높은 편입니다. 서류 준비 후 빠른 상담을 권장합니다.' },
  { grade: 'C', min: 55, label: '보통', message: '인가 가능성이 있으나 일부 조건의 상세 검토가 필요합니다. 전문가 상담으로 최적 절차를 확인하세요.' },
  { grade: 'D', min: 35, label: '어려움', message: '현재 조건으로는 인가가 어려울 수 있습니다. 개인파산 또는 신용회복위원회 등 다른 절차를 함께 검토해야 합니다.' },
  { grade: 'E', min: 0,  label: '매우 어려움', message: '개인회생보다는 다른 채무조정 절차가 더 적합할 수 있습니다. 반드시 전문가 상담을 받으세요.' },
];

module.exports = { QUESTIONS, GRADES };
