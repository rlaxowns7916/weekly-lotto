/**
 * 예치금 잔액 조회 액션
 *
 * 충전 전/후 잔액을 비교해 충전 발생 여부를 판정하기 위한 읽기 전용 액션이다.
 *
 * 이 모듈의 함수는 어떤 경우에도 예외를 던지지 않는다. 비밀번호 제출 이후
 * 호출되는데, 여기서 raw 타임아웃이 새어 나가면 상위 `withRetry`가 이를
 * 재시도 가능한 오류로 보고 충전 전체를 다시 실행해 중복 충전이 발생한다.
 */

import type { Page } from 'playwright';
import { depositSelectors } from '../selectors.js';
import { extractMndpTotalAmount, parseAmountText, parseBalanceText } from '../../domain/balance.js';

const ELEMENT_TIMEOUT_MS = 3000;
const BODY_TIMEOUT_MS = 5000;
const SITE_API_TIMEOUT_MS = 5000;

interface SiteBalanceProbeResult {
  available: boolean;
  data: unknown;
}

/**
 * 동행복권 페이지의 `cmmUtil.getUserMndp`를 통해 서버의 실제 예치금 잔액을 조회한다.
 *
 * mndpChrg의 `#tooltipTotalAmt` / `#navTotalAmt`는 초기 DOM이 항상 `0`이고
 * 툴팁/햄버거 메뉴 클릭 시에만 채워지므로, DOM 대신 사이트 자체 API 헬퍼를 직접 호출한다.
 * 키패드 모달이 열린 상태에서도 UI 조작 없이 안전하게 동작한다.
 */
async function probeBalanceViaSiteApi(page: Page): Promise<SiteBalanceProbeResult> {
  if (typeof page.evaluate !== 'function') {
    return { available: false, data: null };
  }

  try {
    return await page.evaluate((timeoutMs: number) => {
      const win = window as unknown as {
        cmmUtil?: { getUserMndp?: (cb: (data: unknown) => void) => void };
      };
      const getUserMndp = win.cmmUtil?.getUserMndp;
      if (typeof getUserMndp !== 'function') {
        return { available: false, data: null };
      }

      return new Promise<SiteBalanceProbeResult>((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve({ available: true, data: null });
          }
        }, timeoutMs);

        try {
          getUserMndp((data: unknown) => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve({ available: true, data });
            }
          });
        } catch {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve({ available: true, data: null });
          }
        }
      });
    }, SITE_API_TIMEOUT_MS);
  } catch {
    // 실제 브라우저에서 page.evaluate 자체가 실패(예: 내비게이션 중 컨텍스트 소멸)한 경우
    // DOM placeholder('0') 폴백으로 오독하지 않도록 API 경로 실패로 취급한다.
    return { available: true, data: null };
  }
}

/**
 * 현재 페이지에서 예치금 잔액을 읽는다.
 *
 * 1순위: 사이트의 `cmmUtil.getUserMndp` API를 직접 호출해 실제 잔액을 읽는다.
 *        API가 존재하는데 실패/타임아웃된 경우에는 초기 DOM placeholder(`0`) 오독을 막기 위해
 *        DOM 폴백 없이 `null`을 반환한다.
 * 2순위: `cmmUtil`이 없는 환경(테스트 목업 등)에서는 후보 셀렉터와 본문 텍스트를 스캔한다.
 *
 * @returns 잔액(원). 어떤 경로로도 읽지 못하면 null
 */
export async function readDepositBalance(page: Page): Promise<number | null> {
  const apiResult = await probeBalanceViaSiteApi(page);
  if (apiResult.available) {
    return extractMndpTotalAmount(apiResult.data);
  }

  for (const selector of depositSelectors.balanceCandidates) {
    const text = await page
      .locator(selector)
      .first()
      .textContent({ timeout: ELEMENT_TIMEOUT_MS })
      .catch(() => null);

    if (!text) {
      continue;
    }

    // 라벨이 함께 담긴 엘리먼트와 금액만 담긴 엘리먼트를 모두 지원한다
    const amount = parseBalanceText(text) ?? parseAmountText(text);
    if (amount !== null) {
      return amount;
    }
  }

  const bodyText = await page
    .locator('body')
    .innerText({ timeout: BODY_TIMEOUT_MS })
    .catch(() => null);

  return bodyText ? parseBalanceText(bodyText) : null;
}
