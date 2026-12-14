import { buildApp } from "./app.ts";

const port = Number(process.env.PORT ?? 3000);
const address = await buildApp().listen({ host: "127.0.0.1", port });
process.stdout.write(`Listening on ${address}\n`);
