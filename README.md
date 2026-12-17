# Andamio

Andamio is a multi-tenant web application for independent service professionals. It connects customer records, site visits, versioned quotes and project tracking. A professional can revise a proposal while the project continues to show the last agreed amount.

[Software architecture](ARCHITECTURE.md) · [Product roadmap](ROADMAP.md)

## Product workflow

```mermaid
flowchart LR
    C[Customer] --> Q[Quote]
    C --> E[Optional evaluation]
    E --> Q
    Q --> A{Accept current version}
    A -->|First agreement| F[Complete project form]
    F --> P[Project]
    A -->|Revised agreement| U[Update existing link]
    U --> P
    P -->|Revise proposal| Q
```

- **Customers and evaluations.** Manage contact details, addresses and visit notes. Start a quote directly or from an evaluation.
- **Quotes.** Itemize labor and materials, apply an evaluation discount and set a down payment from 0% to 100% (50% by default). Preview the proposal and generate a branded PDF in the browser. The WhatsApp action downloads the PDF and opens a prepared message for manual attachment.
- **History.** Compare versions by total, deposit percentage and commercial status. Open any earlier version in read-only mode, download its PDF or return to the current version.
- **Projects.** Track the customer, agreed amount, dates, notes and status through the project list, detail view and board. The dashboard shows counters and recent activity.

The commercial workflow and project acceptance are implemented. Project accounting, expense tracking and profitability reporting are planned. A quoted down payment specifies the proposed payment terms. Payment collection remains on the roadmap.

## How revisions affect projects

A draft is edited in place. Editing a sent, accepted or rejected quote creates a new draft in the same family. Earlier versions retain their line items, totals and commercial status. The current proposal and the version linked to a project can differ.

Both the board and preview call the same acceptance endpoint. With no project in the family, the API requests project details and leaves the quote unchanged. Submitting the form creates the project and accepts the quote in one transaction. Accepting a later revision changes the link on the existing project, preserving its identity and operational data. Repeating a completed acceptance returns the same project without another write.

MySQL enforces uniqueness on `projects.quote_id` for an individual version. The service coordinates transactions and row locks to enforce one project per family. Multiple existing matches produce a conflict and leave the records intact.

## Dates and times

- **Project dates.** `start_date` and `estimated_end_date` represent calendar days (`YYYY-MM-DD` or `null`).
- **Evaluation appointments.** `GET /api/board/summary` returns `eval_date` as local date and time (`YYYY-MM-DDTHH:mm:ss`, without a UTC suffix or offset). The board displays the scheduled day and time. Direct quotes have no evaluation and return `null`.
- **Audit timestamps.** Fields such as `created_at` represent instants and retain their UTC timestamps in JSON.

## Stack and repository

| Path | Responsibility |
|---|---|
| [andamio-client](andamio-client/) | Angular 17.3, TypeScript 5.4, standalone components, Router, reactive forms, RxJS, Lucide, Google Maps, jsPDF and AutoTable |
| [andamio-server](andamio-server/) | Node.js, Express 5 REST API, mysql2, JWT, bcryptjs, Google Identity and Brevo |
| [database](database/) | MySQL reference schemas and incremental migrations |
| [Deployment workflow](.github/workflows/deploy.yml) | Angular build and GitHub Pages publication |

Email registration uses a verification link. Password login requires a verified account. Google sign-in verifies the identity token and email before the API issues its own JWT. An Angular interceptor attaches the JWT to requests. Protected API routes derive the tenant from the verified session and scope database access accordingly.

## Local development

Use npm, a Node.js runtime compatible with the project (the Pages workflow uses Node 20) and a dedicated MySQL development instance. The integration checks used MySQL 8.0.44.

**Database prerequisite.** Review the [reference schema](database/andamio_schema.sql) and [migration notes](database/migrations/README.md) before provisioning an empty development database. The reference dump contains destructive statements. Never import it over an existing database. Both SQL snapshots already include the quote conditions and deposit columns. Migrations do not run on startup.

**Account setup limitation.** The checked-in SQL snapshots and migrations omit three fields required by [authModel.js](andamio-server/src/models/authModel.js) on `users` — `email_verified`, `verification_token` and `verification_expires`. A fresh database built from these files alone cannot support the full registration and verification flow. Check schema compatibility before testing accounts.

Configure the API through local environment variables. Keep all secrets outside version control.

| Purpose | Variables |
|---|---|
| MySQL | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` |
| TLS when enabled | `DB_SSL`, `DB_SSL_CA_PATH` |
| Authentication and links | `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `FRONTEND_URL` |
| Transactional email | `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `BREVO_FROM_NAME` |

From the repository root, start the API in one terminal after confirming the database target.

```sh
cd andamio-server
npm ci
npm start
```

Start the frontend in a second terminal.

```sh
cd andamio-client
npm ci
npm start -- --configuration development
```

Open [the local app](http://localhost:4200). Development requests target `http://localhost:3000/api`. The server port defaults to 3000. Running the API locally does not determine which database it uses.

## Testing

| Working directory | Command | Coverage |
|---|---|---|
| `andamio-server` | `npm test` | Node test runner. MySQL integration tests skip without `ANDAMIO_TEST_CONFIG`. |
| `andamio-client` | `npm test -- --watch=false` | Angular components and services with Jasmine and Karma. Requires a compatible browser. |
| `andamio-client` | `npm run build -- --configuration production` | Optimized application build |

Run integration tests only on a verified, disposable instance. The [test infrastructure](andamio-server/test/README.md) includes a local six-table fixture that excludes `projects`. Acceptance, calendar date and board appointment tests ran on disposable instances with eight tables. The board tests checked the exact HTTP values in UTC, America/Mexico_City and Asia/Tokyo. Additional lock-order and rollback checks ran temporarily and are not part of the repository. See [validation scope and limitations](ARCHITECTURE.md#validacion) for details.

## Known limits

- Historical PDFs are regenerated from versioned commercial data and current business details. Branding, contact information and general terms can change. Standard PDF fonts have limited glyph coverage.
- The local appointment format applies to the board summary. Other evaluation endpoints retain their existing date handling.
- Tenant-level locking can serialize unrelated operations for the same business. Sustained-load testing and Angular bundle optimization remain open.
- The local checks did not establish exact parity with production.

## License

Personal learning and portfolio project. All rights reserved unless a license file states otherwise.
