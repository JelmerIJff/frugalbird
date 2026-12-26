<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/banner-dark.png">
  <img alt="Daelder: bookkeeping for Dutch businesses. Self-hosted, with an MCP server." src="docs/images/banner-light.png">
</picture>

# Daelder

[![CI](https://github.com/JelmerIJff/daelder/actions/workflows/ci.yml/badge.svg)](https://github.com/JelmerIJff/daelder/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-1b2833)](LICENSE)

Self-hosted double-entry bookkeeping for Dutch businesses, with an MCP server so an AI assistant can work in the
same books. It works for the *eenmanszaak* and the *bv* (also as a holding); the vof and other legal forms will follow.

Daelder was called Frugalbird until version 0.1.0. Already installed it? [Your installation keeps working](#installed-as-frugalbird).

[Install](#install) · [What it does](#what-it-does) · [Your data](#your-data) · [Develop](#develop)

> **Nederlands:** Daelder is een boekhoudapp voor Nederlandse bedrijven met btw-aangifte per kwartaal, nu voor de
> eenmanszaak en de bv (ook als holding); de vof en andere rechtsvormen volgen. Je draait hem zelf, op je eigen
> computer. De app en de boekhoudkundige documentatie zijn in het Nederlands; deze README en de regels voor bijdragen zijn in het Engels.
> Beginnen: [docs/deploy.md](docs/deploy.md). Waarom iets zo geboekt wordt, met bron:
> [docs/beslissingen.md](docs/beslissingen.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/dashboard-dark.png">
  <img alt="The dashboard: the VAT to pay this quarter, bank transactions to process, open invoices and the VAT return in short" src="docs/images/dashboard-light.png">
</picture>

## What it does

- **Sales**: contacts, products, invoices with gapless numbering per administration, credit notes, PDF.
- **Purchases**: upload a PDF or photo; a language model proposes supplier, date, amounts and VAT. You confirm.
- **Bank**: import CAMT.053 and ING CSV files. Importing the same file twice adds nothing. Matching suggestions and
  booking rules, always confirmed by you.
- **Reports**: VAT return per box (*rubriek*) with drill-down, profit and loss, balance sheet, trial balance, open items.
- **Closing**: VAT quarters and financial years are locked in the database, not only in the interface. For a *bv*, a draft
  that divides the result over reserves and dividend after the shareholders' decision.
- **Moving in and out**: import a Moneybird audit file (XAF 3.2 or 4.0), export every table as CSV, all documents
  as a zip, and an audit file (XAF 4.0) per financial year.
- **Access for others**: invite your bookkeeper with a link, to do everything, to prepare drafts or only to look. Change or
  take back the access at any time, and see who did what.
- **MCP server**: the same use cases as the interface, over OAuth, for Claude or another MCP client. Closing periods,
  making manual entries final and importing an audit file are deliberately left out.

**Bank transactions, processed with a few keys.** Pick a suggestion with a number, press Enter, on to the next one.

![Processing bank transactions: the selected row is marked and opens with two suggested purchase invoices](docs/images/bank.png)

| Invoices | VAT return |
|---|---|
| ![A draft sales invoice with one line and the total](docs/images/invoice.png) | ![The VAT return of a quarter, per box](docs/images/vat.png) |

<details>
<summary><b>On a phone</b></summary>
<br>
<p>
  <img alt="The dashboard on a phone" src="docs/images/phone-dashboard.png" width="250">
  <img alt="The list of bank transactions on a phone" src="docs/images/phone-bank.png" width="250">
  <img alt="Booking one transaction on a phone" src="docs/images/phone-booking.png" width="250">
</p>
</details>

The names and amounts in the pictures are invented.

Not supported: filing the VAT return, bank connections (PSD2), the small businesses scheme (KOR), quotes, recurring
invoices and payroll. [SPEC.md](SPEC.md) has the full scope (Dutch).

## Status and disclaimer

Built for the author's own administration and used on one computer. It is not certified accounting software and gives no tax
advice. You remain responsible for your own books and VAT returns: compare the figures with your current software or
your accountant before you rely on them. The software comes without any warranty, see [LICENSE](LICENSE).

Daelder is not affiliated with or endorsed by Moneybird, ING or the Belastingdienst.

## Install

You need Docker with Compose, on Linux, macOS or Windows (WSL 2). There are images for amd64 and arm64.

```bash
curl -fsSL https://raw.githubusercontent.com/JelmerIJff/daelder/main/install.sh | sh
```

This makes a folder `daelder`, asks for your e-mail address and name, generates the passwords and starts the app. The
app never sends mail: the address only identifies your account. You can [read the script](install.sh) first; it also lists
the settings, such as another port. Running it again overwrites nothing.

Open the link that it prints and register a passkey. The app runs on http://localhost:3100 and asks for your company
details and the start date of your books the first time.

<details>
<summary><b>Install by hand</b></summary>
<br>

**1. Make a folder and get the Compose file.**

```bash
mkdir -p daelder/backups && cd daelder
curl -fsSLO https://raw.githubusercontent.com/JelmerIJff/daelder/main/deploy/docker-compose.yml
```

**2. Generate the passwords and start.** The first command never overwrites an existing `.env`.

```bash
[ -s .env ] || docker run --rm ghcr.io/jelmerijff/daelder init > .env
docker compose up -d
```

**3. Create your user** and open the link that this prints.

```bash
docker compose exec app daelder create-user --email you@example.com --name "Your Name"
```

</details>

Run these in the folder `daelder`:

| To | Run |
|---|---|
| Update | `docker compose pull && docker compose up -d` |
| Stay on one version | Set `DAELDER_VERSION=0.4.0` in `.env` |
| Make a backup now | `docker compose exec backup daelder backup` |
| Read receipts automatically | Set `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` in `.env`, then `docker compose up -d` |
| Connect Claude Code | `claude mcp add --transport http daelder http://localhost:3100/mcp` |

A backup is written to `backups/` at every start and once a day. Copy that folder **and `.env`** to another disk. Never run
`docker compose down -v`: `-v` deletes your books.

<a id="installed-as-frugalbird"></a>
**Installed as Frugalbird?** Keep your folder, `docker-compose.yml` and `.env` as they are. Update with
`docker compose pull && docker compose up -d`, as before; the command `frugalbird` still works too. Do not replace your
Compose file by the new one: that one belongs to a new, empty database.

**Other devices.** The app listens on `127.0.0.1` only, and passkeys work on `localhost` or over HTTPS, not on
`http://192.168.x.x`. From version 0.3.0 you can run it on your own domain: point the domain to your server, open ports 80 and 443,
and install with `curl ... | DAELDER_DOMAIN=books.example.com sh`. That adds Caddy with an automatic certificate. Do you have a reverse proxy
already? Use `DAELDER_URL=https://books.example.com` instead, and set `TRUSTED_PROXIES`. Read
[what you must do yourself](docs/deploy.md#wat-je-zelf-moet-doen) (Dutch) and [SECURITY.md](SECURITY.md) first: nobody outside this project has
audited the app. For yourself alone, a VPN is safer than a public address.

[docs/deploy.md](docs/deploy.md) (Dutch) covers restoring, reopening a period, building the image yourself and all settings.

## Develop

You need Node 24 or newer, pnpm 10 and Docker.

```bash
cp .env.example .env
pnpm install
docker compose up -d
pnpm db:bootstrap && pnpm db:migrate && pnpm db:seed
pnpm create-user --email you@example.test --name "Dev"
pnpm dev
```

Open the link from `create-user` once the server runs on http://localhost:3000. Tests, conventions and how to send a
change are in [CONTRIBUTING.md](CONTRIBUTING.md).

## How it is built

Next.js, TypeScript, PostgreSQL 18 with Drizzle, Better Auth and the MCP TypeScript SDK.

| Path | Contents |
|---|---|
| `src/core` | Bookkeeping logic and parsers: pure functions, no framework or database |
| `src/services` | Use cases, shared by the interface and the MCP tools |
| `src/mcp` | MCP server and tools |
| `src/db` | Schema, migrations, row-level security |
| `src/app`, `src/components` | Interface |

Three rules carry the design: money is integer cents, every booking is a balanced journal entry that reports are derived
from, and the database itself refuses changes to final documents, closed periods and other administrations.

[PLAN.md](PLAN.md) holds the data model and build log (Dutch). The project was built with Claude Code; `CLAUDE.md` and
`.claude/agents` hold the instructions it works with.

## Your data

- Everything is stored in your own database and a local folder (or S3-compatible storage). There is no telemetry in
  Daelder itself; `NEXT_TELEMETRY_DISABLED=1` is set in the Docker image.
- **Receipts leave your computer when you set an API key.** With `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`, each uploaded
  purchase document is sent to that provider for extraction. Without a key you fill in the fields yourself.
- An MCP client you connect can read your books and passes what it reads to its model provider.
- Backups are not encrypted.

## License

[GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`). If you let others use a modified version over a
network, you must offer them its source code.
