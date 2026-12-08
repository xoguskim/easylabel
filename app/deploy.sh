#!/usr/bin/env bash
# raonsoft 서버(~/git/easylabel)에 app만 올리고 빌드 후 pm2로 서빙한다.
# nginx: easylabel.raonsoft.kr → localhost:3004 (최초 1회 수동 설정, docs 참고)
set -euo pipefail
cd "$(dirname "$0")"

HOST=raonsoft
DIR='~/git/easylabel'
PORT=3004

rsync -az --delete --exclude node_modules --exclude dist ./ "$HOST:$DIR/"
ssh "$HOST" "source ~/.nvm/nvm.sh && cd $DIR && npm ci --no-audit --no-fund && npm test && npm run build \
  && (pm2 describe easylabel >/dev/null 2>&1 || pm2 serve dist $PORT --spa --name easylabel) \
  && pm2 save >/dev/null && pm2 ls | grep easylabel"
