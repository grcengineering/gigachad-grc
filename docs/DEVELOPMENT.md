# GigaChad GRC - Development Guide

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Quick Start](#quick-start)
3. [Project Structure](#project-structure)
4. [Local Development](#local-development)
5. [Frontend Development](#frontend-development)
6. [Backend Development](#backend-development)
7. [Database Management](#database-management)
8. [Testing](#testing)
9. [Debugging](#debugging)
10. [Code Style](#code-style)
11. [Git Workflow](#git-workflow)

---

## Prerequisites

### Required Software

For the app alone, follow [Quick start](QUICK_START.md) (Docker, Git, Bash
and OpenSSL; no host Node.js). For workspace development, use `.nvmrc` and
the same Node version as PR validation. The root engine range is `>=22.22.3 <23`.

| Software       | Version | Purpose                           |
| -------------- | ------- | --------------------------------- |
| Node.js        | 22.22.3 | Runtime for services and frontend |
| npm            | 10.x    | Package management                |
| Docker         | 24.x+   | Container runtime                 |
| Docker Compose | 2.x     | Container orchestration           |
| Git            | 2.x     | Version control                   |

### Optional but Recommended

| Software          | Purpose                         |
| ----------------- | ------------------------------- |
| VS Code           | IDE with recommended extensions |
| Postman/Insomnia  | API testing                     |
| TablePlus/DBeaver | Database GUI                    |
| Redis Commander   | Redis GUI                       |

### VS Code Extensions

```json
{
  "recommendations": [
    "dbaeumer.vscode-eslint",
    "esbenp.prettier-vscode",
    "prisma.prisma",
    "bradlc.vscode-tailwindcss",
    "ms-azuretools.vscode-docker",
    "eamodio.gitlens",
    "streetsidesoftware.code-spell-checker"
  ]
}
```

---

## Quick Start

### 1. Select the QA branch

The gateway, employee reads and regression changes below are on
`fix/platform-interfaces-qa`. A checkout of `main` alone is not equivalent.

```bash
git clone --branch fix/platform-interfaces-qa https://github.com/grcengineering/gigachad-grc.git
cd gigachad-grc
git branch --show-current
```

For an existing clone, see [switching branches](../GETTING_STARTED.md#2-clone-and-start).
Run the following commands from the repository root unless indicated otherwise.

### 2. Install workspaces for source development

Use one root install and the committed `package-lock.json`. Do not install
dependencies separately under `frontend` or `services/*`. No `NODE_PATH`
override is needed. If you use nvm, run `nvm install` and `nvm use` first.

```bash
node --version
npm --version
npm ci --ignore-scripts
```

For frontend-only work or the [synthetic smoke test](#synthetic-mcp-smoke-test),
the install is enough. Before compiling or testing the six application APIs:

```bash
npm run db:generate
npm run build --workspace @gigachad-grc/shared
```

`.npmrc` disables lifecycle scripts. `db:generate` explicitly generates the
Prisma client from the shared schema; it does not migrate a database. The
shared workspace exports its compiled `dist` files. To also install the
checked-in Git hooks, use `npm run setup` in place of `npm run db:generate`;
the shared build is still required.

### 3. Start the application when needed

For the complete local stack (including the frontend):

```bash
./start.sh
./start.sh status
curl -fsS http://localhost:3001/health
```

`start.sh` creates missing `.env` credentials and a local TLS certificate.
It preserves an existing `.env`; do not copy placeholders over it. The Controls
entrypoint applies the committed migrations for `services/shared/prisma/schema.prisma`
and then the BC/DR SQL. Do not migrate per service or run `prisma:push` as
part of startup. Neither pilot requires a new migration.

Use [Getting started](../GETTING_STARTED.md) for optional demo data. The
default stack does not start `grc-mcp-gateway` or enable employee reads.

### 4. Access Application

| Service                               | URL                    | Credentials                   |
| ------------------------------------- | ---------------------- | ----------------------------- |
| Application (Docker flow)             | https://localhost      | Dev Login                     |
| Vite (after stopping Docker frontend) | http://localhost:3000  | Dev Login in development mode |
| Traefik Dashboard                     | Disabled by default    | Requires explicit local flags |
| Keycloak Admin                        | https://auth.localhost | Values in `.env`              |
| RustFS Console                        | http://localhost:9001  | Values in `.env`              |
| PostgreSQL                            | localhost:5433         | Values in `.env`              |
| Redis                                 | localhost:6380         | Value in `.env`               |

---

## Project Structure

```
gigachad-grc/
├── auth/                      # Keycloak configuration
│   └── realm-export.json      # Realm export file
│
├── database/                  # Database initialization
│   └── init/                  # SQL init scripts
│       ├── 01-init.sql
│       ├── 02-soft-delete-migration.sql
│       ├── 03-database-enums.sql
│       └── 04-junction-tables.sql
│
├── deploy/                    # Deployment files
│   ├── prisma-migrate-safe.sh # Committed migration wrapper
│   ├── preflight-check.sh    # Pre-deployment checks
│   ├── db-migrate.sh         # Database migration script
│   ├── backup.sh             # Backup script
│   ├── restore.sh            # Restore script
│   └── monitoring/           # Monitoring configuration
│       ├── prometheus.yml
│       ├── alerts.yml
│       └── docker-compose.monitoring.yml
│
├── docs/                      # Documentation
│   ├── ARCHITECTURE.md
│   ├── API.md
│   ├── ENV_CONFIGURATION.md
│   ├── DEPLOYMENT.md
│   └── DEVELOPMENT.md
│
├── frontend/                  # React frontend
│   ├── src/
│   │   ├── components/       # React components
│   │   ├── pages/           # Page components
│   │   ├── contexts/        # React contexts
│   │   ├── hooks/           # Custom hooks
│   │   ├── lib/             # Utilities
│   │   └── App.tsx          # Main app
│   ├── public/              # Static assets
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   ├── tsconfig.json
│   └── vite.config.ts
│
├── gateway/                   # API Gateway
│   └── traefik.yml           # Traefik configuration
│
├── scripts/                   # Utility scripts
│   └── validate-docs.mjs     # Operational documentation checks
│
├── services/                  # Backend microservices
│   ├── shared/               # Shared libraries
│   │   ├── prisma/           # Shared schema.prisma and migrations/
│   │   └── src/
│   │       ├── auth/         # Auth utilities
│   │       ├── cache/        # Caching
│   │       ├── filters/      # Exception filters
│   │       ├── health/       # Health checks
│   │       └── middleware/   # Middleware
│   │
│   ├── controls/             # Controls service
│   │   ├── src/
│   │   │   ├── controls/    # Controls module
│   │   │   ├── evidence/    # Evidence module
│   │   │   ├── assets/      # Assets module
│   │   │   └── main.ts
│   │   ├── Dockerfile
│   │   └── package.json
│   │
│   ├── frameworks/           # Frameworks service
│   ├── policies/             # Policies service
│   ├── tprm/                 # TPRM service
│   ├── trust/                # Trust service
│   ├── audit/                # Audit service, including employee reads
│   └── grc-mcp-gateway/      # Standalone synthetic sandbox, not in Compose
│
├── terraform/                 # Infrastructure as Code
│   └── modules/              # Terraform modules
│
├── docker-compose.yml         # Development compose
├── docker-compose.dev.yml     # Dev overrides
├── docker-compose.prod.yml    # Production compose
├── package.json               # Root package.json
└── README.md
```

---

## Local Development

### Run Vite against Docker APIs

After `./start.sh`, keep the six APIs running and free port 3000. Otherwise
the Docker frontend already owns it and Vite may silently choose another port.

```bash
docker compose stop frontend
VITE_ENABLE_DEV_STUBS=false npm run dev --workspace @gigachad-grc/frontend -- --strictPort
```

Open `http://localhost:3000` for Vite HMR. Leave `VITE_API_URL` empty so
`frontend/vite.config.ts` proxies requests to the local APIs. For example,
`/api/audit-requests` goes to Audit on 3007 and `/api/mcp` to Controls on 3001. Use `frontend/.env.local` for Vite overrides; set `VITE_ENABLE_DEV_STUBS=true`
only for isolated UI work, never for API or persistence checks. Stop Vite
before `docker compose start frontend` to restore the HTTPS app.

### Run a service on the host

Run the workspace setup first. The root `.env` is not automatically loaded
by host workspace scripts. For Audit, export the host `DATABASE_URL` generated
by `start.sh` (port 5433, not `postgres:5432`) in the service terminal. For
services using Redis, the host port is 6380. With Vite running, switch Audit
from Docker to Nest watch mode:

```bash
docker compose stop audit
NODE_ENV=development npm run start:dev --workspace @gigachad-grc/audit
```

Vite targets port 3007 directly. Traefik and Docker nginx still target the
container, not the host process. Stop the watcher and run `docker compose start audit`
to switch back. Use `npm run watch --workspace @gigachad-grc/shared` in
another terminal when editing shared code.

### Synthetic MCP smoke test

```bash
npm test --workspace @gigachad-grc/grc-mcp-gateway
```

This builds TypeScript and runs `node --test`, not Jest. The SDK test uses
ephemeral signing keys and temporary loopback listeners. It calls
`list_my_audit_requests` at `/mcp` and checks `REQ-001` versus `REQ-002` for
two synthetic identities. No Compose, Prisma, shared build, live issuer or
vendor account is required. Do not pass `--runInBand` or set sandbox flags
for this test.

The standalone CLI exits without listening by default. Only an explicitly
configured development/test sandbox (`GRC_MCP_SYNTHETIC=true` plus the
[issuer and fixture settings](../services/grc-mcp-gateway/README.md)) binds
`127.0.0.1:3100`. Do not expose it publicly. It cannot read Audit, access
the platform database or manage local stdio servers through `/api/mcp`.
The Slack DM adapter has no live route or delivery.

### Employee audit reads

Use a nonproduction tenant with real first-party authentication. This is
a separate web → Audit → PostgreSQL path. No gateway token, API key, Dev
Login, development header or external auditor session authorizes it.

1. Enable `audit` in the active organization's `settings.enabledModules`.
   Set `GRC_EMPLOYEE_READS_ENABLED=true` and `GRC_EMPLOYEE_READS_ORGS` to
   an explicit comma-separated list of organization UUIDs on the Audit
   process. Without the flag the endpoint returns 404. Set a strong shared
   `GRC_EMPLOYEE_READS_CURSOR_SECRET` across replicas for stable pagination.
2. Configure Keycloak to issue an unexpired RS256 access token with
   `typ=Bearer`, `organization_id`, `azp=grc-frontend` (or Audit's
   `GRC_EMPLOYEE_WEB_CLIENT_ID`) and `aud` including `grc-services`. The
   issuer must match Audit's `${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}`. Map the
   subject to an active local employee with an assigned internal, non-portal
   evidence request.
3. Build the frontend for the test environment with the matching Keycloak
   settings and Dev Login off. For example, after configuring `VITE_KEYCLOAK_URL`,
   `VITE_KEYCLOAK_REALM` and `VITE_KEYCLOAK_CLIENT_ID`:

   ```bash
   VITE_ENABLE_DEV_AUTH=false VITE_GRC_EMPLOYEE_READS_ENABLED=true npm run build --workspace @gigachad-grc/frontend
   ```

   Serve `frontend/dist` behind the test environment's API routing.
   The Vite dev server selects dev auth, and the stock Compose file and
   frontend Dockerfile do not pass the pilot switches through. Editing only
   the root `.env` or setting a runtime variable on nginx is insufficient.

4. Sign in through Keycloak and open **Audit → My Audit Requests**. For a
   workspace use its card link, `/my/audit-requests?workspace=<id>`. The UI
   sends `X-Workspace-Id` to `GET /api/audit-requests/self` and
   `GET /api/audit-requests/self/:id`. Audit checks membership and assignment
   on each read. Omitting the header is only for legacy organization-wide
   requests in single-workspace mode with no active workspaces.

Neither pilot submits evidence. The Controls eligibility policy is tested
separately; the detail view does not resolve controls or list eligible files.
See the [platform design](architecture/platform-interfaces/README.md) and
[operations guide](architecture/platform-interfaces/operations.md) for scope
and rollout checks.

---

## Frontend Development

### Stack

- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite 8
- **Styling**: TailwindCSS
- **State**: TanStack Query (React Query)
- **Routing**: React Router v7
- **UI Components**: Headless UI

### Commands

```bash
npm run build:typecheck --workspace @gigachad-grc/frontend
npm run lint --workspace @gigachad-grc/frontend
npm run build --workspace @gigachad-grc/frontend
npm run preview --workspace @gigachad-grc/frontend
```

Preview serves the built assets, not the development API proxy.

### Adding a New Page

1. Create page component in `src/pages/`:

```tsx
// src/pages/NewFeature.tsx
import { useQuery } from '@tanstack/react-query';
import { featureApi } from '@/lib/api';

export default function NewFeature() {
  const { data, isLoading } = useQuery({
    queryKey: ['features'],
    queryFn: () => featureApi.list(),
  });

  if (isLoading) return <SkeletonGrid />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">New Feature</h1>
      {/* Content */}
    </div>
  );
}
```

2. Follow the lazy-loaded page pattern in `src/App.tsx`. Declare the import
   at module scope and add the route inside the existing route tree:

```tsx
const NewFeature = lazy(() => import('./pages/NewFeature'));

// Inside the route tree:
<Route path="new-feature" element={<NewFeature />} />;
```

3. Add navigation in `src/components/Layout.tsx`:

```tsx
{ name: 'New Feature', href: '/new-feature', icon: FeatureIcon }
```

### Component Guidelines

```tsx
// Use named exports for components
export function MyComponent() {}

// Use default export for pages
export default function MyPage() {}

// Use proper TypeScript types
interface MyComponentProps {
  title: string;
  onAction?: () => void;
}

// Use composition over inheritance
<Card>
  <Card.Header>Title</Card.Header>
  <Card.Body>Content</Card.Body>
</Card>;
```

---

## Backend Development

### Stack

- **Framework**: NestJS 11
- **ORM**: Prisma
- **Validation**: class-validator
- **Documentation**: Swagger/OpenAPI

### Service Structure

```
services/controls/
├── src/
│   ├── main.ts              # Bootstrap
│   ├── app.module.ts        # Root module
│   │
│   ├── controls/            # Feature module
│   │   ├── controls.module.ts
│   │   ├── controls.controller.ts
│   │   ├── controls.service.ts
│   │   └── dto/
│   │       └── control.dto.ts
│   │
│   └── prisma/
│       └── prisma.module.ts
│
├── package.json
├── tsconfig.json
└── Dockerfile
```

### Creating a New Module

```bash
npm exec --workspace @gigachad-grc/controls -- nest g module features/new-feature
npm exec --workspace @gigachad-grc/controls -- nest g controller features/new-feature
npm exec --workspace @gigachad-grc/controls -- nest g service features/new-feature
```

### DTO Validation

```typescript
// src/new-feature/dto/create-new-feature.dto.ts
import { IsString, IsNotEmpty, IsOptional, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateNewFeatureDto {
  @ApiProperty({ description: 'Feature title' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiProperty({ description: 'Feature description', required: false })
  @IsString()
  @IsOptional()
  @MaxLength(5000)
  description?: string;
}
```

### Service Pattern

```typescript
// src/new-feature/new-feature.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NewFeatureService {
  constructor(private prisma: PrismaService) {}

  async findAll(params: { skip?: number; take?: number }) {
    return this.prisma.newFeature.findMany({
      skip: params.skip,
      take: params.take,
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const feature = await this.prisma.newFeature.findFirst({
      where: { id, deletedAt: null },
    });

    if (!feature) {
      throw new NotFoundException(`Feature ${id} not found`);
    }

    return feature;
  }

  async create(data: CreateNewFeatureDto, userId: string) {
    return this.prisma.newFeature.create({
      data: {
        ...data,
        createdBy: userId,
      },
    });
  }
}
```

---

## Database Management

### Prisma Commands

For database access, explicitly set `DATABASE_URL` in your shell and check
the target before using Studio or pushing a schema. Generation alone does
not apply schema changes.

```bash
# Generate the client from the shared schema
npm run db:generate

# Only for a separate disposable database, not the migrated Compose stack
npm --workspace @gigachad-grc/controls run prisma:push

# Open Prisma Studio with the shared schema
npx prisma studio --schema=services/shared/prisma/schema.prisma
```

### Schema Changes

1. Modify `services/shared/prisma/schema.prisma`.
2. Review the schema diff for destructive changes.
3. Run `npm run db:generate`.
4. Synchronize only a disposable development database with the controls workspace command above.
5. Create and verify a forward-only migration under `services/shared/prisma/migrations/`.
6. Run `scripts/verify-database-hardening.sh` before proposing a production change.

The Docker flow uses the controls-owned committed migration chain. `prisma db push`
remains a disposable local-development convenience only.

### Common Patterns

```prisma
// Soft delete
model Control {
  id        String    @id @default(uuid())
  deletedAt DateTime?
  deletedBy String?

  @@index([deletedAt])
}

// Audit fields
model Policy {
  createdAt DateTime @default(now())
  createdBy String
  updatedAt DateTime @updatedAt
  updatedBy String?
}

// Relations
model Evidence {
  control   Control @relation(fields: [controlId], references: [id])
  controlId String
}
```

---

## Testing

After [workspace setup](#2-install-workspaces-for-source-development),
`npm test` at the root runs each workspace's `test` script where present.
It does not start Docker, run Playwright or invoke the optional PostgreSQL
test. Use workspace selectors for a focused run; runner flags differ.

### Frontend Testing

```bash
npm test --workspace @gigachad-grc/frontend
npm test --workspace @gigachad-grc/frontend -- MyAuditRequests
npm run test:watch --workspace @gigachad-grc/frontend
node --test tests/routing-config.test.mjs tests/framework-routing-config.test.mjs
```

Frontend unit tests use Vitest. The last command checks routing configuration
with Node's test runner, without starting services.

### Backend Testing

All six application APIs use Jest. Use `npm test --workspace <name> -- --runInBand`
for a serial run. Frameworks lacks the `test:ci`, `test:watch` and `test:cov`
shortcuts. Shared runs a selected suite. The [gateway](#synthetic-mcp-smoke-test)
uses a separate build and Node test command in the PR matrix.

```bash
npm test --workspace @gigachad-grc/shared
npm run build --workspace @gigachad-grc/audit
npm run test:ci --workspace @gigachad-grc/audit
npm test --workspace @gigachad-grc/controls -- --runInBand audit-eligibility
npm test --workspace @gigachad-grc/grc-mcp-gateway
```

For the additional QA fixes, cover demo import/reset, risk ID allocation,
runbook reordering, policy deletion and retention, and local MCP process
restarts:

```bash
npm test --workspace @gigachad-grc/controls -- --runInBand seed.service risk.service runbooks retention.service mcp-client.service
npm test --workspace @gigachad-grc/policies -- --runInBand policies.service policies.controller
```

**Optional PostgreSQL isolation test:** After building Audit, use an empty,
disposable PostgreSQL 16 database named `grc_employee_test` on `127.0.0.1`
initialized with the shared Prisma schema. Explicitly export
`GRC_AUDIT_TEST_DATABASE_URL` with its `postgresql://` URL, then run:

```bash
node --test services/audit/test/self-requests.postgres.test.mjs
```

This test rolls back its fixtures and skips without the explicit URL. It
does not fall back to `DATABASE_URL`.

### Browser regression

Use [Vite against Docker APIs](#run-vite-against-docker-apis) with stubs off
and a disposable demo organization. Follow the [QA checklist](QA_TESTING_CHECKLIST.md)
for load → reset → reload **before** running tests that modify fixtures.
Run the two Playwright commands sequentially; they share one demo account.

```bash
npx playwright install chromium firefox webkit
npx playwright test --project=chromium --grep-invert 'clean stack release gate' --workers=2
npx playwright test --config=playwright.compat.config.ts
```

Set `PLAYWRIGHT_BASE_URL` if Vite is not on `http://localhost:3000`. The
compatibility suite runs selected specs on Firefox and WebKit. Use the
`tests/functional.ts` fixture for functional specs: it spaces out page
creation and fails on HTTP 429. The clean-stack gate uses a separate
deployment and config. Dev Login browser runs do not verify the employee
Keycloak flow.

### Test Patterns

```typescript
// Unit test
describe('ControlsService', () => {
  let service: ControlsService;
  let prisma: PrismaService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [ControlsService, { provide: PrismaService, useValue: mockPrismaService }],
    }).compile();

    service = module.get<ControlsService>(ControlsService);
  });

  it('should create a control', async () => {
    const result = await service.create(mockData, 'user-id');
    expect(result.title).toBe(mockData.title);
  });
});
```

---

## Debugging

### VS Code Launch Configuration

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Debug Controls Service",
      "type": "node",
      "request": "attach",
      "port": 9229,
      "restart": true,
      "sourceMaps": true
    },
    {
      "name": "Debug Frontend",
      "type": "chrome",
      "request": "launch",
      "url": "http://localhost:3000",
      "webRoot": "${workspaceFolder}/frontend/src"
    }
  ]
}
```

### Enable Debug Mode

```bash
# With the host environment configured and Docker Controls stopped
npm run start:debug --workspace @gigachad-grc/controls
```

### Logging

```typescript
import { Logger } from '@nestjs/common';

@Injectable()
export class MyService {
  private readonly logger = new Logger(MyService.name);

  async process() {
    this.logger.debug('Processing started');
    this.logger.log('Processing complete');
    this.logger.warn('Unexpected condition');
    this.logger.error('Operation failed', error.stack);
  }
}
```

### Database Queries

```typescript
// Enable query logging only for local debugging.
const prisma = new PrismaClient({
  log: ['query', 'info', 'warn', 'error'],
});
```

---

## Code Style

### ESLint Configuration

Root `npm run lint` uses ESLint 9 and `eslint.config.mjs`. The frontend
workspace uses ESLint 8 with `frontend/.eslintrc.cjs`; run its own `lint`
script. Check service scripts before running them: Controls and Frameworks
lint with `--fix`.

### Prettier Configuration

```json
{
  "semi": true,
  "trailingComma": "es5",
  "singleQuote": true,
  "printWidth": 100,
  "tabWidth": 2
}
```

### Naming Conventions

| Item             | Convention         | Example           |
| ---------------- | ------------------ | ----------------- |
| Components       | PascalCase         | `ControlCard.tsx` |
| Hooks            | camelCase with use | `useControls.ts`  |
| Utils            | camelCase          | `formatDate.ts`   |
| Constants        | UPPER_SNAKE_CASE   | `MAX_FILE_SIZE`   |
| Types/Interfaces | PascalCase         | `ControlData`     |
| Database tables  | snake_case         | `audit_logs`      |

---

## Git Workflow

### Branch Strategy

Base follow-up work for this QA revision on `fix/platform-interfaces-qa`.
To inspect the branch delta against the same repository's `main`, use
`git diff --stat origin/main...HEAD` (adjust the remote name as needed).

### Commit Messages

Follow Conventional Commits:

```
type(scope): description

[optional body]

[optional footer]
```

Types:

- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation
- `style`: Formatting
- `refactor`: Code restructuring
- `test`: Adding tests
- `chore`: Maintenance

Examples:

```
feat(controls): add bulk import functionality
fix(evidence): resolve file upload timeout
docs(api): update authentication docs
refactor(risks): extract calculation service
```

### Pull Request Process

1. Create a feature branch from the intended base
2. Make changes and commit
3. Push branch and create PR
4. Request review
5. Address feedback
6. Squash and merge

### Pre-commit Hooks

Husky and lint-staged are already root dependencies. Run `npm run prepare`
after installation if you did not use `npm run setup`. The existing
`.husky/pre-commit` runs lint-staged and additional checks.

---

## Troubleshooting

### Common Issues

- **Port in use:** Check `docker compose ps` and `lsof -i :3000`. Stop the
  corresponding container before starting the host process.
- **Docker startup:** Check `./start.sh status` and `./start.sh logs`. Keep
  existing volumes and credentials together; `./start.sh reset` deletes both.
- **Missing Prisma client or shared imports:** Verify Node and npm versions,
  rerun `npm ci --ignore-scripts` at the root if needed, then `npm run db:generate`
  and `npm run build --workspace @gigachad-grc/shared`. Keep the lockfile.

### Getting Help

- Check existing issues in GitHub
- Review documentation
- Ask in team Slack channel
- Create detailed bug report with:
  - Steps to reproduce
  - Expected behavior
  - Actual behavior
  - Environment details
  - Error logs
