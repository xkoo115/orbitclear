# OrbitClear

[Try the live app](https://orbitclear-phi.vercel.app) · [Stellar Testnet contract](https://stellar.expert/explorer/testnet/contract/CCGFFWBSZE7BRI4YFVO7QFRLATCUKXAQEKKO752LUFUNYCQOLMGJP4KL) · [Test evidence](lib/proof.json)

![OrbitClear. A client funds three jobs. A first payout creates a sponsored account, while an expired claim returns its budget.](docs/cover.png)

A translation agency or data-labeling team can split a batch into small jobs without asking a new contributor to buy XLM before earning it. Each job has its own clock. If a worker misses the deadline, only that job's principal returns to the client. A timely delivery stays eligible for review.

## How to run

Use Node.js 22.12+ with npm. No wallet, API token or Rust toolchain is needed for the web app.

```sh
git clone https://github.com/xkoo115/orbitclear.git && cd orbitclear
cp .env.example .env
npm ci && npm run dev
```

Open [localhost:3000](http://localhost:3000). The initial view replays a recorded Testnet workspace at ledger 6,399,018. Opening it makes no transactions. **Load guided demo** creates three new tasks on public Testnet and requests free Friendbot XLM for a fresh client when needed. Use only public sample data. Testnet XLM has no monetary value.

For stable local sessions, set ORBIT_SESSION_KEY privately to a fresh random value of at least 32 characters. For example, generate it with `openssl rand -hex 32`. It is required as a secret on Vercel. A local process uses a temporary random key when unset. Never supply a wallet seed. Sessions use a seven-day HttpOnly cookie. A process restart without a stable secret, cookie loss, or Testnet reset can make a workspace inaccessible.

## A two-minute walkthrough

1. **Client** · Load the guided demo. The contract locks 118 XLM in a single call. The 25 XLM job is in review, the 18 XLM job has a 60-second deadline, and the 75 XLM job requires Tier 1.
2. **Worker** · Check zero balance and Tier 0. The premium job is locked. Switch back to Client, open **Label satellite imagery**, and approve the example delivery. Wait for the three transaction confirmations.
3. **Worker** · Check 25 XLM and Tier 1, then claim **Validate model outputs**. The contract counts one paid job as one credit. Changing to a new temporary identity starts again at zero.
4. **Client** · Leave **Transcribe audio clips** untouched. Keep the page open for automatic reclaim. After ledger time passes the deadline, check the returned 18 XLM or reopen the task. A delayed reviewer cannot reclaim a submitted job.
5. **Auditor** · Reveal the masked amounts. Open the transaction log and follow a hash to Stellar Expert. Network fees are separate from the returned principal.

To start from scratch, choose **New batch**, enter a title and delivery instructions, and lock one to eight equal rewards. Switch to Worker, claim an open job and submit an HTTPS link. Review it in Client. The demo supports up to 40 jobs per workspace. Delivery URLs and titles are browser-local metadata. The contract stores the SHA-256 digest of each delivery URL. The demo link is illustrative.

## How OrbitClear works

```mermaid
flowchart LR
 Client -->|native XLM transfer| Open
 Open -->|tier check and claim| Claimed
 Claimed -->|on-time digest| Submitted
 Claimed -->|expired, return principal| Reclaimed
 Reclaimed -->|fund again| Open
 Submitted -->|client approves and commits hash| Paying
 Paying -->|Classic fee bump| Worker
 Worker -->|relayer confirms receipt| Paid
 Paid -->|reimburse client| Client
 Paid -->|credit plus one| Tier1
```

- [OrbitEscrow](contracts/orbit_escrow/src/lib.rs) uses the native Stellar Asset Contract for XLM custody. The ledger timestamp starts the deadline on claim. Anyone can invoke reclaim on an expired, undelivered job. Storage TTL and task deadlines are separate.
- [Relayer](lib/ledger.ts) builds a fee-bumped Classic transaction. First payment bundles begin sponsorship, create account with zero starting balance, end sponsorship and payment. The sponsor and worker sign the inner transaction. The sponsor signs the outer one. Repeat payments to an existing account skip creation.
- [API](app/api/orbit/route.ts) uses a separate sponsor and temporary workers for each workspace. Keys are derived server-side. The client acts as the trusted coordinator. Its authorization represents the worker during claim and submit. The worker's first signing key can exist before a funded account does.
- [Next.js 15 UI](app/page.tsx) reads Soroban state by simulation and balances from Horizon. The SDK is 17.5 for the current Testnet XDR. The UI uses React, TypeScript, Tailwind, Lucide and local Inter fonts.

## Live Testnet proof

OrbitEscrow ID is `CCGFFWBSZE7BRI4YFVO7QFRLATCUKXAQEKKO752LUFUNYCQOLMGJP4KL`. [Deployment](https://stellar.expert/explorer/testnet/tx/1f2ce17c09a74cb46d96a9b7217193c9e75c4ada1f4090c864c1d42cbe5469f8) · [WASM hash and upload](lib/deployment.json)

| Check | Verifiable result |
| --- | --- |
| [Lock](https://stellar.expert/explorer/testnet/tx/ca219257c31f8a77ed97b92932a3f5c87412960993b10ba5fe471171ae0298f9) | 118 XLM for three jobs |
| [Sponsored payout](https://stellar.expert/explorer/testnet/tx/89a7da6a89f35ac2ebfdeb767b6879ad7ceb801995c54d1e98d44c7511f04f27) | [Four operations](https://horizon-testnet.stellar.org/transactions/89a7da6a89f35ac2ebfdeb767b6879ad7ceb801995c54d1e98d44c7511f04f27/operations) and [worker balance](https://horizon-testnet.stellar.org/accounts/GCCTS3MSSPRFL65TFOZBCKGG3ROGXVVGLJJLKOLJYO2BRJZOSEAN4PK5) of 25 XLM with two sponsored reserve units |
| [Settlement](https://stellar.expert/explorer/testnet/tx/c7d35875318a7803968728bb9958e1fce626a09ef3ff2fad84f976596e29ac74) | Reimbursement and one credit, followed by a [Tier 1 claim](https://stellar.expert/explorer/testnet/tx/26b99dc9065a8e9c1db659860be1570b1c32a1be664d3d846fce46a466ad7c86) |
| [Timeout reclaim](https://stellar.expert/explorer/testnet/tx/a5ead627ca920b292ac6e7dac0b393cc78ebd0fbf81d1aebcf84bc3259522860) | 180,000,000 stroops returned to the original client, verified by balance delta plus transaction fee |

Testnet can reset. These links refer to a real December 2026 run. The recorded 18.2 seconds measures approval through credit in this run. Timing varies with ledger closes, API latency and load.

## Verification and redeployment

- `npm test` checks input bounds, URL validation, signatures, sponsorship and deterministic retries. `npm run build` checks TypeScript and produces the production app.
- `cargo test --locked --lib --manifest-path contracts/orbit_escrow/Cargo.toml` runs the host tests with mocked authorizations. Tests cover actual token balance changes, expiry boundaries, incorrect workers, replay and credit gating.
- With a running server, `npx tsx scripts/smoke.ts` creates a real two-job batch on Testnet, claims, delivers and pays 1.25 XLM, then checks duplicate rejection and worker isolation. Set ORBIT_URL to test a different host.
- `npm run proof` creates disposable Testnet identities, checks the worker's initial Horizon 404, tests the locked tier, payout and unlock, waits at least 65 seconds from setup and verifies the refund. It writes a fresh lib/proof.json. The README links above remain the original run.
- To deploy a new instance, use Rust 1.91.1 and `rustup target add wasm32v1-none`. Run `cargo build --locked --release --target wasm32v1-none --manifest-path contracts/orbit_escrow/Cargo.toml` followed by `npm run deploy:contract`. This publishes a new Testnet contract and updates lib/deployment.json. Regenerate proof and rebuild the app afterward.

## Honest disclosure

This is an AI-assisted, single-browser hackathon prototype. Roles are switchable perspectives. There is no independent multi-user login, real passkey, compliance verification, private ledger, dispute resolution, or production wallet recovery. Auditor reveal is a UI demonstration. Worker credit is scoped to a client. The browser triggers reclaim while open or on return. An unattended deployment would need a keeper. Histories and assignment descriptions are local to this browser. Network status and balances refresh after actions and on reload.

Only the Classic account creation and transfer are atomic together. The separate Soroban calls rely on a trusted relayer to attest successful payment. A committed hash allows resuming a pending payout without issuing a different transfer. A permanently failed envelope, sequence conflict or extended outage can require manual reconciliation. Review can remain pending indefinitely. Production work would also require independent signing, persistent indexing, storage renewal, abuse controls and audited recovery paths. Never use real funds or sensitive work.

[MIT](LICENSE) · Built for [Stellar Hacks Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail).
