import { CognitoIdentity } from "./cognitoIdentity";
import { DynamoStore } from "./dynamoStore";
import { createHandler } from "./handler";
import { Service } from "./service";

const tableName = process.env.TABLE_NAME;
if (!tableName) throw new Error("TABLE_NAME is not set");
const userPoolId = process.env.USER_POOL_ID;
if (!userPoolId) throw new Error("USER_POOL_ID is not set");

export const handler = createHandler(new Service(new DynamoStore(tableName), new CognitoIdentity(userPoolId)));
