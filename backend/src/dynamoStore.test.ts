import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DynamoStore } from "./dynamoStore";
import type { Item } from "./types";

// The item cap's transaction, checked without a database. The contract tests in
// service.test.ts cover real behaviour when DYNAMODB_ENDPOINT is set.

const item: Item = { id: "new-item", name: "Milk", checked: false, createdAt: "t", updatedAt: "t" };
const rows = (count: number, seq?: number) => [
  ...(seq === undefined ? [] : [{ sk: "#GUARD", seq }]),
  ...Array.from({ length: count }, (_, i) => ({ sk: `ITEM#${i}` })),
];
const cancelled = (...codes: string[]) =>
  new TransactionCanceledException({ message: "x", $metadata: {}, CancellationReasons: codes.map((Code) => ({ Code })) });

/** A store whose client answers each call with the next scripted response. */
function scripted(...responses: (object | Error)[]) {
  const send = vi.fn(async (_command: unknown) => {
    const next = responses.shift();
    if (!next) throw new Error("unexpected call");
    if (next instanceof Error) throw next;
    return next;
  });
  vi.spyOn(DynamoDBDocumentClient, "from").mockReturnValue({ send } as unknown as DynamoDBDocumentClient);
  const writes = () =>
    send.mock.calls.map(([c]) => c).filter((c) => c instanceof TransactWriteCommand).map((c) => c.input.TransactItems!);
  return { store: new DynamoStore("table"), send, writes };
}

afterEach(() => vi.restoreAllMocks());

describe("DynamoStore item cap", () => {
  it("requires the guard to be new on a list's first add", async () => {
    const { store, send, writes } = scripted({ Items: [] }, {});
    expect(await store.items.create("l1", item, 100)).toBe("ok");
    expect((send.mock.calls[0]![0] as QueryCommand).input.ConsistentRead).toBe(true);
    expect(writes()[0]![0]!.Update).toMatchObject({
      Key: { pk: "LIST#l1", sk: "#GUARD" },
      ConditionExpression: "attribute_not_exists(#seq)",
      ExpressionAttributeValues: { ":next": 1 },
    });
  });

  it("counts again when another add got in first", async () => {
    const { store, writes } = scripted(
      { Items: rows(98, 7) },
      cancelled("ConditionalCheckFailed", "None"),
      { Items: rows(99, 8) },
      {},
    );
    expect(await store.items.create("l1", item, 100)).toBe("ok");
    expect(writes()[1]![0]!.Update).toMatchObject({
      ConditionExpression: "#seq = :seen",
      ExpressionAttributeValues: { ":next": 9, ":seen": 8 },
    });
  });

  it("refuses without writing once the list is full", async () => {
    const { store, writes } = scripted({ Items: rows(100, 100) });
    expect(await store.items.create("l1", item, 100)).toBe("limit");
    expect(writes()).toEqual([]);
  });

  it("reports a taken id", async () => {
    const { store } = scripted({ Items: rows(1, 1) }, cancelled("None", "ConditionalCheckFailed"));
    expect(await store.items.create("l1", item, 100)).toBe("exists");
  });
});
