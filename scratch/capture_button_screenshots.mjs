import { chromium } from 'playwright';

async function captureScreenshots() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();

  await page.goto('http://localhost:5173/welcome', { waitUntil: 'networkidle' });

  await page.evaluate(() => {
    localStorage.setItem(
      'campus_ride_user',
      JSON.stringify({
        id: 'usr_audit',
        name: 'Auditor',
        email: 'auditor@nust.edu.pk',
        universityDomain: 'nust.edu.pk',
        createdAt: new Date().toISOString(),
      })
    );
    localStorage.setItem(
      'campus-rides-stored-rides',
      JSON.stringify([
        {
          id: 'ride_audit_1',
          driverId: 'usr_other',
          origin: 'H-12 Main Gate',
          destination: 'Saddar Metro Station',
          departureTime: new Date(Date.now() + 3600000).toISOString(),
          seatsTotal: 3,
          seatsAvailable: 2,
          price: 150,
          status: 'scheduled',
          createdAt: new Date().toISOString(),
        },
      ])
    );
  });

  await page.goto('http://localhost:5173/search', { waitUntil: 'networkidle' });

  // Light theme screenshot
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'scratch/search_ridecard_light.png' });

  // Dark theme screenshot
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'scratch/search_ridecard_dark.png' });

  // Also click Request Seat and verify "Requested" state screenshot
  const btn = page.locator('button:has-text("Request Seat")').first();
  if (await btn.isVisible()) {
    await btn.click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: 'scratch/search_ridecard_requested_dark.png' });
  }

  await browser.close();
  console.log('Screenshots saved to scratch directory.');
}

captureScreenshots().catch(console.error);
