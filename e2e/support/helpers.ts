import { expect, type Page } from '@playwright/test';

import { MOCK_UPSTREAM, TRAVELER } from './accounts';

export interface ForwardedRequest {
  headers: { 'content-type'?: string; candidate?: string; token?: string };
  body: Record<string, unknown>;
}

export async function signIn(page: Page, account = TRAVELER): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/flight-details$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('When do you land?');
}

/** Flight numbers unique per test, so assertions on the mock upstream never collide. */
export function uniqueFlightNumber(prefix = 'DL'): string {
  const digits = 4 - (prefix.length - 2);
  const max = 10 ** digits;
  return `${prefix}${String(Math.floor(Math.random() * max)).padStart(digits, '0')}`;
}

export function isoDateFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export interface FlightFormValues {
  airlineSearch: string;
  flightNumber: string;
  arrivalDate: string;
  arrivalTime: string;
  guests: string;
  comments?: string;
}

export async function fillFlightForm(page: Page, values: FlightFormValues): Promise<void> {
  const airline = page.getByRole('combobox', { name: 'Airline' });
  await airline.fill(values.airlineSearch);
  await airline.press('ArrowDown');
  await airline.press('Enter');
  await page.getByLabel('Flight number').fill(values.flightNumber);
  await page.getByLabel('Arrival date').fill(values.arrivalDate);
  await page.getByLabel('Arrival time').fill(values.arrivalTime);
  await page.getByLabel('Number of guests').fill(values.guests);
  if (values.comments !== undefined) {
    await page.getByLabel(/Comments/).fill(values.comments);
  }
}

export async function reviewAndSubmit(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Review details/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Review your arrival details' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: /Submit flight details/ }).click();
}

export async function forwardedRequests(flightNumber: string): Promise<ForwardedRequest[]> {
  const response = await fetch(`${MOCK_UPSTREAM}/__requests`);
  const all = (await response.json()) as ForwardedRequest[];
  return all.filter((request) => request.body['flightNumber'] === flightNumber);
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'page should not scroll horizontally').toBeLessThanOrEqual(0);
}
