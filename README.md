# CloudSync MVP

CloudSync is a private multi-client document and media library. The repository contains a React web client, a NestJS REST API, Prisma ORM 7, a PostgreSQL schema, and direct private Amazon S3 transfers over HTTPS.

The API is the single contract for web, desktop, and mobile clients. Clients authenticate with a bearer access token, ask the API for an upload or download URL, and transfer file bytes directly to or from S3. The API never proxies file bodies.

## Included

- Email/password login and logout with revocable database-backed sessions
- `ADMIN` and `USER` account roles
- Per-file `READ`, `WRITE`, and `UPDATE` access flags
- New file creation and immutable numbered file versions
- Direct S3 POST and GET transfers using short-lived presigned URLs
- Presigned S3 POST policies with exact file-size and content-type constraints
- S3 VersionId pinning so every application version always downloads the exact stored object version
- Version listing and direct version downloads
- LogBook auditing for authentication, file creation, upload intents, completed uploads, download URL issuance, user provisioning, and permission changes
- React web interface for login, upload, update, download, version history, sharing, user provisioning, and audit review
- PostgreSQL hosted locally on the application server

## Architecture

```text
React Web / Desktop / Mobile
          |
          | HTTPS REST + Bearer token
          v
      NestJS API
       |       |
       |       +---- Prisma 7 ---- Local PostgreSQL
       |
       +---- AWS SDK presigner
                    |
                    | Short-lived HTTPS URL
                    v
               Private S3 bucket
                    ^
                    |
       Direct HTTPS POST / GET from clients
```

PostgreSQL stores identities, sessions, file metadata, file permissions, version metadata, S3 object keys, and audit events. File bytes are stored in S3 only.

Every file version receives a new unpredictable S3 object key. The API returns a presigned S3 POST policy that restricts the uploaded object's content type and exact byte size. A version is not exposed as downloadable until the API verifies the uploaded object with `HeadObject` and stores its S3 `VersionId`. Every download specifies that stored `VersionId`, so a later replay of an unexpired upload form cannot change the bytes served as an already completed application version. S3 Bucket Versioning is required and must stay enabled.

File-level permissions apply to all versions of that file. `READ` controls listing, version history, and download URL creation. `WRITE` is required for the first binary version of a file. `UPDATE` is required to append later versions. The owner starts with all three permissions. The owner or an administrator can change a user's permissions; an administrator can access all files.

## Requirements

- Node.js 22.12 or newer
- npm 10 or newer
- PostgreSQL 15 or newer, installed directly on the server
- An AWS account with an S3 bucket and an IAM identity for the API
- A DNS name and TLS certificate for production HTTPS

## 1. Install PostgreSQL locally

The example below targets Ubuntu Server. Keep PostgreSQL bound to loopback because the API and database run on the same host. Do not expose TCP port 5432 to the internet.

```bash
sudo apt update
sudo apt install -y postgresql postgresql-contrib
sudo systemctl enable --now postgresql
sudo -u postgres psql
```

Run the following SQL in the PostgreSQL prompt. Replace the password with a long random value.

```sql
CREATE USER cloudsync WITH PASSWORD 'replace-with-a-long-random-password';
CREATE DATABASE cloudsync OWNER cloudsync;
\q
```

Check that PostgreSQL is listening locally:

```bash
sudo -u postgres psql -c "SHOW listen_addresses;"
ss -lntp | grep 5432
```

Use `127.0.0.1` in `DATABASE_URL` when the API is on this same machine. If your server's PostgreSQL configuration currently listens on all interfaces, set `listen_addresses = '127.0.0.1'` in `postgresql.conf`, restart PostgreSQL, and ensure the host firewall does not expose port 5432.

## 2. Create and secure the S3 bucket

1. Open the Amazon S3 console and create a general purpose bucket in the AWS Region closest to the application users. The sample environment uses `eu-central-1`.
2. Keep **Block all public access** enabled.
3. Keep Object Ownership set to **Bucket owner enforced** and do not use ACLs.
4. Enable S3 Versioning.
5. Enable default bucket encryption with SSE-S3. SSE-KMS can also be used if the API role is given the appropriate KMS permissions.
6. Do not enable static website hosting and do not add public-read policies.
7. Add the CORS configuration below. Replace the allowed origins with the exact browser origins, without trailing slashes. Keep `http://localhost:5173` only while developing locally; remove it from the production bucket CORS configuration.

Save this as `s3-cors.json` and apply it with the AWS CLI:

```json
[
  {
    "AllowedHeaders": ["Content-Type"],
    "AllowedMethods": ["POST", "GET", "HEAD"],
    "AllowedOrigins": ["https://app.example.com", "http://localhost:5173"],
    "ExposeHeaders": ["ETag", "Content-Length"],
    "MaxAgeSeconds": 300
  }
]
```

```bash
aws s3api put-bucket-cors --bucket YOUR_BUCKET_NAME --cors-configuration file://s3-cors.json
```

### API IAM permissions

Create a dedicated IAM policy for the API. Replace the bucket name and keep the object prefix scoped to `objects/*`. A copy is available at `server/aws/api-iam-policy.example.json`. The bucket policy sample is `server/aws/s3-bucket-policy.example.json`, and the CORS sample is `server/aws/s3-cors.example.json`.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ReadAndWriteCloudSyncObjects",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:GetObjectVersion"],
      "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME/objects/*"
    }
  ]
}
```

The API does not need `s3:DeleteObject`, `s3:DeleteObjectVersion`, or bucket listing permissions. Attach this policy to an IAM role assigned to the application host when possible. For an EC2 deployment, use an instance profile. This is preferred over long-lived access keys. When using an IAM role, leave `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` empty; the AWS SDK uses the default credential provider chain.

For a non-EC2 host, use a dedicated IAM user with programmatic access only if an IAM role or federation is not available. Store its access key in a secret manager or protected environment file, never in the React application or source control.

### Preserve immutable S3 object versions

S3 Bucket Versioning is mandatory for this MVP. The API stores the `VersionId` returned by `HeadObject` for each completed upload and includes that exact `VersionId` in every download request. This means an upload form replay can create another S3 storage version, but it does not change the object version that the application exposes for the completed file version.

Do not grant `s3:DeleteObject` or `s3:DeleteObjectVersion` to the API identity. The API IAM policy example intentionally excludes both actions. A short-lived presigned POST can be replayed until it expires, so a replay may create additional S3 versions and storage cost; the application continues reading the pinned `VersionId`.

For additional retention guarantees against privileged deletion, configure S3 Object Lock on a new bucket and select a retention mode and period that match your legal and operational requirements. Object Lock cannot be enabled retroactively on every existing bucket configuration. Test Object Lock and retention settings in a non-production bucket before using them for business-critical data.

## 3. Configure the application

From the repository root:

```bash
cp server/.env.example server/.env
cp web/.env.example web/.env
```

Edit `server/.env`:

```dotenv
NODE_ENV=production
PORT=3000
API_PREFIX=api
WEB_ORIGIN=https://app.example.com
DATABASE_URL=postgresql://cloudsync:YOUR_DB_PASSWORD@127.0.0.1:5432/cloudsync?schema=public
JWT_SECRET=REPLACE_WITH_AT_LEAST_32_RANDOM_CHARACTERS
AWS_REGION=eu-central-1
AWS_S3_BUCKET=YOUR_BUCKET_NAME
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
S3_UPLOAD_URL_TTL_SECONDS=300
S3_DOWNLOAD_URL_TTL_SECONDS=300
MAX_UPLOAD_BYTES=104857600
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=REPLACE_WITH_A_LONG_UNIQUE_PASSWORD
```

Set `JWT_SECRET` to a cryptographically random secret. Set a unique administrator password. The seed command creates or resets the configured administrator to `ADMIN`; do not rerun it with a temporary password on a live installation.

Edit `web/.env`:

```dotenv
VITE_API_URL=https://app.example.com/api
```

The browser must use the public HTTPS API origin. The S3 bucket CORS `AllowedOrigins` entry must match the web origin exactly.

## 4. Install dependencies and initialize the database

```bash
npm install
npm run db:generate -w server
npm run db:push -w server
npm run db:seed -w server
```

This MVP intentionally contains no migration files. `prisma db push` creates or synchronizes the database schema directly from `server/prisma/schema.prisma`. Review schema changes carefully before running `db push` against a database containing production data because it is a schema synchronization tool, not a migration history system.

## 5. Run locally

```bash
npm run dev
```

The web client starts on `http://localhost:5173` and the API starts on `http://localhost:3000/api`.

Open `http://localhost:5173` and sign in using `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `server/.env`. Use the administrator UI to create user accounts. File owners can share a file with another existing user and set `READ`, `WRITE`, and `UPDATE` permissions.

## 6. Production HTTPS deployment

Build both applications:

```bash
npm run build
```

Start the API from the `server` workspace with a process manager such as systemd or PM2:

```bash
npm run start -w server
```

Serve `web/dist` through Nginx or Caddy. Terminate TLS at the reverse proxy and proxy `/api/` to `http://127.0.0.1:3000/api/`. Do not expose the NestJS port or PostgreSQL port publicly. Configure the `WEB_ORIGIN`, `VITE_API_URL`, and S3 CORS origin to the HTTPS hostname.

A minimal Nginx site configuration for the static web client and API proxy can be adapted as follows:

```nginx
server {
    listen 443 ssl http2;
    server_name app.example.com;

    root /opt/cloudsync/web/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:3000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

Use a valid certificate managed by your TLS provider or Let's Encrypt. Configure the reverse proxy and firewall so the public interface accepts HTTPS only. In production, also configure trusted proxy handling for accurate client IP audit records.

## API contract

All routes below are prefixed with `/api`. Except for `POST /auth/login`, every endpoint requires `Authorization: Bearer <accessToken>`.

| Method | Route | Description | Required permission |
|---|---|---|---|
| POST | `/auth/login` | Create a session and return an access token | Public |
| POST | `/auth/logout` | Revoke the current session | Authenticated |
| POST | `/files` | Create file metadata and owner permissions | Authenticated |
| GET | `/files` | List files visible to the user | READ |
| POST | `/files/:fileId/versions` | Create an upload intent and signed S3 POST policy | WRITE for first version; UPDATE for later versions |
| POST | `/files/:fileId/versions/:version/complete` | Verify S3 object and commit the version | Initiating user or ADMIN; permission rechecked |
| POST | `/files/:fileId/versions/:version/fail` | Mark an unfinished client-reported upload as failed | Initiating user or ADMIN |
| GET | `/files/:fileId/versions` | List completed versions | READ |
| GET | `/files/:fileId/versions/:version/download` | Return a signed S3 GET URL | READ |
| PUT | `/files/:fileId/permissions/:userId` | Set per-file READ/WRITE/UPDATE flags | File owner or ADMIN |
| GET | `/users` | List account identifiers for sharing | Authenticated |
| POST | `/admin/users` | Create a USER or ADMIN account | ADMIN |
| GET | `/admin/audit` | Read the latest 250 LogBook records | ADMIN |

### Upload sequence

1. `POST /files` with `{ "name": "report.pdf" }` to create file metadata.
2. `POST /files/{fileId}/versions` with `{ "mimeType": "application/pdf", "size": 12345 }` to request a signed upload URL.
3. Create a browser `FormData`, append every key/value from `uploadFields`, append the file under the field name `file` last, and `POST` that form directly to `uploadUrl`. Do not send the API bearer token to S3.
4. `POST /files/{fileId}/versions/{version}/complete` so the API verifies the uploaded object and marks the version `READY`.

For a later version, skip the file creation request and call the version-intent endpoint for the existing file. The API requires `UPDATE` permission and checks that the previous version is ready.

### Download sequence

1. `GET /files/{fileId}/versions/{version}/download` with the bearer token.
2. Navigate to or fetch the returned `downloadUrl` before its short expiration time.

The API checks `READ` before signing the URL. The download URL itself is a bearer capability until it expires, so do not log it, share it, or store it.

## Security boundaries and MVP limitations

- The API must only be served over HTTPS in production. S3 presigned URLs are HTTPS URLs.
- S3 must remain private. Browser clients never receive AWS credentials.
- Access tokens are stored in browser localStorage in this MVP. For a hardened public production application, consider an HttpOnly, Secure, SameSite cookie session design, a strict Content Security Policy, and CSRF controls.
- Access tokens expire after eight hours. Users sign in again after expiry; refresh-token rotation is not included in this MVP.
- The current web client uses a single presigned POST upload and is intended for files up to `MAX_UPLOAD_BYTES` (100 MiB by default). The S3 POST policy enforces the exact declared file size and content type. Multipart upload and resumable transfer are not included.
- Application versions use unique S3 keys and pinned S3 `VersionId` values. Keep S3 Versioning enabled and consider Object Lock when storage-level retention against privileged deletion is required.
- Database audit records are append-only through the application API, but a database administrator can still alter the database. For tamper-evident audit retention, export audit events to a separately controlled destination.
- No account self-registration, password reset, antivirus scanning, file preview, sharing invitations, background sync agent, or desktop/mobile binaries are included. Desktop and mobile clients can implement the documented REST contract and use the same signed S3 transfer sequence.
- No Docker, Prisma migration history, or automated test suite is included.

## Notes on Prisma 7

Prisma 7 uses `prisma.config.ts` for CLI datasource configuration, a generated client output directory, and the PostgreSQL driver adapter `@prisma/adapter-pg`. The runtime database connection is passed to the adapter through `DATABASE_URL`.
