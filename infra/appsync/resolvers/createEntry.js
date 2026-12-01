import { util } from "@aws-appsync/utils";

// Mutation.createEntry
// 브라우저 검사는 우회할 수 있어서 글자 수를 여기서 한 번 더 검사한다.
// id와 작성 시각은 서버에서 채워 브라우저가 값을 정할 수 없게 한다.
export function request(ctx) {
  const name = ctx.args.name.trim();
  const message = ctx.args.message.trim();
  if (name.length < 1 || name.length > 20) {
    util.error("이름은 1~20자로 입력해야 합니다.", "ValidationError");
  }
  if (message.length < 1 || message.length > 200) {
    util.error("메시지는 1~200자로 입력해야 합니다.", "ValidationError");
  }
  const id = util.autoId();
  const createdAt = util.time.nowISO8601();
  return {
    operation: "PutItem",
    key: util.dynamodb.toMapValues({ pk: "GUESTBOOK", sk: `${createdAt}#${id}` }),
    attributeValues: util.dynamodb.toMapValues({ id, name, message, createdAt }),
    condition: { expression: "attribute_not_exists(sk)" },
  };
}

export function response(ctx) {
  if (ctx.error) {
    util.error(ctx.error.message, ctx.error.type);
  }
  return ctx.result;
}
