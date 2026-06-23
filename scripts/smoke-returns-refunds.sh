#!/usr/bin/env bash
# Self-contained smoke test for the Returns + Refunds API.
# Starts the dev server in the background, waits for it, runs the full flow,
# then leaves the server running for follow-up curl calls.
set -uo pipefail

cd /home/z/my-project

# --- Start dev server -------------------------------------------------------
setsid bash -c 'exec bun run dev > /tmp/dev-restart.log 2>&1' < /dev/null &
echo "dev shell launched"

# Wait for the server to come up.
ready=0
for i in $(seq 1 40); do
  code=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:3000/api/health" 2>/dev/null)
  if [ "$code" = "200" ]; then
    ready=1
    echo "server ready after ${i}s"
    break
  fi
  sleep 1
done
if [ "$ready" != "1" ]; then
  echo "ERROR: server failed to start"
  tail -20 /tmp/dev-restart.log
  exit 1
fi

# --- Login ------------------------------------------------------------------
rm -f /tmp/cookies.txt
LOGIN=$(curl -s -c /tmp/cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@pim.local","password":"Pim@Admin2025!"}')
echo "login: $LOGIN"

ORDER_ID="cmqqb2zgs00pdmp0o10vp20nb"
ORDER_ITEM_ID="cmqqb2zgs00pfmp0orjwpba8h"
PRODUCT_ID="cmqqb2z8f001kmp0osnw4f9ol"

# Helper: pretty-print a JSON field from a curl response file
pp() {
  local file="$1"
  local field="$2"
  bun -e "
    let d='';
    process.stdin.on('data',c=>d+=c);
    process.stdin.on('end',()=>{
      try{const j=JSON.parse(d);console.log(j.$field)}
      catch(e){console.log('')}
    });
  " < "$file"
}

# --- Stock before -----------------------------------------------------------
echo "---stock before---"
curl -s -b /tmp/cookies.txt "http://localhost:3000/api/products/$PRODUCT_ID" > /tmp/prod-before.json
cat /tmp/prod-before.json | bun -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{const j=JSON.parse(d);console.log(JSON.stringify({productName:j.productName,shuwaikhShowroom:j.shuwaikhShowroom,totalWarehouses:j.totalWarehouses}))}catch(e){console.log('ERR',d.slice(0,200))}})"

# --- POST /api/returns ------------------------------------------------------
echo "---POST /api/returns---"
curl -s -b /tmp/cookies.txt -X POST http://localhost:3000/api/returns \
  -H "Content-Type: application/json" \
  -d "{
    \"orderId\":\"$ORDER_ID\",
    \"reason\":\"Customer changed mind - item unused\",
    \"notes\":\"Smoke test return\",
    \"items\":[
      {\"orderItemId\":\"$ORDER_ITEM_ID\",\"productId\":\"$PRODUCT_ID\",\"productName\":\"Wooden Cutting Board Set\",\"quantity\":2,\"condition\":\"new\"}
    ]
  }" > /tmp/ret-create.json
head -c 500 /tmp/ret-create.json
echo
RETURN_ID=$(pp /tmp/ret-create.json "id")
echo "RETURN_ID=$RETURN_ID"

# --- Approve ----------------------------------------------------------------
echo "---POST /api/returns/\$id/approve---"
curl -s -b /tmp/cookies.txt -X POST "http://localhost:3000/api/returns/$RETURN_ID/approve" \
  > /tmp/ret-approve.json
head -c 300 /tmp/ret-approve.json
echo

# --- Receive (auto-restock) -------------------------------------------------
echo "---POST /api/returns/\$id/receive---"
curl -s -b /tmp/cookies.txt -X POST "http://localhost:3000/api/returns/$RETURN_ID/receive" \
  > /tmp/ret-receive.json
head -c 400 /tmp/ret-receive.json
echo

# --- Stock after ------------------------------------------------------------
echo "---stock after (should be +2)---"
curl -s -b /tmp/cookies.txt "http://localhost:3000/api/products/$PRODUCT_ID" > /tmp/prod-after.json
cat /tmp/prod-after.json | bun -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{const j=JSON.parse(d);console.log(JSON.stringify({productName:j.productName,shuwaikhShowroom:j.shuwaikhShowroom,totalWarehouses:j.totalWarehouses}))}catch(e){console.log('ERR',d.slice(0,200))}})"

# --- GET /api/returns/[id] --------------------------------------------------
echo "---GET /api/returns/\$id---"
curl -s -b /tmp/cookies.txt "http://localhost:3000/api/returns/$RETURN_ID" | head -c 300
echo

# --- POST /api/refunds ------------------------------------------------------
echo "---POST /api/refunds---"
curl -s -b /tmp/cookies.txt -X POST http://localhost:3000/api/refunds \
  -H "Content-Type: application/json" \
  -d "{
    \"orderId\":\"$ORDER_ID\",
    \"amount\":20.00,
    \"reason\":\"Partial refund for returned items\",
    \"method\":\"bank_transfer\",
    \"notes\":\"Smoke test refund\"
  }" > /tmp/ref-create.json
head -c 500 /tmp/ref-create.json
echo
REFUND_ID=$(pp /tmp/ref-create.json "id")
echo "REFUND_ID=$REFUND_ID"

# --- Approve refund ---------------------------------------------------------
echo "---POST /api/refunds/\$id/approve---"
curl -s -b /tmp/cookies.txt -X POST "http://localhost:3000/api/refunds/$REFUND_ID/approve" \
  > /tmp/ref-approve.json
head -c 300 /tmp/ref-approve.json
echo

# --- Order paymentStatus before issue ---------------------------------------
echo "---order paymentStatus BEFORE issue---"
curl -s -b /tmp/cookies.txt "http://localhost:3000/api/orders/$ORDER_ID" \
  | bun -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{const j=JSON.parse(d);console.log(JSON.stringify({orderNumber:j.orderNumber,paymentStatus:j.paymentStatus,status:j.status}))}catch(e){console.log('ERR',d.slice(0,200))}})"

# --- Issue refund -----------------------------------------------------------
echo "---POST /api/refunds/\$id/issue---"
curl -s -b /tmp/cookies.txt -X POST "http://localhost:3000/api/refunds/$REFUND_ID/issue" \
  > /tmp/ref-issue.json
head -c 400 /tmp/ref-issue.json
echo

# --- Order paymentStatus after issue ----------------------------------------
echo "---order paymentStatus AFTER issue (should be refunded)---"
curl -s -b /tmp/cookies.txt "http://localhost:3000/api/orders/$ORDER_ID" \
  | bun -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{const j=JSON.parse(d);console.log(JSON.stringify({orderNumber:j.orderNumber,paymentStatus:j.paymentStatus,status:j.status}))}catch(e){console.log('ERR',d.slice(0,200))}})"

# --- GET /api/returns list (verify filter) ----------------------------------
echo "---GET /api/returns?status=received---"
curl -s -b /tmp/cookies.txt "http://localhost:3000/api/returns?status=received&page=1&pageSize=5" | head -c 300
echo

echo "---SMOKE TEST COMPLETE---"
