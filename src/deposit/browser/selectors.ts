export const depositSelectors = {
  // 충전하기 페이지 (실측 확인됨)
  chargePageUrl: 'https://www.dhlottery.co.kr/mypage/mndpChrg',

  // 금액 드롭다운 (<select> 요소, 실측 확인됨)
  // 허용 값: 5000, 10000, 20000, 30000, 50000, 100000, 150000
  amountSelect: '#EcAmt',

  // 충전하기 버튼 (간편충전 탭 내 — onclick 속성으로 특정)
  chargeButton: 'button[onclick*="fn_openEcRegistAccountCheck"]',

  // 키패드 (DOM에서 확인됨)
  keypadContainer: '#nppfs-keypad-ecpassword',
  keypadImage: '.kpd-image-button',
  keypadDataButtons: '.kpd-data[data-action^="data:"]',
  keypadClearButton: '.kpd-data[data-action="action:clear"]',
  keypadDeleteButton: '.kpd-data[data-action="action:delete"]',
  keypadRefreshButton: '.kpd-data[data-action="action:refresh"]',

  // 충전 완료 다이얼로그 (스크린샷에서 확인됨)
  chargeCompleteDialog: 'text=예치금 충전이 완료되었습니다.',
  chargeCompleteConfirmButton: 'button:has-text("확인")',

  // 점검/충전불가 알림 팝업 (실측 확인됨: 매일 23:55~00:10 은행 정기점검 등)
  blockingAlertBody: '.popup-wrap.on.msgPop .pop-body',

  // 충전 내역 조회 (스크린샷에서 확인됨)
  chargeHistoryTab: 'text=충전 내역 조회',
  chargeHistoryEntry: 'text=간편충전',

  // 예치금 잔액 (mndpChrg 실측 확인)
  // 주의: #tooltipTotalAmt / #navTotalAmt는 초기 DOM에 `0` placeholder가 들어 있고
  // 사용자가 툴팁(.mypage-tooltip)이나 전체메뉴(.ham)를 클릭할 때만 cmmUtil.getUserMndp로 채워진다.
  // 따라서 1순위는 브라우저 컨텍스트에서 cmmUtil.getUserMndp를 직접 호출해 읽고,
  // 아래 셀렉터들은 DOM 폴백 경로로만 사용한다.
  balanceCandidates: [
    '#tooltipTotalAmt',
    '#navTotalAmt',
    '.list-charge-wrap .txt-amount',
    '.txt-amount',
  ],
} as const;
