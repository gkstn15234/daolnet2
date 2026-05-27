# 개인회생 자가진단 · 주안합동법률사무소

12개 선택형 질문으로 개인회생 가능성을 진단하고, 관리자는 리드 목록/통계/엑셀 다운로드로 관리합니다.

## 구성

```
website/
├── backend/         Node.js + Express + SQLite
│   ├── server.js    API + 정적 서빙
│   ├── questions.js 12문항 + 점수표
│   ├── scoring.js   점수 계산 + 등급 판정
│   ├── db.js        SQLite 초기화
│   └── data.sqlite  (자동 생성)
├── public/
│   ├── index.html   사용자 진단 앱 (SPA)
│   ├── js/app.js    진단 로직
│   ├── admin/       관리자 콘솔
│   │   └── index.html
│   ├── js/admin.js  관리자 로직
│   └── css/style.css
└── deploy/
    ├── deploy.sh               Lightsail 1-shot 배포 스크립트
    ├── juan-diagnosis.service  systemd
    └── nginx.conf              리버스프록시 설정
```

## 로컬 실행

### PM2 (권장)
```bash
cd website
pm2 start ecosystem.config.js
pm2 logs juan-diagnosis
pm2 save              # 재부팅 후에도 살아있게 저장
```

### 단순 실행
```bash
cd backend && npm install && PORT=3008 npm start
```

- 앱: http://localhost:3008
- 관리자: http://localhost:3008/admin (기본 비밀번호 `juan2026!`)

## Lightsail 배포

```bash
# 1) 로컬에서 서버로 업로드
scp -r website ubuntu@<LIGHTSAIL_IP>:~/juan-diagnosis

# 2) SSH 접속
ssh ubuntu@<LIGHTSAIL_IP>

# 3) 배포 스크립트 실행 (Node.js·Nginx 자동 설치 + systemd 등록)
sudo bash ~/juan-diagnosis/deploy/deploy.sh

# 4) 관리자 비밀번호 확인 · 변경
sudo cat /home/ubuntu/juan-diagnosis/backend/.env
# ADMIN_PASSWORD 수정 후
sudo systemctl restart juan-diagnosis
```

**HTTPS (도메인 연결 후)**
```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

## 12문항 점수표

`backend/questions.js` 한 파일에서 질문·보기·배점·자격미달 조건을 관리.

총 100점 만점, 6등급:
| 등급 | 점수 | 의미 |
|------|------|------|
| A | 85–100 | 매우 유리 |
| B | 70–84  | 유리 |
| C | 55–69  | 보통 |
| D | 35–54  | 어려움 |
| E | 0–34   | 매우 어려움 |
| F | –      | 자격 요건 미충족 (무담보채무 10억 초과·5년 이내 면책 등) |

## API

| 메서드 | 경로 | 설명 |
|--------|------|------|
| GET  | `/api/questions`         | 12문항·보기·등급 기준 |
| POST | `/api/submit`            | 진단 제출, 점수·등급 반환, 리드 저장 |
| POST | `/api/admin/login`       | 비밀번호 로그인 (쿠키 세션) |
| GET  | `/api/admin/stats`       | 대시보드 통계 |
| GET  | `/api/admin/leads`       | 리드 목록 (필터: grade·channel·consult·from·to·q) |
| GET  | `/api/admin/export.xlsx` | 엑셀 다운로드 (전 컬럼) |
| DELETE | `/api/admin/leads/:id` | 리드 삭제 |

## 엑셀 컬럼

리드ID · 접수일시 · 총점 · 결과등급 · 등급설명 · 채무구간 · 담보채무 · 채권자수 · 소득구간 · 소득형태 · 부양가족 · 재산유무 · 연체여부 · 법적절차여부 · 과거회생이력 · 신용상태 · 희망절차 · 유입경로 · 상담요청여부 · 상담자명 · 연락처 · 요청사항

## 앱 패키징 (차후)

프론트엔드가 순수 정적 SPA이므로 **Capacitor**로 WebView 래핑해 iOS·Android 앱스토어 배포 가능:
```bash
npm init @capacitor/app
npx cap add ios
npx cap add android
# capacitor.config.ts 의 server.url 을 https://your-domain.com 로 지정
```

## 환경변수

| 키 | 기본값 | 설명 |
|----|--------|------|
| `PORT` | `3008` | HTTP 포트 |
| `ADMIN_PASSWORD` | `juan2026!` | 관리자 비밀번호 |
| `SESSION_SECRET` | 랜덤 | 쿠키 서명 키 (운영에선 반드시 지정) |
| `DB_PATH` | `./data.sqlite` | SQLite 파일 경로 |
