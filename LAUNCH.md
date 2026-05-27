# 출시 체크리스트 — 주안 자가진단

## ✅ 완료된 것 (코드 기준)

### 법무 안전장치
- [x] 금지단어(됩니다/승인/확정/보장/성공률/85%) 제거 또는 안전 표현으로 교체
- [x] 약관(`/terms`) — 5개 핵심 조항 + 준거법
- [x] 개인정보처리방침(`/privacy`) — 수집·보유·권리 명시
- [x] 진단 시작 전 안내 (참고자료 [화면 2]) — "법률 판단 X / 참고용" 동의 체크
- [x] 결과 화면 — 점수 숨김, 등급만 노출, 강요 없는 2분기 [전달요청 / 여기까지]
- [x] LP urgency 약화 (선착순/카운트다운/남은 자리 제거)
- [x] 모든 페이지 푸터에 약관·방침 링크

### UX·전환
- [x] 홈 hero — "신용조회 없음 / 기록 저장 안 됨 / 익명" 강조
- [x] LP 광고 카피 10종 variant — `/lp/?v=1~10` 또는 `?utm_creative=N`로 노출 분기
- [x] 채널·variant 추적 — DB `channel` 컬럼에 `naver#4` 형태로 저장 → 관리자 통계에서 어느 카피가 먹히는지 측정 가능

### 인프라
- [x] PM2 등록 (`juan-diagnosis`, port 3008, max 300MB)
- [x] robots.txt / sitemap.xml
- [x] .env.example (실제 `.env`는 별도 생성 필요)

## 🟡 출시 직전 확인 필요

### 1. `.env` 파일 생성 (보안 필수)
```bash
cp /home/ubuntu/pro/website/.env.example /home/ubuntu/pro/website/.env
nano .env  # ADMIN_PASSWORD, SESSION_SECRET 새 값으로
pm2 restart juan-diagnosis --update-env
```

### 2. 도메인 결정 + Nginx 사이트 등록
- 어떤 도메인으로 노출할지 결정 (예: `juan-recovery.kr`, `juanlaw.com` 등)
- `/home/ubuntu/pro/website/deploy/nginx.conf`의 `your-domain.com` 치환
- 심볼릭 링크: `sudo ln -s /home/ubuntu/pro/website/deploy/nginx.conf /etc/nginx/sites-enabled/juan-diagnosis`
- `sudo nginx -t && sudo systemctl reload nginx`

### 3. HTTPS (Let's Encrypt)
```bash
sudo certbot --nginx -d <도메인> -d www.<도메인>
```

### 4. Lightsail 방화벽
- 인바운드 80/443 열려있는지 확인
- 도메인 A 레코드를 Lightsail 정적 IP로

### 5. 토스페이먼츠 (결제 사용 시에만)
- 토스 가맹점 가입 → 운영키 발급
- `.env`의 `TOSS_CLIENT_KEY` / `TOSS_SECRET_KEY`를 실키로 교체

### 6. 광고 운영 시작 시 (소재별 URL)
| 카피 | URL |
|---|---|
| 1. 연체가 시작됐다고 / 인생이 끝난 건 아닙니다 | `/lp/?v=1` |
| 2. 지금 아무것도 안 하면 / 5년이 더 힘들어집니다 | `/lp/?v=2` |
| 3. 개인회생, 되는 사람 / 안 되는 사람 기준 | `/lp/?v=3` |
| 4. 개인회생 가능성 / 3분이면 확인됩니다 | `/lp/?v=4` |
| 5. 상담 말고 / 먼저 가능한지 | `/lp/?v=5` |
| 6. 회생이 맞는지 / 파산이 맞는지 헷갈리시죠? | `/lp/?v=6` |
| 7. 기록 남지 않습니다 / 이름도 묻지 않습니다 | `/lp/?v=7` |
| 8. 법원 가기 전 / 먼저 확인할 것 | `/lp/?v=8` |
| 9. 빚은 숨길수록 / 커집니다 | `/lp/?v=9` |
| 10. 개인회생 가능성 / 지금 바로 확인 → | `/lp/?v=10` |

UTM 표준: `?v=4&utm_source=naver&utm_medium=cpc&utm_campaign=launch`

## 📊 출시 후 모니터링
- 관리자: `https://<도메인>/admin` (비밀번호: `.env`의 `ADMIN_PASSWORD`)
- 채널별 CPA · 카피별 전환율 자동 집계
- 엑셀 다운로드: `/api/admin/export.xlsx`

## ⚠️ 법무 운영 원칙 (반드시 유지)
1. 결과 화면에 절대 "확정/보장/승인/성공률/N% 탕감" 같은 표현 추가 금지
2. 광고 소재 추가 시 카피 검토 후 `landing.js`의 `HEADLINES`에 등록
3. 약관·방침 변경 시 시행일자 갱신 + 사전 고지
