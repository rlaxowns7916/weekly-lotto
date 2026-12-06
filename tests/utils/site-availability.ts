import { errors } from '@playwright/test';
import type { Page, TestInfo } from '@playwright/test';

const maintenanceIndicators = [
  '시스템 점검중 입니다.',
  '시스템 점검 중입니다',
  '시스템 정기 점검',
  '서비스 점검중입니다',
  '간소화 페이지',
  '모바일 구매가 제한',
  '판매시간이 아닙니다',
];

const blockedPageSelectors = ['#isRejectPage', '#isNotUse'];

export async function skipIfSiteMaintenance(
  page: Page,
  testInfo: TestInfo,
  context: string
): Promise<void> {
  if (page.url().includes('/smarPage')) {
    testInfo.skip(true, `동행복권 간소화 페이지(/smarPage) 운영 중으로 인해 ${context} 테스트를 건너뜁니다.`);
  }

  for (const selector of blockedPageSelectors) {
    const isVisible = await page.locator(selector).first().isVisible().catch(() => false);
    if (isVisible) {
      testInfo.skip(true, `동행복권 접속 차단(${selector})으로 인해 ${context} 테스트를 건너뜁니다.`);
    }
  }

  for (const text of maintenanceIndicators) {
    const locator = page.locator(`text=${text}`);
    const isVisible = await locator.first().isVisible().catch(() => false);
    if (isVisible) {
      testInfo.skip(true, `동행복권 사이트 점검/간소화 안내로 인해 ${context} 테스트를 건너뜁니다.`);
    }
  }
}

/**
 * E2E 테스트용 공통 모바일 로그인 수행
 *
 * 홈페이지 선접속 -> /login 이동 순서를 유지하고, 간소화 페이지·점검·접속 제한 시 skip한다.
 */
export async function performTestLogin(page: Page, testInfo: TestInfo): Promise<boolean> {
  const username = process.env.LOTTO_USERNAME || '';
  const password = process.env.LOTTO_PASSWORD || '';
  if (!username || !password) {
    return false;
  }

  await page.goto('https://www.dhlottery.co.kr/', { timeout: 60000 });
  await page.waitForLoadState('domcontentloaded');
  await page.goto('https://www.dhlottery.co.kr/login', { timeout: 60000 });
  await page.waitForLoadState('domcontentloaded');
  await skipIfSiteMaintenance(page, testInfo, '로그인 페이지');

  if (!page.url().includes('login') && !page.url().includes('Login')) {
    return true;
  }

  const usernameInput = page.getByRole('textbox', { name: '아이디' });
  const formReady = await usernameInput
    .waitFor({ state: 'visible', timeout: 30000 })
    .then(() => true)
    .catch(() => false);

  if (!formReady) {
    await skipIfSiteMaintenance(page, testInfo, '로그인 폼');
    return false;
  }

  await usernameInput.click();
  await usernameInput.fill(username);

  const passwordInput = page.getByRole('textbox', { name: '비밀번호' });
  await passwordInput.fill(password);
  await passwordInput.press('Enter');

  const outcome = await Promise.race([
    page
      .locator('#logoutBtn')
      .waitFor({ state: 'visible', timeout: 45000 })
      .then(() => 'success' as const),
    page
      .waitForURL((url) => url.href.includes('ExpryPswdNoti'), { timeout: 45000 })
      .then(() => 'password_expiry' as const),
    page
      .waitForURL((url) => !url.href.includes('login'), { timeout: 45000 })
      .then(() => 'redirected' as const),
  ]).catch(() => 'timeout' as const);

  if (outcome === 'password_expiry') {
    const deferBtn = page.locator('#btnCancel');
    if (await deferBtn.isVisible().catch(() => false)) {
      await deferBtn.click();
      await page
        .locator('#logoutBtn')
        .waitFor({ state: 'visible', timeout: 30000 })
        .catch(() => undefined);
      return true;
    }
  }

  if (outcome === 'success' || outcome === 'redirected') {
    await skipIfSiteMaintenance(page, testInfo, '로그인 후 페이지');
    return true;
  }

  await skipIfSiteMaintenance(page, testInfo, '로그인 응답 대기');
  testInfo.skip(true, '동행복권 로그인 응답 지연으로 테스트를 건너뜁니다.');
  return false;
}

type NetworkGuardOptions = {
  maxRetries?: number;
  retryDelayMs?: number;
};

const networkGuardSymbol = Symbol('networkGuardInstalled');
const networkErrorIndicators = [
  'net::ERR_CONNECTION_TIMED_OUT',
  'net::ERR_CONNECTION_RESET',
  'net::ERR_NAME_NOT_RESOLVED',
  'net::ERR_NETWORK_CHANGED',
  'Navigation timeout of',
  'The request timed out',
];

function getNetworkErrorMessage(error: unknown): string | null {
  if (error instanceof errors.TimeoutError) {
    return error.message;
  }

  if (error && typeof error === 'object') {
    const message = (error as Error).message ?? '';
    if (networkErrorIndicators.some((indicator) => message.includes(indicator))) {
      return message;
    }
  }

  return null;
}

export function attachNetworkGuard(
  page: Page,
  testInfo: TestInfo,
  options: NetworkGuardOptions = {}
): void {
  const state = page as Page & { [networkGuardSymbol]?: boolean };
  if (state[networkGuardSymbol]) {
    return;
  }

  state[networkGuardSymbol] = true;
  const maxRetries = options.maxRetries ?? 2;
  const retryDelayMs = options.retryDelayMs ?? 2000;
  const originalGoto = page.goto.bind(page);

  page.goto = (async (url, gotoOptions) => {
    for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
      try {
        return await originalGoto(url, gotoOptions);
      } catch (error) {
        const message = getNetworkErrorMessage(error);
        if (!message) {
          throw error;
        }

        if (attempt === maxRetries) {
          const target = typeof url === 'string'
            ? url
            : url && typeof (url as { toString?: () => string }).toString === 'function'
              ? (url as { toString: () => string }).toString()
              : 'unknown-url';
          testInfo.skip(
            true,
            `동행복권 사이트 접속 실패 (${target}). 네트워크 오류: ${message}`
          );
          return null;
        }

        await page.waitForTimeout(retryDelayMs);
      }
    }

    return null;
  }) as Page['goto'];
}
