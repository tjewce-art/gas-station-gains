#!/bin/sh
cd /workspace
if ! curl -sf -o /dev/null --max-time 1 http://127.0.0.1:8080/; then
  npm run dev > /tmp/vite-dev.log 2>&1 &
fi
if [ ! -f /tmp/gsg-index.pid ] || ! kill -0 "$(cat /tmp/gsg-index.pid)" 2>/dev/null; then
  env -u XAI_API_KEY GSG_INDEX_LIMIT=25 GSG_INDEX_SLOTS=3 node --experimental-strip-types src/workers/gsg-index.ts > /tmp/gsg-index.log 2>&1 &
  echo $! > /tmp/gsg-index.pid
fi
