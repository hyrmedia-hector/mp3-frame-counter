import { httpServerHandler } from "cloudflare:node";
import { buildApp } from "./app.ts";

const app = buildApp({ pluginTimeout: 0 });
const port = 3000;
await app.ready();
app.server.listen(port);

export default httpServerHandler({ port });
