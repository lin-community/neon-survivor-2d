set shell := ["bash", "-euo", "pipefail", "-c"]

lin := env_var_or_default("LIN", "lin")

fmt:
    {{lin}} fmt -w .

check:
    {{lin}} fmt --check .
    {{lin}} check --deny-warnings .

test:
    {{lin}} test --no-cache -v .

race:
    {{lin}} test --no-cache --race -v .

web:
    mkdir -p web/site/build
    {{lin}} build src/client --target wasm32-none -o web/site/build/engine.wasm

headless:
    mkdir -p out/2d
    {{lin}} run cmd/headless -- --mode replay --frames 600 --replay tests/replays/stress_600.lrep --out out/2d

golden:
    {{lin}} run cmd/headless -- --mode replay --frames 600 --replay tests/replays/stress_600.lrep --out out/2d --verify-golden tests/golden --max-channel-diff 2 --max-diff-ratio 0.002

wasm-smoke: web
    node tests/wasm_smoke.mjs

desktop:
    cd cmd/desktop && {{lin}} fetch . && {{lin}} check --deny-warnings . && {{lin}} test --no-cache -v .

verify: check test race wasm-smoke golden desktop
