import { chromium } from 'playwright';

// Standard WCAG 2.1 relative luminance and contrast calculator
function parseRgb(colorStr) {
  const match = colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (!match) return { r: 0, g: 0, b: 0, a: 1 };
  return {
    r: parseInt(match[1], 10),
    g: parseInt(match[2], 10),
    b: parseInt(match[3], 10),
    a: match[4] !== undefined ? parseFloat(match[4]) : 1,
  };
}

function srgbToLinear(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function getRelativeLuminance({ r, g, b }) {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function blend(fg, bg) {
  const a = fg.a;
  return {
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a)),
    a: 1,
  };
}

function getContrast(fgStr, bgStr, surfaceStr = 'rgb(255, 255, 255)') {
  const surface = parseRgb(surfaceStr);
  const rawBg = parseRgb(bgStr);
  const effectiveBg = rawBg.a < 1 ? blend(rawBg, surface) : rawBg;
  const rawFg = parseRgb(fgStr);
  const effectiveFg = rawFg.a < 1 ? blend(rawFg, effectiveBg) : rawFg;

  const L1 = getRelativeLuminance(effectiveFg);
  const L2 = getRelativeLuminance(effectiveBg);

  const lighter = Math.max(L1, L2);
  const darker = Math.min(L1, L2);

  return (lighter + 0.05) / (darker + 0.05);
}

async function runAudit() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();

  // Navigate to application
  await page.goto('http://localhost:5173/welcome', { waitUntil: 'networkidle' });

  // Test suite in browser context
  const results = await page.evaluate(() => {
    // Canvas helper to convert ANY CSS color (oklch, hex, named) to standard rgb()
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d');
    function normalizeToRgb(colorStr) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = colorStr;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return `rgb(${r}, ${g}, ${b})`;
    }

    const variants = ['primary', 'solid', 'outline', 'ghost', 'success', 'danger'];
    const themes = ['light', 'dark'];
    const auditData = [];

    const container = document.createElement('div');
    container.id = 'audit-test-container';
    container.style.position = 'fixed';
    container.style.bottom = '0';
    container.style.left = '0';
    container.style.zIndex = '99999';
    container.style.padding = '16px';
    document.body.appendChild(container);

    for (const theme of themes) {
      if (theme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }

      const surfaceBg = theme === 'dark' ? 'rgb(26, 26, 28)' : 'rgb(255, 255, 255)';

      for (const variant of variants) {
        const btn = document.createElement('button');
        btn.textContent = `Test ${variant}`;

        const base =
          'inline-flex items-center justify-center font-sans tracking-wide py-2.5 px-4 text-sm rounded-xl font-bold';
        let varClass = '';
        if (variant === 'primary') {
          varClass = 'bg-[#C95100] text-white';
        } else if (variant === 'solid') {
          varClass = 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950';
        } else if (variant === 'outline') {
          varClass =
            'bg-transparent border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-100';
        } else if (variant === 'ghost') {
          varClass = 'bg-transparent text-neutral-700 dark:text-neutral-200';
        } else if (variant === 'success') {
          varClass = 'bg-emerald-700 text-white';
        } else if (variant === 'danger') {
          varClass = 'bg-red-600 text-white';
        }

        btn.className = `${base} ${varClass}`;
        container.appendChild(btn);

        const computed = window.getComputedStyle(btn);
        const rawColor = computed.color;
        let rawBgColor = computed.backgroundColor;
        if (rawBgColor === 'rgba(0, 0, 0, 0)' || rawBgColor === 'transparent') {
          rawBgColor = surfaceBg;
        }

        const color = normalizeToRgb(rawColor);
        const bgColor = normalizeToRgb(rawBgColor);

        auditData.push({
          theme,
          variant,
          color,
          bgColor,
          surfaceBg,
        });

        container.removeChild(btn);
      }
    }

    document.body.removeChild(container);
    return auditData;
  });

  console.log('\n=================== BUTTON CONTRAST AUDIT RESULTS ===================');
  console.log('| Theme | Variant | Text Color         | Bg Color           | Contrast Ratio | WCAG AA (>= 4.5:1) |');
  console.log('|-------|---------|--------------------|--------------------|----------------|--------------------|');

  let allPass = true;
  for (const item of results) {
    const ratio = getContrast(item.color, item.bgColor, item.surfaceBg);
    const pass = ratio >= 4.5;
    if (!pass) allPass = false;
    console.log(
      `| ${item.theme.padEnd(5)} | ${item.variant.padEnd(7)} | ${item.color.padEnd(18)} | ${item.bgColor.padEnd(18)} | ${ratio.toFixed(2).padStart(6)}:1      | ${pass ? 'PASS (>= 4.5:1)' : 'FAIL'} |`
    );
  }

  // Also audit live ride card in /search
  console.log('\n--- Auditing RideCard "Request Seat" on /search page (390x844) ---');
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
          destination: 'Saddar Metro',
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

  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => {
      if (t === 'dark') document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
    }, theme);

    await page.waitForTimeout(400);

    const btnInfo = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d');
      function normalize(c) {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = c;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        return `rgb(${r}, ${g}, ${b})`;
      }

      const allBtns = Array.from(document.querySelectorAll('button'));
      const btn = allBtns.find((b) => b.textContent.includes('Request Seat'));
      if (!btn) return null;
      const comp = window.getComputedStyle(btn);
      return {
        text: btn.textContent.trim(),
        color: normalize(comp.color),
        bgColor: normalize(comp.backgroundColor),
      };
    });

    if (btnInfo) {
      const ratio = getContrast(btnInfo.color, btnInfo.bgColor);
      console.log(
        `[RideCard - ${theme.toUpperCase()}] Text: "${btnInfo.text}" | Color: ${btnInfo.color} | Bg: ${btnInfo.bgColor} | Ratio: ${ratio.toFixed(2)}:1 | ${ratio >= 4.5 ? 'PASS (>= 4.5:1)' : 'FAIL'}`
      );
    } else {
      console.log(`[RideCard - ${theme.toUpperCase()}] Button not found in DOM`);
    }
  }

  // Also audit RequestCard Accept / Reject buttons in /rides (Offering)
  console.log('\n--- Auditing RequestCard "Accept" & "Reject" buttons (390x844) ---');
  await page.evaluate(() => {
    localStorage.setItem(
      'campus-rides-stored-rides',
      JSON.stringify([
        {
          id: 'ride_audit_owner',
          driverId: 'usr_audit',
          ownerId: 'usr_audit',
          origin: 'H-12 Main Gate',
          destination: 'Saddar Metro',
          departureTime: new Date(Date.now() + 3600000).toISOString(),
          seatsTotal: 3,
          seatsAvailable: 2,
          price: 150,
          status: 'scheduled',
          createdAt: new Date().toISOString(),
        },
      ])
    );
    localStorage.setItem(
      'campus-rides-stored-requests',
      JSON.stringify([
        {
          id: 'req_audit_1',
          rideId: 'ride_audit_owner',
          passengerId: 'usr_bob',
          passengerName: 'Bob Student',
          pickup: { name: 'Gate 2', lat: 33.64, lng: 72.99 },
          seats: 1,
          status: 'pending',
          createdAt: new Date().toISOString(),
        },
      ])
    );
  });

  await page.goto('http://localhost:5173/rides', { waitUntil: 'networkidle' });

  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => {
      if (t === 'dark') document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
    }, theme);

    await page.waitForTimeout(400);

    const cardsInfo = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d');
      function normalize(c) {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = c;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        return `rgb(${r}, ${g}, ${b})`;
      }

      const acceptBtn = document.querySelector('[id^="accept-btn-"]');
      const rejectBtn = document.querySelector('[id^="reject-btn-"]');

      const data = {};
      if (acceptBtn) {
        const comp = window.getComputedStyle(acceptBtn);
        data.accept = {
          text: acceptBtn.textContent.trim(),
          color: normalize(comp.color),
          bgColor: normalize(comp.backgroundColor),
        };
      }
      if (rejectBtn) {
        const comp = window.getComputedStyle(rejectBtn);
        let bg = comp.backgroundColor;
        if (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') {
          bg = window.getComputedStyle(document.body).backgroundColor;
        }
        data.reject = {
          text: rejectBtn.textContent.trim(),
          color: normalize(comp.color),
          bgColor: normalize(bg),
        };
      }
      return data;
    });

    if (cardsInfo.accept) {
      const ratio = getContrast(cardsInfo.accept.color, cardsInfo.accept.bgColor);
      console.log(
        `[Accept - ${theme.toUpperCase()}] Text: "${cardsInfo.accept.text}" | Color: ${cardsInfo.accept.color} | Bg: ${cardsInfo.accept.bgColor} | Ratio: ${ratio.toFixed(2)}:1 | ${ratio >= 4.5 ? 'PASS' : 'FAIL'}`
      );
    }
    if (cardsInfo.reject) {
      const ratio = getContrast(cardsInfo.reject.color, cardsInfo.reject.bgColor);
      console.log(
        `[Reject - ${theme.toUpperCase()}] Text: "${cardsInfo.reject.text}" | Color: ${cardsInfo.reject.color} | Bg: ${cardsInfo.reject.bgColor} | Ratio: ${ratio.toFixed(2)}:1 | ${ratio >= 4.5 ? 'PASS' : 'FAIL'}`
      );
    }
  }

  await browser.close();

  if (!allPass) {
    console.error('\nContrast audit failed: some buttons did not meet 4.5:1');
    process.exit(1);
  } else {
    console.log('\nAll button variants meet or exceed 4.5:1 WCAG AA in both Light and Dark themes!');
  }
}

runAudit().catch((err) => {
  console.error('Audit script error:', err);
  process.exit(1);
});
