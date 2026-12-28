#!/bin/bash
# Double-click to run the harness: backend (model + egin) and the screen. Close the window to stop both.
cd "$(dirname "$0")" || exit 1
export PATH="$PWD/.tools/node/bin:$PATH"
node server/index.mjs & backend=$!
trap 'kill $backend 2>/dev/null' EXIT
( sleep 4; open http://localhost:5173 ) &
npm run dev
