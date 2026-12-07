// Router for the self-hosted edge runtime on the VPS (not deployed as a function itself).
// /functions/v1/<name> arrives here as /<name>; each request runs ../<name>/index.ts in a worker.
// Functions check auth themselves (VERIFY_JWT is off), same as the old host's config.
declare const EdgeRuntime: {
  userWorkers: {
    create(opts: Record<string, unknown>): Promise<{ fetch(req: Request): Promise<Response> }>;
  };
};

const FUNCTIONS_DIR = new URL("..", import.meta.url).pathname;
const json = (status: number, msg: string) =>
  new Response(JSON.stringify({ msg }), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const name = new URL(req.url).pathname.split("/")[1] ?? "";
  // only real function folders: no traversal, no _shared, no router itself
  if (!/^[a-z0-9-]+$/.test(name) || name === "main") return json(404, "function not found");

  const envVars = Object.entries(Deno.env.toObject());
  try {
    const worker = await EdgeRuntime.userWorkers.create({
      servicePath: `${FUNCTIONS_DIR}${name}`,
      memoryLimitMb: 150,
      workerTimeoutMs: 60_000,
      noModuleCache: false,
      importMapPath: null,
      envVars,
    });
    return await worker.fetch(req);
  } catch (e) {
    console.error(`function ${name} failed:`, e);
    return json(500, "function error");
  }
});
