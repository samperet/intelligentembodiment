import { NextResponse } from "next/server";
import { isAdminRequest } from "./adminAuth";
import { Problem, failed } from "./problem";
import { isR2Configured } from "./r2";

/**
 * A route behind an admin section: a signed-in admin posts an action, and gets
 * back whatever `act` returns. A Problem is explained to them, and so is
 * anything unexpected, since they're the one who can do something about it.
 */
export function adminRoute(what: string, act: (body: any, request: Request) => Promise<object>) {
  return async (request: Request) => {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: "Not signed in." }, { status: 401 });
    }
    try {
      const body = await request.json().catch(() => null);
      if (!body) throw new Problem("Invalid request.", 400);
      return NextResponse.json(await act(body, request));
    } catch (err: any) {
      return failed(err, `admin ${what}`, `Something went wrong: ${String(err?.message || err)}`);
    }
  };
}

export function needsStorage(): void {
  if (!isR2Configured()) {
    throw new Problem("Storage (R2) isn’t set up, so this can’t be saved.", 400);
  }
}

export const unknownAction = () => new Problem("Unknown action.", 400);
