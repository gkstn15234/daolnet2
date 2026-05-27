#!/usr/bin/env node
/**
 * 전체 화면 자동 캡쳐
 * - 웹/앱 두 모드 × 모바일/데스크톱 두 viewport
 * - 모든 주요 페이지(/, /lp/?v=1~10, /pay, /my, /login, /terms, /privacy, 진단 흐름)
 * - 결과: public/downloads/screenshots-YYYY-MM-DD-HHMM.zip
 *
 * 실행:  node scripts/capture.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const archiver = require('archiver');

const BASE = process.env.CAPTURE_BASE || 'http://127.0.0.1:3008';
// 캡쳐 zip은 public/downloads 밖에 둬야 함 (Capacitor sync 시 APK에 포함되는 것 방지)
const OUT_DIR = path.join(__dirname, '..', 'captures');
const TMP_DIR = path.join(__dirname, '..', '_capture_tmp');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

// 캡쳐할 페이지 (path · 라벨 · 추가 액션)
const PAGES = [
  { name: '01_home',           url: '/',                              label: '홈 · 자가진단 랜딩' },
  { name: '02_diag_consent',   url: '/#diagnose',                     label: '진단 시작 전 안내', wait: '#consent-check', action: async (p) => { /* consent 화면만 */ } },
  { name: '03_diag_q1',        url: '/#diagnose',                     label: '진단 1번 문항',
    action: async (p) => {
      await p.waitForSelector('#consent-check', { timeout: 5000 }).catch(() => {});
      await p.click('#consent-check').catch(() => {});
      await p.click('#btn-consent-next').catch(() => {});
      await new Promise(r => setTimeout(r, 400));
    },
  },
  { name: '04_result',         url: '/',                              label: '결과 화면 (등급 A 케이스)',
    action: async (p) => {
      // 진단 시작 → consent 통과 → 12문항 자동 답변 → 결과 화면
      await p.evaluate(() => location.hash = '#diagnose');
      await p.waitForSelector('#consent-check', { timeout: 5000 }).catch(() => {});
      await p.click('#consent-check').catch(() => {});
      await p.click('#btn-consent-next').catch(() => {});
      await new Promise(r => setTimeout(r, 400));
      // 12문항 — 첫 옵션 선택 후 다음
      for (let i = 0; i < 12; i++) {
        await p.waitForSelector('input[type=radio]', { timeout: 3000 }).catch(() => {});
        await p.click('input[type=radio]').catch(() => {});
        await new Promise(r => setTimeout(r, 100));
        await p.click('#btn-next').catch(() => {});
        await new Promise(r => setTimeout(r, 250));
      }
      await p.waitForSelector('.result-hero', { timeout: 8000 }).catch(() => {});
      await new Promise(r => setTimeout(r, 600));
    },
  },
  { name: '05_lp_default',     url: '/lp/',                           label: 'LP · 기본 헤드라인' },
  { name: '06_lp_v1',          url: '/lp/?v=1',                       label: 'LP · 카피 1 (공감 · 연체)' },
  { name: '07_lp_v2',          url: '/lp/?v=2',                       label: 'LP · 카피 2 (5년 더 힘들어집니다)' },
  { name: '08_lp_v3',          url: '/lp/?v=3',                       label: 'LP · 카피 3 (되는 사람 안 되는 사람)' },
  { name: '09_lp_v4',          url: '/lp/?v=4',                       label: 'LP · 카피 4 (3분이면 확인됩니다)' },
  { name: '10_lp_v5',          url: '/lp/?v=5',                       label: 'LP · 카피 5 (상담 말고 먼저)' },
  { name: '11_lp_v6',          url: '/lp/?v=6',                       label: 'LP · 카피 6 (헷갈리시죠)' },
  { name: '12_lp_v7',          url: '/lp/?v=7',                       label: 'LP · 카피 7 (기록 남지 않습니다)' },
  { name: '13_lp_v8',          url: '/lp/?v=8',                       label: 'LP · 카피 8 (법원 가기 전)' },
  { name: '14_lp_v9',          url: '/lp/?v=9',                       label: 'LP · 카피 9 (빚은 숨길수록)' },
  { name: '15_lp_v10',         url: '/lp/?v=10',                      label: 'LP · 카피 10 (지금 바로 확인)' },
  { name: '16_login',          url: '/login',                         label: '로그인 / 회원가입' },
  { name: '17_register',       url: '/login?mode=register',           label: '회원가입 폼' },
  { name: '18_my',             url: '/my/',                           label: '마이페이지 (비로그인 시 리다이렉트)' },
  { name: '19_pay',            url: '/pay',                           label: '서비스 결제' },
  { name: '20_terms',          url: '/terms',                         label: '서비스 이용약관' },
  { name: '21_privacy',        url: '/privacy',                       label: '개인정보처리방침' },
];

// 캡쳐 모드 정의
const MODES = [
  { id: 'mobile-web',     viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true,  hasTouch: true  }, ua: 'mobile', injectAppMode: false },
  { id: 'mobile-app',     viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true,  hasTouch: true  }, ua: 'mobile', injectAppMode: true  },
  { id: 'desktop',        viewport: { width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false }, ua: 'desktop', injectAppMode: false },
];

const UA_MOBILE  = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const UA_DESKTOP = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36';

function cleanDir(dir) {
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

async function capture() {
  cleanDir(TMP_DIR);
  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  const captured = [];
  const failed = [];

  try {
    for (const mode of MODES) {
      const modeDir = path.join(TMP_DIR, mode.id);
      fs.mkdirSync(modeDir, { recursive: true });

      const page = await browser.newPage();
      await page.setViewport(mode.viewport);
      await page.setUserAgent(mode.ua === 'mobile' ? UA_MOBILE : UA_DESKTOP);

      // 앱 모드 강제: window.Capacitor 모킹 + body.app-mode 강제 클래스 (CSS 적용용)
      if (mode.injectAppMode) {
        await page.evaluateOnNewDocument(() => {
          window.Capacitor = {
            isNativePlatform: () => true,
            Plugins: {
              StatusBar: {
                setOverlaysWebView: () => Promise.resolve(),
                setBackgroundColor: () => Promise.resolve(),
                setStyle: () => Promise.resolve(),
              },
              App: {
                addListener: () => ({ remove: () => {} }),
                exitApp: () => {},
              },
            },
          };
        });
      }

      for (const item of PAGES) {
        const file = path.join(modeDir, `${item.name}.png`);
        const url = BASE + item.url;
        try {
          await page.goto(url, { waitUntil: 'networkidle0', timeout: 20000 });
          // hash 기반 라우팅이면 networkidle만으론 부족 — 약간 대기
          await new Promise(r => setTimeout(r, 700));
          if (item.action) await item.action(page);
          await new Promise(r => setTimeout(r, 350));
          await page.screenshot({ path: file, fullPage: true });
          captured.push({ mode: mode.id, name: item.name, label: item.label, file: path.relative(TMP_DIR, file) });
          process.stdout.write(`✓ ${mode.id} / ${item.name}\n`);
        } catch (e) {
          failed.push({ mode: mode.id, name: item.name, error: e.message });
          process.stdout.write(`✗ ${mode.id} / ${item.name} — ${e.message.slice(0, 60)}\n`);
        }
      }

      await page.close();
    }
  } finally {
    await browser.close();
  }

  // 인덱스 README 생성
  const readme = [
    '# 주안 자가진단 — 화면 캡쳐 모음',
    '',
    `생성: ${new Date().toLocaleString('ko-KR')} · 베이스 URL: ${BASE}`,
    '',
    '## 폴더 구조',
    '- `mobile-web/`: 모바일 브라우저(웹) 화면',
    '- `mobile-app/`: 모바일 앱(Capacitor 셸 — 햄버거·하단 탭바 적용) 화면',
    '- `desktop/`: 데스크톱 브라우저 화면',
    '',
    '## 페이지 목록',
    '',
    '| 파일 | 설명 |',
    '|---|---|',
    ...PAGES.map(p => `| ${p.name}.png | ${p.label} |`),
    '',
    '## 캡쳐 결과',
    `- 성공: ${captured.length}건`,
    `- 실패: ${failed.length}건`,
    ...(failed.length ? ['', '### 실패 목록', ...failed.map(f => `- ${f.mode}/${f.name}: ${f.error}`)] : []),
  ].join('\n');
  fs.writeFileSync(path.join(TMP_DIR, 'README.md'), readme);

  // zip 생성
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
  const zipName = `screenshots-${stamp}.zip`;
  const zipPath = path.join(OUT_DIR, zipName);
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(zipPath);
    const arc = archiver('zip', { zlib: { level: 9 } });
    out.on('close', resolve);
    arc.on('error', reject);
    arc.pipe(out);
    arc.directory(TMP_DIR, false);
    arc.finalize();
  });

  // latest 심볼릭 링크처럼 항상 최신본도 같은 이름으로
  const latestPath = path.join(OUT_DIR, 'screenshots-latest.zip');
  fs.copyFileSync(zipPath, latestPath);

  // 임시 폴더 정리
  fs.rmSync(TMP_DIR, { recursive: true, force: true });

  const stat = fs.statSync(zipPath);
  console.log('');
  console.log(`✓ 캡쳐 ${captured.length}장 / 실패 ${failed.length}장`);
  console.log(`✓ 출력: ${zipPath} (${(stat.size / 1024 / 1024).toFixed(2)} MB)`);
  console.log(`✓ 최신본: /downloads/screenshots-latest.zip`);
  console.log(`✓ 타임스탬프본: /downloads/${zipName}`);
}

capture().catch(err => {
  console.error('FATAL:', err);
  process.exit(1);
});
