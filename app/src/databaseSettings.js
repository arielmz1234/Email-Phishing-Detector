import { readFileSync } from "node:fs";
import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";

const AWS_CERTIFICATES = new URL("../certs/rds-eu-north-1.pem", import.meta.url);

// On AWS, DATABASE_SECRET says where the password is kept. Locally it isn't set, and the password
// comes from PGPASSWORD.
export function databaseSettings(secretId = process.env.DATABASE_SECRET, aws = new SecretsManagerClient()) {
  if (!secretId) return {};

  return {
    // Encrypts the connection and verifies the database's identity.
    ssl: { ca: readFileSync(AWS_CERTIFICATES, "utf8") },

    // AWS changes the password every week, so every new connection reads it again.
    password: async () => {
      const secret = await aws.send(new GetSecretValueCommand({ SecretId: secretId }));
      return JSON.parse(secret.SecretString).password;
    },
    // Opening a connection takes a call to Secrets Manager, so idle ones stay open for 5 minutes.
    idleTimeoutMillis: 5 * 60 * 1000,
  };
}
