import { expect, test } from '@playwright/test';

import {
  expectNoHorizontalOverflow,
  fillFlightForm,
  isoDateFromToday,
  reviewAndSubmit,
  signIn,
  uniqueFlightNumber,
} from './support/helpers';

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

test('login and flight form fit every target viewport without horizontal scrolling', async ({
  page,
}) => {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  }
  await signIn(page);
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await expect(page.getByRole('button', { name: /Review details/ })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  }
});

test('completes the whole journey on a small phone @mobile', async ({ page }) => {
  await signIn(page);
  await expectNoHorizontalOverflow(page);

  await fillFlightForm(page, {
    airlineSearch: 'frontier',
    flightNumber: uniqueFlightNumber('F9'),
    arrivalDate: isoDateFromToday(9),
    arrivalTime: '13:10',
    guests: '2',
  });
  await reviewAndSubmit(page);
  await expect(page).toHaveURL(/\/confirmation$/);
  await expect(page.getByTestId('arrival-summary')).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('keeps touch targets comfortably sized on mobile @mobile', async ({ page }) => {
  await page.goto('/login');
  for (const name of ['Continue with Google', 'Sign in']) {
    const box = await page.getByRole('button', { name, exact: true }).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});
