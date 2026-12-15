import { Config, Console, Effect } from "effect";
import { buildApp } from "./app.ts";

const shutdown = Effect.callback<void>((resume) => {
  function cleanup() {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
  function stop() {
    cleanup();
    resume(Effect.void);
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  return Effect.sync(cleanup);
});

const serve = Effect.gen(function* () {
  const port = yield* Config.Number("PORT").pipe(Config.withDefault(3000));
  const app = yield* Effect.acquireRelease(
    Effect.sync(() => buildApp()),
    (server) => Effect.promise(() => server.close()),
  );
  const address = yield* Effect.tryPromise(() => app.listen({ host: "127.0.0.1", port }));
  yield* Console.log(`Listening on ${address}`);
  yield* shutdown;
});

await Effect.runPromise(Effect.scoped(serve));
