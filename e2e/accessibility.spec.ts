import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import {
  fillFlightForm,
  isoDateFromToday,
  reviewAndSubmit,
  signIn,
  uniqueFlightNumber,
} from './support/helpers';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoViolations(page: Page) {
  // Measure the settled page: entrance animations briefly fade content in from opacity 0.
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState !== 'running'),
  );
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = results.violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact,
    targets: violation.nodes.map((node) => node.target.join(' ')),
  }));
  expect(summary).toEqual([]);
}

test.describe('automated WCAG 2.2 AA checks (axe-core)', () => {
  test('login page', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoViolations(page);
  });

  test('login page with validation errors', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.locator('#email-error')).toBeVisible();
    await expectNoViolations(page);
  });

  test('flight form, its validation state and the review dialog', async ({ page }) => {
    await signIn(page);
    await expectNoViolations(page);

    await page.getByRole('button', { name: /Review details/ }).click();
    await expect(page.getByTestId('validation-summary')).toBeVisible();
    await expectNoViolations(page);

    await fillFlightForm(page, {
      airlineSearch: 'delta',
      flightNumber: uniqueFlightNumber('DL'),
      arrivalDate: isoDateFromToday(30),
      arrivalTime: '10:30',
      guests: '2',
    });
    await page.getByRole('combobox', { name: 'Airline' }).fill('del');
    await expect(page.getByRole('listbox', { name: 'Airlines' })).toBeVisible();
    await expectNoViolations(page);
    await page.getByRole('combobox', { name: 'Airline' }).press('Escape');

    await page.getByRole('button', { name: /Review details/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectNoViolations(page);
  });

  test('confirmation and 404 pages', async ({ page }) => {
    await signIn(page);
    await fillFlightForm(page, {
      airlineSearch: 'united',
      flightNumber: uniqueFlightNumber('UA'),
      arrivalDate: isoDateFromToday(30),
      arrivalTime: '10:30',
      guests: '2',
      comments: 'Accessibility check',
    });
    await reviewAndSubmit(page);
    // This may be the first submission while the Functions emulator starts its worker.
    await expect(page).toHaveURL(/\/confirmation$/, { timeout: 15_000 });
    await expectNoViolations(page);

    await page.goto('/missing-page');
    await expectNoViolations(page);
  });

  test('keyboard users can skip straight to the main content', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.keyboard.press('Tab');
    const skip = page.getByRole('button', { name: 'Skip to main content' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  });
});
