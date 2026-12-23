#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, token, Address, Bytes, BytesN, Env, Vec};

#[contracttype]
#[derive(Clone)]
enum Key {
    Asset,
    Count(Address),
    Job(Address, u32),
    Score(Address, Address),
    Pending(Address),
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub enum State {
    Open,
    Claimed,
    Submitted,
    Paying,
    Paid,
    Reclaimed,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct Job {
    pub brief: Bytes,
    pub participant: Option<BytesN<32>>,
    pub link: Option<Bytes>,
    pub reward: i128,
    pub ttl: u64,
    pub until: u64,
    pub tier: u32,
    pub worker: Option<Address>,
    pub status: State,
    pub delivery: Option<BytesN<32>>,
    pub payout: Option<BytesN<32>>,
}

#[contract]
pub struct OrbitEscrow;

fn asset(env: &Env) -> token::Client<'_> {
    token::Client::new(env, &env.storage().instance().get(&Key::Asset).unwrap())
}
fn save(env: &Env, owner: &Address, id: u32, job: &Job) {
    let key = Key::Job(owner.clone(), id);
    let store = env.storage().persistent();
    store.set(&key, job);
    store.extend_ttl(&key, 100_000, 500_000);
    env.storage().instance().extend_ttl(100_000, 500_000);
}
fn get(env: &Env, owner: &Address, id: u32) -> Job {
    env.storage()
        .persistent()
        .get(&Key::Job(owner.clone(), id))
        .expect("missing job")
}
fn count(env: &Env, owner: &Address) -> u32 {
    env.storage()
        .persistent()
        .get(&Key::Count(owner.clone()))
        .unwrap_or(0)
}
#[contractimpl]
impl OrbitEscrow {
    pub fn __constructor(env: Env, native: Address) {
        env.storage().instance().set(&Key::Asset, &native);
    }

    // The client is the per-workspace relayer and authenticates off-chain workers.
    pub fn create(
        env: Env,
        owner: Address,
        units: u32,
        reward: i128,
        ttl: u64,
        tier: u32,
        brief: Bytes,
        expected: u32,
    ) -> u32 {
        owner.require_auth();
        assert!(!env.storage().persistent().has(&Key::Pending(owner.clone())));
        assert!((1..=8).contains(&units) && reward > 0 && tier <= 1);
        assert!((60..=604800).contains(&ttl));
        let first = count(&env, &owner) + 1;
        assert!(first == expected && !brief.is_empty() && brief.len() <= 2400);
        assert!(first + units <= 41, "workspace full");
        asset(&env).transfer(
            &owner,
            &env.current_contract_address(),
            &(reward * i128::from(units)),
        );
        for id in first..first + units {
            save(
                &env,
                &owner,
                id,
                &Job {
                    brief: brief.clone(),
                    link: None,
                    participant: None,
                    reward,
                    ttl,
                    until: 0,
                    tier,
                    worker: None,
                    status: State::Open,
                    delivery: None,
                    payout: None,
                },
            );
        }
        env.storage()
            .persistent()
            .set(&Key::Count(owner.clone()), &(first + units - 1));
        env.storage()
            .persistent()
            .extend_ttl(&Key::Count(owner), 100_000, 500_000);
        first
    }

    pub fn score(env: Env, owner: Address, worker: Address) -> u32 {
        env.storage()
            .persistent()
            .get(&Key::Score(owner, worker))
            .unwrap_or(0)
    }

    pub fn claim(env: Env, owner: Address, id: u32, worker: Address, participant: BytesN<32>) {
        owner.require_auth();
        assert!(!env.storage().persistent().has(&Key::Pending(owner.clone())));
        let mut job = get(&env, &owner, id);
        assert!(job.status == State::Open, "not open");
        assert!(
            Self::score(env.clone(), owner.clone(), worker.clone()) >= job.tier,
            "tier locked"
        );
        job.worker = Some(worker);
        job.participant = Some(participant);
        job.until = env.ledger().timestamp() + job.ttl;
        job.status = State::Claimed;
        save(&env, &owner, id, &job);
    }

    pub fn submit(
        env: Env,
        owner: Address,
        id: u32,
        worker: Address,
        digest: BytesN<32>,
        link: Bytes,
    ) {
        owner.require_auth();
        assert!(!env.storage().persistent().has(&Key::Pending(owner.clone())));
        let mut job = get(&env, &owner, id);
        assert!(job.status == State::Claimed && job.worker == Some(worker));
        assert!(env.ledger().timestamp() < job.until, "deadline passed");
        assert!(!link.is_empty() && link.len() <= 3400);
        job.link = Some(link);
        job.delivery = Some(digest);
        job.status = State::Submitted;
        save(&env, &owner, id, &job);
    }

    // Commit to one signed Classic fee-bump envelope before broadcasting.
    pub fn reserve(env: Env, owner: Address, id: u32, hash: BytesN<32>) {
        owner.require_auth();
        assert!(!env.storage().persistent().has(&Key::Pending(owner.clone())));
        let mut job = get(&env, &owner, id);
        assert!(job.status == State::Submitted);
        let pending = Key::Pending(owner.clone());
        assert!(!env.storage().persistent().has(&pending));
        env.storage().persistent().set(&pending, &id);
        job.payout = Some(hash);
        job.status = State::Paying;
        save(&env, &owner, id, &job);
    }

    // The client attests the successful Classic receipt. Soroban cannot inspect Horizon.
    pub fn settle(env: Env, owner: Address, id: u32, hash: BytesN<32>) {
        owner.require_auth();

        let mut job = get(&env, &owner, id);
        assert!(job.status == State::Paying && job.payout == Some(hash));
        let worker = job.worker.clone().unwrap();
        let score = Self::score(env.clone(), owner.clone(), worker.clone());
        env.storage()
            .persistent()
            .set(&Key::Score(owner.clone(), worker.clone()), &(score + 1));
        env.storage()
            .persistent()
            .extend_ttl(&Key::Score(owner.clone(), worker), 100_000, 500_000);
        job.status = State::Paid;
        env.storage()
            .persistent()
            .remove(&Key::Pending(owner.clone()));
        save(&env, &owner, id, &job);
        asset(&env).transfer(&env.current_contract_address(), &owner, &job.reward);
    }

    pub fn reclaim(env: Env, owner: Address, id: u32) {
        let mut job = get(&env, &owner, id);
        assert!(
            job.status == State::Claimed && env.ledger().timestamp() >= job.until,
            "not expired"
        );
        job.status = State::Reclaimed;
        job.worker = None;
        job.participant = None;
        save(&env, &owner, id, &job);
        asset(&env).transfer(&env.current_contract_address(), &owner, &job.reward);
    }

    pub fn reopen(env: Env, owner: Address, id: u32) {
        owner.require_auth();
        assert!(!env.storage().persistent().has(&Key::Pending(owner.clone())));
        let mut job = get(&env, &owner, id);
        assert!(job.status == State::Reclaimed);
        asset(&env).transfer(&owner, &env.current_contract_address(), &job.reward);
        job.status = State::Open;
        job.until = 0;
        save(&env, &owner, id, &job);
    }

    pub fn size(env: Env, owner: Address) -> u32 {
        count(&env, &owner)
    }
    pub fn list(env: Env, owner: Address, start: u32) -> Vec<Job> {
        assert!(start > 0 && start <= 40);
        let mut jobs = Vec::new(&env);
        for i in start..=count(&env, &owner).min(start + 7) {
            jobs.push_back(get(&env, &owner, i));
        }
        jobs
    }

    pub fn cancel(env: Env, owner: Address, id: u32) {
        owner.require_auth();
        assert!(!env.storage().persistent().has(&Key::Pending(owner.clone())));
        let mut job = get(&env, &owner, id);
        assert!(job.status == State::Open);
        job.status = State::Reclaimed;
        save(&env, &owner, id, &job);
        asset(&env).transfer(&env.current_contract_address(), &owner, &job.reward);
    }
}
#[cfg(test)]
mod tests;
