# OrbitClear

[Open OrbitClear](https://orbitclear-phi.vercel.app) · [View contract](https://stellar.expert/explorer/testnet/contract/CA6ZTEQJ66EB5SVLJMY4UZ642MLRODJIWCNGYUQCU55HXGFERSKAG5BX) · [Project on DoraHacks](https://dorahacks.io/build/56107)

![OrbitClear. Work first. Wallet on payday.](docs/cover.png)

A client can commission a batch of independent assignments, fund them in XLM and recover one missed assignment without interrupting the rest. A first-time worker can claim and deliver work without a deposit or an existing funded Stellar account. Auditors can check the payment and refund trail independently.

OrbitClear runs on **Stellar Testnet**. It starts with an empty workspace and uses live network transactions. Test XLM has no monetary value. The English interface also supports Simplified Chinese, Traditional Chinese, French, German, Japanese, Russian, Korean, Italian, Spanish, Arabic with right-to-left layout, and Portuguese.

## How to run

Use Node.js 22.12+ with npm. The app connects to an existing contract, so Rust and a personal wallet are optional.

```sh
git clone https://github.com/xkoo115/orbitclear.git && cd orbitclear
cp .env.example .env
npm ci && npm run dev
```

Open [localhost:3000](http://localhost:3000). A local server without ORBIT_SESSION_KEY generates a private key in .orbit/ on first use. Retain it between restarts. For Vercel, use the Next.js preset and configure ORBIT_SESSION_KEY as a sensitive server variable before deploying. Generate an independent value with `openssl rand -hex 32`. Never use a wallet seed or expose the variable to the browser. Keep the same secret across instances and redeployments.

## Working together

1. **Client** · Choose **New batch**. Set a title, delivery instructions, 1–8 tasks, reward, time window and tier. The first batch requests free test XLM for the client from Friendbot. Each new workspace supports 40 tasks. A client can withdraw unclaimed work.
2. **Worker** · The client opens **Invite → Worker** and copies a private link. Open it in a separate browser profile or on another device. The client's browser cannot claim its own job. Each participant keeps their own browser cookie. Claim an open task and submit an HTTPS delivery link before the deadline.
3. **Settlement** · In the client workspace, refresh, inspect the submitted link and choose **Approve and pay**. Check the worker balance and credit after confirmation. One paid job unlocks Tier 1 for that worker in this workspace.
4. **Recovery** · A claim starts the deadline. For a short test choose one minute and leave a claimed task undelivered. Keep a client or worker page open. After expiry the page requests a refund. Reopen the funded task if needed. A timely submission blocks timeout recovery.
5. **Auditor** · Use an auditor invitation in another browser. Open transactions in Stellar Expert. The API excludes delivery links and instructions from this role, and rejects writes. The amount toggle is a display preference. Stellar amounts are public.

Invitations are bearer links valid for 30 days. Only share them with intended participants. Each role can use the link from multiple devices. A new browser cookie creates a separate identity, even with the same worker link. Keep the original browser profile and invitation to resume. Personal accounts are custodial and tied to a one-year HttpOnly cookie. There is no identity recovery if the cookie or server secret is lost.

## Settlement design

```mermaid
flowchart LR
 Client -->|Lock XLM| Open
 Open -->|Claim after tier check| Claimed
 Claimed -->|URL digest before deadline| Submitted
 Claimed -->|Expired claim| Returned
 Open -->|Client withdrawal| Returned
 Returned -->|Refund| Client
 Returned -->|Fund again| Open
 Submitted -->|Commit payout hash| Paying
 Paying -->|Classic fee bump| Worker
 Worker -->|Relayer confirms receipt| Paid
 Paid -->|Reimburse sponsor| Client
 Paid -->|One credit| Tier1
```

- [Soroban escrow](contracts/orbit_escrow/src/lib.rs) transfers native XLM through the Stellar Asset Contract. Contract storage holds task states, deadlines, payout commitments and workspace-scoped credits. Task deadlines are independent of storage TTL.
- [Relayer](lib/ledger.ts) pays a new worker with four Classic operations in one fee-bumped transaction. The sponsor begins reserve sponsorship, creates the account at zero, ends sponsorship with the worker's signature and pays the full reward. Later payouts to an existing account skip creation. The client funds fees and reserve requirements.
- [API](app/api/orbit/route.ts) enforces role grants and matches submissions to the claiming identity. The server derives signing keys and encrypts briefs and delivery links with AES-GCM before storing them on-chain. A URL digest also binds the submitted link. The ledger contains permanent public metadata and encrypted values. Avoid sensitive materials.
- [Workspace](app/page.tsx) reads contract state, uses Horizon balances, decodes successful transactions and links to public receipts. The browser checks for new data periodically. Average settlement is measured from the reservation ledger close to the settlement close. It excludes time spent waiting before reservation.
- Next.js 15, React, TypeScript, Rust, Soroban SDK, Stellar SDK, Tailwind, Lucide and Inter. Built with AI assistance for Stellar Hacks Full Orbit.

## Live Testnet proof

The current contract ID is `CA6ZTEQJ66EB5SVLJMY4UZ642MLRODJIWCNGYUQCU55HXGFERSKAG5BX`. [Deployment receipt](https://stellar.expert/explorer/testnet/tx/a8b4010bc7c3508194d2a1fbe20926cfefe54e1855cf53fa768a3e2152f08e35) · [WASM digest](lib/deployment.json)

| Operation | Result |
| --- | --- |
| [Fund a two-task batch](https://stellar.expert/explorer/testnet/tx/19b732f567a2b370ad93033a32acfa7f12313cd2db817f0eb3aa12c0171826f7) | Two independently claimable rewards of 1.25 XLM |
| [Sponsored first payout](https://stellar.expert/explorer/testnet/tx/3c257e0f0debe100344d1d3ce3500da4abac81afd4e098188ced93eabf8ac5f9) | [Four operations](https://horizon-testnet.stellar.org/transactions/3c257e0f0debe100344d1d3ce3500da4abac81afd4e098188ced93eabf8ac5f9/operations) and 1.25 XLM credited to the new worker |
| [Settlement](https://stellar.expert/explorer/testnet/tx/b737a6e0cfb94e5e5a43af5403f001d4c393f727287e5f8d14128f5313b5e7e9) | One credit, then a [successful Tier 1 claim](https://stellar.expert/explorer/testnet/tx/b8ff08a8ddf0ce23f2fea3275cfcff74c50fac105ef377282db2fba851969914) |
| [Expired task](https://stellar.expert/explorer/testnet/tx/e8a1b0115320d00ef1bd9d575601135aef2e0fe60a59f96e5db5ad434ba3e965) | 12,500,000 stroops returned, checked by balance difference plus fee |

## Verification

- `npm test` checks amounts, delivery input, sponsorship signatures, role grants, encrypted metadata isolation and translation coverage. `npm run build` produces the production bundle.
- `npm run proof` performs read-only verification of the above deployment, payment operations, credit and refund against Horizon.
- `npm run smoke` uses separate cookie jars with a running application. It creates fresh Testnet accounts, submits actual transactions, checks access denial, zero starting balance, payout, duplicate rejection, tier unlock and a 65-second expiry wait. The default URL is http://127.0.0.1:3000. Override with ORBIT_URL. This command spends test XLM only.
- `cargo test --locked --lib --manifest-path contracts/orbit_escrow/Cargo.toml` runs isolated contract tests. Authorization shortcuts in the Rust test harness are excluded from the deployed WASM. The network tests use signed transactions.
- To deploy another instance with Rust 1.91.1, run `rustup target add wasm32v1-none`, then `cargo build --locked --release --target wasm32v1-none --manifest-path contracts/orbit_escrow/Cargo.toml` and `npm run deploy:contract`. This updates lib/deployment.json. Rebuild, run the network tests and update the public receipt references for the new instance.

## Trust and operational limits

Account creation and payment are atomic within the Classic transaction. The two surrounding Soroban calls are separate. The trusted relayer represents users, signs for the client and worker, and attests a successful Classic receipt before issuing credit. A pending payment can be resumed with the same committed hash. A failed envelope or sequence conflict can require manual reconciliation. Neither review disputes nor unresponsive clients are automatically adjudicated.

Browser-triggered refunds resume on return. Unattended operation needs a keeper, durable key recovery, storage renewal, monitoring and abuse controls. Horizon history and Testnet data may expire or reset. This release supports Testnet only. It has no real-money custody, KYC certification or independent security audit.

[MIT license](LICENSE)
