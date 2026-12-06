import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Page } from 'playwright';
import { purchaseSelectors } from '../selectors.js';

const { checkRecentPurchaseMock, verifyRecentPurchaseMock, saveErrorScreenshotMock } = vi.hoisted(() => ({
  checkRecentPurchaseMock: vi.fn(),
  verifyRecentPurchaseMock: vi.fn(),
  saveErrorScreenshotMock: vi.fn(),
}));

vi.mock('./check-purchase.js', () => ({
  checkRecentPurchase: checkRecentPurchaseMock,
  verifyRecentPurchase: verifyRecentPurchaseMock,
}));

vi.mock('../../../shared/browser/context.js', () => ({
  saveErrorScreenshot: saveErrorScreenshotMock,
}));

import { purchaseLotto } from './purchase.js';

function createClosedSalesPageMock() {
  const autoButtonWaitFor = vi.fn(
    () => new Promise<void>(() => {
      // 비판매 시간대에는 자동 추가 버튼이 끝내 표시되지 않는다
    })
  );
  const closedNoticeWaitFor = vi.fn(async () => {});

  const locator = vi.fn((selector: string) => ({
    first() {
      return this;
    },
    waitFor:
      selector === purchaseSelectors.salesClosedNotice
        ? closedNoticeWaitFor
        : autoButtonWaitFor,
    click: vi.fn(async () => {}),
  }));

  return {
    goto: vi.fn(async () => {}),
    waitForLoadState: vi.fn(async () => {}),
    waitForTimeout: vi.fn(async () => {}),
    url: () => purchaseSelectors.purchaseUrl,
    locator,
  } as unknown as Page;
}

describe('lotto645/browser/actions/purchase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkRecentPurchaseMock.mockResolvedValue(null);
    saveErrorScreenshotMock.mockResolvedValue(null);
  });

  it('fails immediately without retrying when sales-closed notice is visible', async () => {
    const page = createClosedSalesPageMock();

    await expect(purchaseLotto(page, false)).rejects.toMatchObject({
      code: 'DOM_SELECTOR_NOT_VISIBLE',
      category: 'BUSINESS',
      retryable: false,
    });

    // 재시도 없이 단 1회만 페이지 이동해야 한다
    expect((page.goto as ReturnType<typeof vi.fn>)).toHaveBeenCalledTimes(1);
  });
});
