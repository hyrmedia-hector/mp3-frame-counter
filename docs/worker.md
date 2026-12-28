# Run or deploy the Cloudflare Worker

Use the [local setup instructions](../README.md#run-the-service-locally) through `pnpm install --frozen-lockfile`. The [Worker](../src/worker.ts) handles requests with the Cloudflare Fetch API. The local Node.js server uses Fastify. Both call the same [upload handler](../src/upload.ts).

The Worker reads up to 64 KiB at a time. Each read combines small network chunks before the upload handler processes them.

## Run the Worker locally

1. Run `pnpm run dev:worker` in the repository directory.
2. Open the local URL that Wrangler prints. Check the [upload instructions](api.md#upload-instructions).
3. Use that URL in place of `http://127.0.0.1:3000` in the [upload test](test-upload.md#compare-the-two-responses).
4. Press `Ctrl+C` to stop the local Worker.

## Deploy to your Cloudflare account

The checked-in configuration points to `fh.hyrivera.com`. Change the deployment target before you deploy your own copy.

1. In [wrangler.jsonc](../wrangler.jsonc), set `name` to a Worker name that is available in your account.
2. Set `routes[0].pattern` to a hostname that you control in the same account.
3. Run `pnpm exec wrangler login` to sign in.
4. Run `pnpm run deploy`.
5. Open the HTTPS URL for your hostname. Check that `GET /` returns the [upload instructions](api.md#upload-instructions).
