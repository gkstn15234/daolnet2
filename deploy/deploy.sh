#!/usr/bin/env bash
# Lightsail (Ubuntu) 초기 배포 스크립트 — PM2 기반
# 사용법: sudo bash deploy.sh
set -euo pipefail

APP_DIR=/home/ubuntu/juan-diagnosis
APP_USER=ubuntu

echo "==> 1) Node.js 20.x 설치"
if ! command -v node >/dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi
echo "    node: $(node -v)"

echo "==> 2) PM2 설치"
if ! command -v pm2 >/dev/null; then
  npm install -g pm2
fi
echo "    pm2: $(pm2 -v)"

echo "==> 3) Nginx 설치"
apt-get install -y nginx

echo "==> 4) 앱 의존성 설치"
cd "$APP_DIR/backend"
sudo -u "$APP_USER" npm install --omit=dev

echo "==> 5) 환경변수 파일 확인"
if [ ! -f "$APP_DIR/backend/.env" ]; then
  RAND=$(openssl rand -hex 24)
  ADMIN_PW="juan_$(openssl rand -hex 5)"
  cat > "$APP_DIR/backend/.env" <<EOF
NODE_ENV=production
PORT=3008
ADMIN_PASSWORD=$ADMIN_PW
SESSION_SECRET=$RAND
EOF
  chown "$APP_USER":"$APP_USER" "$APP_DIR/backend/.env"
  chmod 600 "$APP_DIR/backend/.env"
  echo "    .env 생성됨: $APP_DIR/backend/.env"
  echo "    ADMIN_PASSWORD=$ADMIN_PW"
fi

echo "==> 6) PM2로 앱 기동"
cd "$APP_DIR"
sudo -u "$APP_USER" pm2 delete juan-diagnosis 2>/dev/null || true
sudo -u "$APP_USER" pm2 start ecosystem.config.js
sudo -u "$APP_USER" pm2 save

echo "==> 7) PM2 부팅시 자동시작 (최초 1회만 필요)"
if ! systemctl is-enabled pm2-$APP_USER >/dev/null 2>&1; then
  env PATH=$PATH:/usr/bin pm2 startup systemd -u "$APP_USER" --hp /home/$APP_USER
  sudo -u "$APP_USER" pm2 save
fi

echo "==> 8) Nginx 설정"
cp "$APP_DIR/deploy/nginx.conf" /etc/nginx/sites-available/juan-diagnosis
ln -sf /etc/nginx/sites-available/juan-diagnosis /etc/nginx/sites-enabled/juan-diagnosis
# default 사이트 제거는 서버에 다른 서비스가 있으면 건너뛰세요
# rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo ""
echo "✓ 배포 완료"
echo "  - 앱:     http://<서버IP>/        (내부 포트 3008)"
echo "  - 관리자: http://<서버IP>/admin"
echo "  - 비밀번호 확인: sudo cat $APP_DIR/backend/.env"
echo ""
echo "  상태확인:   pm2 status"
echo "  로그:       pm2 logs juan-diagnosis"
echo "  재시작:     pm2 restart juan-diagnosis"
echo ""
echo "※ HTTPS는 도메인 연결 후:"
echo "   sudo apt-get install -y certbot python3-certbot-nginx"
echo "   sudo certbot --nginx -d your-domain.com"
