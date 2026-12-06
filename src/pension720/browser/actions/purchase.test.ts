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

import { purchasePension } from './purchase.js';

function createUnavailableGroupPageMock(
  options: { dialogMessage?: string; selectButtonHidden?: boolean } = {}
) {
  const listeners = new Map<string, Array<(arg: unknown) => Promise<void> | void>>();

  const page = {
    goto: vi.fn(async () => {}),
    waitForLoadState: vi.fn(async () => {}),
    waitForTimeout: vi.fn(async () => {}),
    url: () => purchaseSelectors.purchaseUrl,
    on: vi.fn((event: string, fn: (arg: unknown) => Promise<void> | void) => {
      const list = listeners.get(event) ?? [];
      list.push(fn);
      listeners.set(event, list);
    }),
    off: vi.fn((event: string, fn: (arg: unknown) => Promise<void> | void) => {
      const list = listeners.get(event) ?? [];
      listeners.set(
        event,
        list.filter((item) => item !== fn)
      );
    }),
    once: vi.fn(),
    getByRole: vi.fn((_role: string, opts: { name: string }) => ({
      waitFor: vi.fn(async () => {
        if (options.selectButtonHidden) {
          throw new Error('Timeout: select button not visible');
        }
      }),
      click: vi.fn(async () => {
        if (opts.name === '+ 번호 선택하기' && options.dialogMessage) {
          const dialogHandlers = listeners.get('dialog') ?? [];
          for (const handler of dialogHandlers) {
            await handler({
              message: () => options.dialogMessage,
              accept: vi.fn(async () => {}),
            });
          }
        }
      }),
    })),
    getByText: vi.fn(() => ({
      waitFor: vi.fn(async () => {
        throw new Error('Timeout: group option not visible');
      }),
      click: vi.fn(async () => {}),
    })),
  } as unknown as Page;

  return page;
}

describe('pension720/browser/actions/purchase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkRecentPurchaseMock.mockResolvedValue(null);
    saveErrorScreenshotMock.mockResolvedValue(null);
  });

  it('fails immediately without retrying when a blocking dialog appears on selection', async () => {
    const page = createUnavailableGroupPageMock({
      dialogMessage: '판매시간이 아닙니다.',
    });

    await expect(purchasePension(page, false, 4)).rejects.toMatchObject({
      code: 'DOM_SELECTOR_NOT_VISIBLE',
      category: 'BUSINESS',
      retryable: false,
      message: expect.stringContaining('판매시간이 아닙니다.'),
    });

    expect((page.goto as ReturnType<typeof vi.fn>)).toHaveBeenCalledTimes(1);
  });

  it('fails immediately without retrying when the group option is not visible', async () => {
    const page = createUnavailableGroupPageMock();

    await expect(purchasePension(page, false, 4)).rejects.toMatchObject({
      code: 'DOM_SELECTOR_NOT_VISIBLE',
      category: 'BUSINESS',
      retryable: false,
      message: expect.stringContaining('4조 선택 UI가 표시되지 않았습니다'),
    });

    expect((page.goto as ReturnType<typeof vi.fn>)).toHaveBeenCalledTimes(1);
  });

  it('fails immediately without retrying when the number selection button is not visible', async () => {
    const page = createUnavailableGroupPageMock({ selectButtonHidden: true });

    await expect(purchasePension(page, false, 4)).rejects.toMatchObject({
      code: 'DOM_SELECTOR_NOT_VISIBLE',
      category: 'BUSINESS',
      retryable: false,
      message: expect.stringContaining('번호 선택 버튼이 표시되지 않았습니다'),
    });

    expect((page.goto as ReturnType<typeof vi.fn>)).toHaveBeenCalledTimes(1);
  });
});
