# Ask the data: setup

1. In Cloudflare, go to **Workers & Pages** and create a Worker named `late-bus-analyst`.
2. Replace its code with `worker.js` and deploy.
3. In the Worker's **Settings > Variables and Secrets**, add a **Secret** named `OPENAI_API_KEY`, then deploy again.

The question box on the page appears by itself once the Worker answers. Until then, the example questions still work.

`tests.json` holds 20 questions with known answers. `run-tests.mjs` scores the AI against them.
