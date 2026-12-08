import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson } from "@/lib/server/http";
import { runAsUser } from "@/lib/server/tokens/context";
import { ACTIONS, isActionName } from "@/lib/server/tokens/registry";

// One authenticated endpoint for the food-token screens: POST { args: [...] } to /api/tokens/rpc/<operation>.
export async function POST(request: Request, { params }: { params: Promise<{ fn: string }> }) {
  return handle("Food token request failed", async () => {
    const { fn } = await params;
    if (!isActionName(fn)) throw new HttpError(404, `Unknown operation "${fn}"`);

    const action = ACTIONS[fn];
    const user = await requireUser(request, action.roles);
    const { args } = await readJson(request);
    if (args !== undefined && !Array.isArray(args)) throw new HttpError(400, "args must be an array");

    const run = action.run as (...callArgs: unknown[]) => Promise<unknown>;
    const result = await runAsUser(user, () => run(...((args as unknown[] | undefined) ?? [])));
    return Response.json({ result: result ?? null });
  });
}
