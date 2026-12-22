import { readFileSync } from "node:fs";
import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";

const AWS_CERTIFICATES = new URL("../certs/rds-eu-north-1.pem", import.meta.url);

// On AWS, DATABASE_SECRET says where the password is kept. On my computer it isn't set,
// and the password comes from PGPASSWORD.
export function databaseSettings(secretId = process.env.DATABASE_SECRET, aws = new SecretsManagerClient()) {
  if (!secretId) return {};

  return {
    // Encrypts the connection, and proves that the other side really is our database.
    ssl: { ca: readFileSync(AWS_CERTIFICATES, "utf8") },

    // AWS changes the password every week, so it's read again for every new connection.
    password: async () => {
      const secret = await aws.send(new GetSecretValueCommand({ SecretId: secretId }));
      return JSON.parse(secret.SecretString).password;
    },
    // Each new connection asks AWS for the password, so keep quiet ones open for 5 minutes.
    idleTimeoutMillis: 5 * 60 * 1000,
  };
}
