Customer-facing apps (`apps/<product>/`), each often a **git submodule**.

- **Contract:** `docs/CONTRACTS.md` — apps call **`/api/v1`** only; update the doc when APIs change.
- **Pilot:** **Noterelay** has a **Driftforge cloud (pilot)** bar + Vite `/api` proxy for local dev; see `noterelay/README.md`.
- **Before B2B production:** move **LLM keys** (Groq, Anthropic) off `VITE_*` into **platform**-proxied routes; until then use **restricted dev keys** only.
