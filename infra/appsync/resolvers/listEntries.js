import { util } from "@aws-appsync/utils";

// Query.listEntries
// 모든 글이 pk = "GUESTBOOK" 파티션에 있으므로 정렬 키(sk) 역순으로 조회하면 최신순이 된다.
export function request(ctx) {
  let size = 10;
  const limit = ctx.args.limit;
  if (limit && limit > 0 && limit <= 20) {
    size = limit;
  }
  const req = {
    operation: "Query",
    query: {
      expression: "pk = :pk",
      expressionValues: util.dynamodb.toMapValues({ ":pk": "GUESTBOOK" }),
    },
    scanIndexForward: false,
    limit: size,
  };
  if (ctx.args.nextToken) {
    req.nextToken = ctx.args.nextToken;
  }
  return req;
}

export function response(ctx) {
  if (ctx.error) {
    util.error(ctx.error.message, ctx.error.type);
  }
  return { items: ctx.result.items, nextToken: ctx.result.nextToken };
}
