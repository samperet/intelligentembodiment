import { NextResponse } from "next/server";

/** A problem to explain to the person using the site, with its HTTP status. */
export class Problem extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Answer a request that failed: with the problem itself, or `otherwise` if it's a surprise. */
export function failed(err: unknown, what: string, otherwise: string, status = 500): NextResponse {
  if (err instanceof Problem) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  console.error(what, err);
  return NextResponse.json({ error: otherwise }, { status });
}
