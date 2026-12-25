import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { execFileSync } from 'node:child_process';

const externalPreview = process.env.NEXALEARN_QA_BROWSER_URL;
const base = new URL(externalPreview || 'http://127.0.0.1');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) {
  throw new Error('Use a loopback Vite preview. This test is isolated from production.');
}
const evidence = resolve(process.env.NEXALEARN_QA_BROWSER_EVIDENCE || '/tmp/nexalearn-browser-evidence');
await mkdir(evidence, { recursive: true });

let server;
let browser;
let failCatalog = false;
const profile = { id: 7, email: 'learner@example.test', full_name: 'Học viên QA', role: 'STUDENT' };
const clip = execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','color=c=blue:s=1280x720:r=12',
  '-t','4','-an','-c:v','libvpx','-deadline','realtime','-f','webm','pipe:1']);
const course = { id: 21, title: 'Excel QA', slug: 'excel-qa', is_enrolled: true, progress: 20,
  total_lessons: 5, completed_lessons: 1, next_lesson_id: 33, learn_url: '/learn/33' };
const routeRequest = async (route) => {
  const request = route.request();
  const url = new URL(request.url());
  if (url.origin !== base.origin) return route.abort();
  if (url.pathname === '/qa-source.webm') return route.fulfill({ contentType: 'video/webm', body: clip });
  if (!url.pathname.startsWith('/api/v1/')) return route.continue();

  const authenticated = request.headers().authorization === 'Bearer qa-student-token';
  if (url.pathname === '/api/v1/auth/refresh') {
    return route.fulfill({ json: { access_token: 'qa-student-token', refresh_token: 'qa-refresh-2' } });
  }
  if (url.pathname === '/api/v1/auth/me') {
    // Give the protected route time to render while session restoration is pending.
    await new Promise((done) => setTimeout(done, 350));
    return route.fulfill(authenticated ? { json: profile } : { status: 401, json: { detail: 'Hết phiên' } });
  }
  if (url.pathname === '/api/v1/payment/plans') {
    return route.fulfill({ json: { plans: [
      { id: 'COMBO_CERT_PRO', code: 'PLAN:COMBO_CERT_PRO', kind: 'COMBO', name: 'Combo 4 khóa học',
        price: 890000, original_price: 2487000, discount_percent: 64, course_count: 4, duration_days: 0,
        badge: 'Tiết kiệm 64%', tagline: 'Ghi danh các khóa trong danh sách bên dưới.', features: ['Khóa 1'] },
    ] } });
  }
  if (url.pathname === '/api/v1/auth/activity-streak') {
    return route.fulfill({ json: {
      current_streak: 0, total_active_days: 0, week_study_seconds: 0, week_lessons_completed: 0,
      active_dates: [], events: [],
    } });
  }
  if (/^\/api\/v1\/courses\/?$/.test(url.pathname)) {
    if (failCatalog && !url.searchParams.has('enrolled_only')) {
      return route.fulfill({ status: 503, json: { detail: 'Dịch vụ khóa học tạm thời quá tải.' } });
    }
    if (url.searchParams.has('enrolled_only')) {
      return route.fulfill({ json: authenticated ? [course] : [] });
    }
    return route.fulfill({ json: [course] });
  }
  if (url.pathname === '/api/v1/courses/21') return route.fulfill({ json: { ...course, syllabus: [] } });
  if (url.pathname === '/api/v1/videos/lessons/33') return route.fulfill({ json: { id: 33, lesson_id: 33,
    course_id: 21, title: 'Bài học QA', lesson_type: 'VIDEO', video_url: '/qa-source.webm',
    file_size_bytes: clip.length, duration_seconds: 4, transcripts: [], notes: [] } });
  if (url.pathname === '/api/v1/videos/lessons/33/progress') return route.fulfill({
    json: { is_completed: false, course_progress: 20, verified_watch_seconds: 0 },
  });
  if (url.pathname === '/api/v1/learning-tools/podcast/33') return route.fulfill({
    status: 503, json: { detail: 'QA: MP3 chưa sẵn sàng.' },
  });
  if (url.pathname === '/api/v1/quizzes/76') return route.fulfill({ json: { id: 76, title: 'Quiz QA',
    passing_score_percent: 80, questions: [{ id: 8, question_text: 'Dùng mệnh đề nào để lọc dòng?', options: ['WHERE','LIMIT'] }] } });
  if (url.pathname === '/api/v1/sandbox/health') {
    return route.fulfill({ json: { ready: false, isolated: false, mode: 'unavailable', reason: 'QA sandbox offline' } });
  }
  if (/^\/api\/v1\/(?:quizzes|videos)\//.test(url.pathname)) {
    return route.fulfill({ status: 404, json: { detail: 'Không tìm thấy nội dung QA này.' } });
  }
  return route.fulfill({ json: [] });
};

try {
  if (!externalPreview) {
    server = await preview({
      configFile: false,
      preview: { host: '127.0.0.1', port: 0, open: false, proxy: {} },
    });
    base.port = String(server.httpServer.address().port);
  }
  browser = await chromium.launch({ headless: true });
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await desktop.route('**/*', routeRequest);
  const page = await desktop.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(new URL('/auth', base).href);
  await page.evaluate(() => localStorage.setItem('access_token', 'qa-student-token'));
  await page.goto(new URL('/dashboard?qa=reload', base).href);
  await page.getByText('Học viên QA', { exact: false }).first().waitFor();
  assert.equal(new URL(page.url()).pathname, '/dashboard');
  await page.reload();
  await page.getByText('Học viên QA', { exact: false }).first().waitFor();
  assert.equal(new URL(page.url()).search, '?qa=reload');
  await page.evaluate(() => {
    localStorage.setItem('access_token', 'expired-token');
    localStorage.setItem('refresh_token', 'qa-refresh-token');
  });
  await page.reload();
  await page.getByText('Học viên QA', { exact: false }).first().waitFor();
  assert.equal(new URL(page.url()).pathname, '/dashboard');
  await page.screenshot({ path: resolve(evidence, 'dashboard-desktop.png'), fullPage: true });

  const otherTab = await desktop.newPage();
  await otherTab.goto(new URL('/my-courses', base).href);
  await otherTab.getByRole('button', { name: 'Vào học ngay' }).first().click();
  await otherTab.waitForURL(url => url.pathname === '/learn/33');
  await otherTab.getByText('1280 × 720', { exact: true }).first().waitFor({ state: 'attached' });
  await otherTab.getByRole('button', { name: /Phát bài giảng|Phát video/i }).first().click();
  await otherTab.getByTitle('Chế độ hình trong hình (Picture-in-Picture)').waitFor();
  await otherTab.getByTitle('Toàn màn hình (F)').waitFor();
  await otherTab.getByText(/Bài học chưa có phụ đề có mốc thời gian/).waitFor();
  const bodyText = await otherTab.evaluate(() => document.body.innerText);
  assert.ok(!/1080p|Full HD/i.test(bodyText), '720p video must not show 1080p/Full HD');
  await otherTab.screenshot({ path: resolve(evidence, 'lesson-source.png') });
  await otherTab.close();
  await page.goto(new URL('/privacy', base).href);
  await page.getByRole('heading', { name: 'Chính sách bảo mật' }).waitFor();
  await page.goto(new URL('/terms', base).href);
  await page.getByRole('heading', { name: 'Điều khoản sử dụng' }).waitFor();
  await page.goto(new URL('/quiz/76', base).href);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('QA camera denied', 'NotAllowedError'); };
  });
  await page.locator('aside button').filter({ hasText: /camera/i }).click();
  await page.getByText(/Không mở được camera/).waitFor();
  await page.getByRole('button', { name: 'Bắt đầu làm bài' }).click();
  await page.getByText('Dùng mệnh đề nào để lọc dòng?', { exact: false }).first().waitFor();
  await page.goto(new URL('/admin', base).href);
  await page.waitForURL((url) => url.pathname === '/dashboard');
  await page.goto(new URL('/account-settings', base).href);
  await page.getByText('Chưa xác minh CCCD/Hộ chiếu').first().waitFor();
  assert.equal(await page.getByText('Đã xác minh CCCD/Hộ chiếu').count(), 0);
  await page.goto(new URL('/sandbox', base).href);
  await page.getByText('Kho Bài Tập').first().waitFor();
  await page.getByText('Tổng bài').first().waitFor();
  await page.getByText('P2053', { exact: true }).first().click();
  await page.getByText(/Sandbox: Tạm ngừng/).waitFor();
  const p2053Text = await page.evaluate(() => document.body.innerText);
  assert.ok(p2053Text.includes('180') && !p2053Text.includes('190'), 'P2053 must display 180 instead of 190');
  await page.screenshot({ path: resolve(evidence, 'sandbox-workspace.png'), fullPage: true });
  await page.goto(new URL('/degrees', base).href);
  await page.getByText('Hội thảo trực tuyến & Lưu trữ sự kiện').waitFor();
  await page.goto(new URL('/quiz/999999', base).href);
  await page.getByText('Không tìm thấy nội dung QA này.').first().waitFor();
  await page.evaluate(() => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
  });
  await page.goto(new URL('/sandbox', base).href);
  await page.getByText('P2053', { exact: true }).first().click();
  const ethicsAck = page.getByRole('button', { name: /Tôi Đã Hiểu/i });
  if (await ethicsAck.isVisible().catch(() => false)) {
    await ethicsAck.click();
  }
  await page.getByRole('button', { name: /Chạy thử|Chạy Code/i }).first().click();
  await page.getByText('Yêu cầu đăng nhập (HTTP 401)').first().waitFor();
  assert.equal(await page.getByText('Không thể kết nối máy chủ chấm bài').count(), 0);
  await page.goto(new URL('/dashboard', base).href);
  await page.waitForURL((url) => url.pathname === '/auth');

  // TC13: Simulate persistent 503 across automatic GET retries, verify clear error + retry without AI prompt, then recover
  failCatalog = true;
  await page.goto(new URL('/catalog', base).href);
  await page.getByText('Không thể tải danh mục khóa học từ máy chủ').waitFor();
  assert.equal(await page.getByText('Yêu Cầu Hệ Thống Soạn Khóa Học').count(), 0);
  failCatalog = false;
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await page.getByText('Excel QA').first().waitFor();
  assert.deepEqual(errors, []);

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true,
    deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block' });
  await mobile.route('**/*', routeRequest);
  const phone = await mobile.newPage();
  await phone.goto(new URL('/catalog', base).href);
  await phone.getByRole('heading', { name: 'Tìm khóa học phù hợp với bạn' }).waitFor();
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await phone.screenshot({ path: resolve(evidence, 'catalog-mobile.png'), fullPage: true });
  await phone.setViewportSize({ width: 820, height: 1180 });
  await phone.reload();
  await phone.getByRole('heading', { name: 'Tìm khóa học phù hợp với bạn' }).waitFor();
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await phone.screenshot({ path: resolve(evidence, 'catalog-tablet.png'), fullPage: true });
  console.log('Browser smoke passed: reload, auth guard, invalid quiz, zero-data dashboard and mobile catalog.');
} finally {
  try {
    await browser?.close();
  } finally {
    await server?.close();
  }
}
