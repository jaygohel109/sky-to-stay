import { expect, test } from '@playwright/test';

import {
  fillFlightForm,
  forwardedRequests,
  isoDateFromToday,
  reviewAndSubmit,
  signIn,
  uniqueFlightNumber,
} from './support/helpers';

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test('centers the airline toggle and lets travelers scroll to the last airline', async ({
  page,
}) => {
  const input = page.getByRole('combobox', { name: 'Airline' });
  const toggle = page.getByRole('button', { name: 'Show airline suggestions' });
  const center = (element: Element) => {
    const rect = element.getBoundingClientRect();
    return rect.top + rect.height / 2;
  };

  await toggle.hover();
  expect(await toggle.evaluate(center)).toBeCloseTo(await input.evaluate(center), 0);
  await toggle.click();
  await toggle.click();
  await input.press('Tab');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await toggle.hover();
  expect(await toggle.evaluate(center)).toBeCloseTo(await input.evaluate(center), 0);
  await toggle.click();

  const westJet = page.getByRole('option', { name: /WestJet/ });
  await westJet.scrollIntoViewIfNeeded();
  await expect(westJet).toBeInViewport();
  await westJet.click();
  await expect(input).toHaveValue('WestJet');
});

test('requires every mandatory field before review', async ({ page }) => {
  await page.getByRole('button', { name: /Review details/ }).click();

  await expect(page.getByTestId('validation-summary')).toContainText('4 highlighted fields');
  await expect(page.getByText('Please enter your airline.')).toBeVisible();
  await expect(page.getByText('Please enter your flight number.')).toBeVisible();
  await expect(page.getByText('Please choose your arrival date.')).toBeVisible();
  await expect(page.getByText('Please enter your arrival time.')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Airline' })).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('rejects invalid guest counts', async ({ page }) => {
  const guests = page.getByLabel('Number of guests');
  const review = page.getByRole('button', { name: /Review details/ });

  for (const [value, message] of [
    ['0', 'At least 1 guest is required.'],
    ['-3', 'At least 1 guest is required.'],
    ['2.5', 'Please enter a whole number of guests.'],
    ['', 'Please enter the number of guests.'],
  ]) {
    await guests.fill(value);
    await review.click();
    await expect(page.locator('#numOfGuests-error')).toHaveText(message);
    await expect(guests).toHaveAttribute('aria-invalid', 'true');
  }

  await expect(page.getByRole('button', { name: 'Remove a guest' })).toBeEnabled();
  await page.getByRole('button', { name: 'Add a guest' }).click();
  await expect(guests).toHaveValue('1');
  await expect(page.locator('#numOfGuests-error')).toHaveCount(0);
});

test('submits valid details through the secure proxy and confirms success', async ({ page }) => {
  const flightNumber = uniqueFlightNumber('DL');
  const arrivalDate = isoDateFromToday(45);
  await fillFlightForm(page, {
    airlineSearch: 'delta',
    flightNumber: ` ${flightNumber.toLowerCase().slice(0, 2)} ${flightNumber.slice(2)} `,
    arrivalDate,
    arrivalTime: '14:30',
    guests: '3',
    comments: 'Traveling with a car seat.',
  });
  await reviewAndSubmit(page);

  await expect(page).toHaveURL(/\/confirmation$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re all set, Jordan!');
  const summary = page.getByTestId('arrival-summary');
  await expect(summary).toContainText(`Delta Air Lines · ${flightNumber}`);
  await expect(summary).toContainText('2:30 PM');
  await expect(summary).toContainText('3 guests');
  await expect(summary).toContainText('Traveling with a car seat.');
  await expect(page.getByTestId('complete-notice')).toContainText(
    'Nothing else is needed from you.',
  );

  // The proxy forwarded exactly the contract payload and added the API headers server-side.
  const forwarded = await forwardedRequests(flightNumber);
  expect(forwarded).toHaveLength(1);
  expect(forwarded[0].body).toEqual({
    airline: 'Delta Air Lines',
    arrivalDate,
    arrivalTime: '14:30',
    flightNumber,
    numOfGuests: 3,
    comments: 'Traveling with a car seat.',
  });
  expect(forwarded[0].headers['content-type']).toBe('application/json');
  expect(forwarded[0].headers.candidate).toBe('Jay Gohel');
  expect(forwarded[0].headers.token).toBeTruthy();
});

test('omits comments from the payload when none are entered', async ({ page }) => {
  const flightNumber = uniqueFlightNumber('UA');
  await fillFlightForm(page, {
    airlineSearch: 'united',
    flightNumber,
    arrivalDate: isoDateFromToday(10),
    arrivalTime: '08:05',
    guests: '1',
  });
  await reviewAndSubmit(page);
  await expect(page).toHaveURL(/\/confirmation$/);

  const [forwarded] = await forwardedRequests(flightNumber);
  expect(Object.keys(forwarded.body).sort()).toEqual(
    ['airline', 'arrivalDate', 'arrivalTime', 'flightNumber', 'numOfGuests'].sort(),
  );
});

test('preserves entered data when the upstream API fails, and allows a retry', async ({ page }) => {
  const failingFlight = uniqueFlightNumber('ZZ5');
  const arrivalDate = isoDateFromToday(20);
  await fillFlightForm(page, {
    airlineSearch: 'jetblue',
    flightNumber: failingFlight,
    arrivalDate,
    arrivalTime: '21:15',
    guests: '4',
    comments: 'Late arrival — please hold the shuttle info.',
  });
  await reviewAndSubmit(page);

  const error = page.getByTestId('submission-error');
  await expect(error).toContainText('Our reservations system is busy');
  await expect(error).toBeFocused();
  // Internal upstream error details must never reach the traveler.
  await expect(page.locator('body')).not.toContainText('db-node-7');
  await expect(page).toHaveURL(/\/flight-details$/);

  await expect(page.getByRole('combobox', { name: 'Airline' })).toHaveValue('JetBlue');
  await expect(page.getByLabel('Flight number')).toHaveValue(failingFlight);
  await expect(page.getByLabel('Arrival date')).toHaveValue(arrivalDate);
  await expect(page.getByLabel('Arrival time')).toHaveValue('21:15');
  await expect(page.getByLabel('Number of guests')).toHaveValue('4');
  await expect(page.getByLabel(/Comments/)).toHaveValue(
    'Late arrival — please hold the shuttle info.',
  );

  // Retrying is a deliberate user action; nothing was retried automatically.
  expect(await forwardedRequests(failingFlight)).toHaveLength(1);
  const workingFlight = uniqueFlightNumber('B6');
  await page.getByLabel('Flight number').fill(workingFlight);
  await reviewAndSubmit(page);
  await expect(page).toHaveURL(/\/confirmation$/);
});

test('reports upstream rejections without exposing raw responses', async ({ page }) => {
  await fillFlightForm(page, {
    airlineSearch: 'spirit',
    flightNumber: uniqueFlightNumber('ZZ4'),
    arrivalDate: isoDateFromToday(5),
    arrivalTime: '11:00',
    guests: '2',
  });
  await reviewAndSubmit(page);
  await expect(page.getByTestId('submission-error')).toContainText(
    'We couldn’t accept these details',
  );
});

test('ignores duplicate clicks while a submission is in flight', async ({ page }) => {
  const flightNumber = uniqueFlightNumber('ZZ9'); // mock upstream delays this response
  let browserRequests = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/api/flight-info') && request.method() === 'POST')
      browserRequests++;
  });

  await fillFlightForm(page, {
    airlineSearch: 'alaska',
    flightNumber,
    arrivalDate: isoDateFromToday(15),
    arrivalTime: '16:40',
    guests: '2',
  });
  await page.getByRole('button', { name: /Review details/ }).click();
  const confirm = page.getByTestId('confirm-submit');
  await confirm.click();
  await expect(confirm).toHaveAttribute('aria-busy', 'true');
  await confirm.click({ force: true });
  await confirm.dblclick({ force: true });
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/\/confirmation$/);
  expect(browserRequests).toBe(1);
  expect(await forwardedRequests(flightNumber)).toHaveLength(1);
});

test('lets travelers edit details from the review step', async ({ page }) => {
  const flightNumber = uniqueFlightNumber('AA');
  await fillFlightForm(page, {
    airlineSearch: 'american',
    flightNumber,
    arrivalDate: isoDateFromToday(3),
    arrivalTime: '09:00',
    guests: '2',
  });
  await page.getByRole('button', { name: /Review details/ }).click();
  await page.getByRole('button', { name: 'Edit details' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Number of guests').fill('5');
  await page.getByRole('button', { name: /Review details/ }).click();
  await expect(page.getByRole('dialog')).toContainText('5 guests');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await forwardedRequests(flightNumber)).toHaveLength(0);
});

test('accepts airlines that are not in the suggestion list', async ({ page }) => {
  const flightNumber = uniqueFlightNumber('KX');
  await page.getByRole('combobox', { name: 'Airline' }).fill('Island Hopper Air');
  await page.getByLabel('Flight number').fill(flightNumber);
  await page.getByLabel('Arrival date').fill(isoDateFromToday(7));
  await page.getByLabel('Arrival time').fill('12:00');
  await reviewAndSubmit(page);
  await expect(page).toHaveURL(/\/confirmation$/);
  const [forwarded] = await forwardedRequests(flightNumber);
  expect(forwarded.body['airline']).toBe('Island Hopper Air');
});

test('finishing from the confirmation page signs the traveler out', async ({ page }) => {
  await fillFlightForm(page, {
    airlineSearch: 'southwest',
    flightNumber: uniqueFlightNumber('WN'),
    arrivalDate: isoDateFromToday(12),
    arrivalTime: '19:20',
    guests: '2',
  });
  await reviewAndSubmit(page);
  await page.getByRole('button', { name: /Finish and sign out/ }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/confirmation');
  await expect(page).toHaveURL(/\/login\?returnUrl=%2Fconfirmation$/);
});

test('arrival pickers support keyboard dates, exact minutes and cancel @mobile', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Open calendar' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Arrival date', { exact: true })).toHaveValue(isoDateFromToday(1));
  const clock = page.getByRole('button', { name: 'Open clock' });
  await clock.click();
  await page.getByLabel('Hour', { exact: true }).fill('10');
  await page.getByLabel('Minute', { exact: true }).fill('37');
  await page.getByRole('button', { name: 'PM', exact: true }).click();
  await page.getByRole('button', { name: 'Apply time' }).click();
  const time = page.getByLabel('Arrival time', { exact: true });
  await expect(time).toHaveValue('22:37');
  await clock.click();
  await page.getByRole('button', { name: 'Decrease minute' }).click();
  await page.keyboard.press('Escape');
  await expect(time).toHaveValue('22:37');
});
