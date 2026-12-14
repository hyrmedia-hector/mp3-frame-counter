import { buildApp } from "./app.ts";

const port = Number(process.env.PORT ?? 3000);
await buildApp().listen({ host: "127.0.0.1", port });
