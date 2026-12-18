import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { eventKey, type Change } from "./api.ts";

export function records(PK: string, key: string, receipt: string, x: Change) {
  return [
    { PK, SK: "STATE", v: JSON.stringify(x.state), ver: x.state.version },
    { PK, SK: eventKey(x), v: JSON.stringify(x.event) },
    { PK, SK: key, v: receipt },
  ] as const;
}

// Persist the same typed DynamoDB items locally, without an AWS client or network.
export function encode(row: ReturnType<typeof records>[number]) {
  const item = marshall(row);
  const size = Buffer.byteLength(JSON.stringify(item));
  if (size > 400 * 1024)
    throw Object.assign(Error("Record exceeds local safety limit"), {
      status: 409,
    });
  return JSON.stringify(item);
}
export function decode(raw: string) {
  const item = JSON.parse(raw);
  // Earlier SQLite snapshots and initial seeds use plain JSON.
  return item.PK?.S && item.SK?.S && item.v?.S
    ? String(unmarshall(item).v)
    : raw;
}
