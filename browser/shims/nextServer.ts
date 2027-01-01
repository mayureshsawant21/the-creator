/** Browser edition: the route handlers only use NextResponse.json, which is a plain Response. */
export const NextResponse = {
  json: (body: unknown, init?: ResponseInit) => Response.json(body, init),
};
