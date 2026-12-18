import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import { type Store } from "./api.ts";
import { records } from "./ledger.ts";
export const client = DynamoDBDocumentClient.from(
  new DynamoDBClient({
    maxAttempts: 2,
    requestHandler: { requestTimeout: 1800, connectionTimeout: 900 },
  }),
);
export function dynamo(TableName: string): Store {
  if (!TableName) throw Error("Missing table");
  return {
    async read(PK, SK) {
      return (
        await client.send(
          new GetCommand({ TableName, Key: { PK, SK }, ConsistentRead: true }),
        )
      ).Item?.v;
    },
    async events(PK, k, Limit) {
      const page = await client.send(
        new QueryCommand({
          TableName,
          KeyConditionExpression: "PK = :p AND begins_with(SK,:e)",
          ExpressionAttributeValues: { ":p": PK, ":e": "EVENT#" },
          ExclusiveStartKey: k ? { PK, SK: k } : undefined,
          ConsistentRead: true,
          ScanIndexForward: false,
          Limit,
        }),
      );
      return {
        cursor: page.LastEvaluatedKey?.SK || "",
        data: (page.Items || []).map((i) => JSON.parse(i.v)),
      };
    },
    async commit(PK, key, v, x) {
      const [state, event, receipt] = records(PK, key, v, x);
      const add = (Item: typeof event | typeof receipt) => ({
        Put: {
          TableName,
          Item,
          ConditionExpression: "attribute_not_exists(PK)",
        },
      });
      await client.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName,
                Item: state,
                ConditionExpression: "ver = :old",
                ExpressionAttributeValues: { ":old": x.state.version - 1 },
              },
            },
            add(event),
            add(receipt),
          ],
        }),
      );
    },
  };
}
