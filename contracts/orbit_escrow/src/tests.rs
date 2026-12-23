use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};

fn setup() -> (Env, Address, Address, Address, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let owner = Address::generate(&env);
    let worker = Address::generate(&env);
    let native = env
        .register_stellar_asset_contract_v2(Address::generate(&env))
        .address();
    token::StellarAssetClient::new(&env, &native).mint(&owner, &10_000_000_000);
    let id = env.register(OrbitEscrow, (&native,));
    (env, id, native, owner, worker)
}

#[test]
fn reclaim_and_reopen() {
    let (e, id, n, c, w) = setup();
    let escrow = OrbitEscrowClient::new(&e, &id);
    let xlm = token::Client::new(&e, &n);
    let before = xlm.balance(&c);
    escrow.create(&c, &2, &100, &60, &0);
    assert_eq!(xlm.balance(&id), 200);
    e.ledger().set_timestamp(1000);
    escrow.claim(&c, &1, &w);
    assert!(escrow.try_claim(&c, &1, &w).is_err());
    assert!(escrow.try_reclaim(&c, &1).is_err());
    e.ledger().set_timestamp(1060);
    assert!(escrow
        .try_submit(&c, &1, &w, &BytesN::from_array(&e, &[1; 32]))
        .is_err());
    escrow.reclaim(&c, &1);
    assert_eq!(xlm.balance(&c), before - 100);
    assert!(escrow.try_reclaim(&c, &1).is_err());
    escrow.reopen(&c, &1);
    assert_eq!(xlm.balance(&id), 200);
    assert_eq!(escrow.list(&c).get(0).unwrap().status, State::Open);
}
#[test]
fn credit_only_once() {
    let (e, id, n, c, w) = setup();
    let escrow = OrbitEscrowClient::new(&e, &id);
    let hash = BytesN::from_array(&e, &[1; 32]);
    escrow.demo(&c, &w, &hash);
    assert!(escrow.try_claim(&c, &3, &w).is_err());
    assert!(escrow.try_reserve(&c, &2, &hash).is_err());
    assert!(escrow
        .try_submit(&c, &2, &Address::generate(&e), &hash)
        .is_err());
    e.ledger().set_timestamp(9000);
    assert!(escrow.try_reclaim(&c, &1).is_err());
    escrow.reserve(&c, &1, &hash);
    assert!(escrow.try_reserve(&c, &1, &hash).is_err());
    assert!(escrow
        .try_settle(&c, &1, &BytesN::from_array(&e, &[2; 32]))
        .is_err());
    escrow.settle(&c, &1, &hash);
    assert!(escrow.try_settle(&c, &1, &hash).is_err());
    assert_eq!(escrow.score(&c, &w), 1);
    escrow.claim(&c, &3, &w);
    assert_eq!(token::Client::new(&e, &n).balance(&id), 930_000_000);
}
#[test]
fn rejects_invalid_batches() {
    let (e, id, _, c, _) = setup();
    let escrow = OrbitEscrowClient::new(&e, &id);
    assert!(escrow.try_create(&c, &0, &100, &60, &0).is_err());
    assert!(escrow.try_create(&c, &1, &-100, &60, &0).is_err());
    assert!(escrow.try_create(&c, &1, &100, &59, &0).is_err());
    assert_eq!(escrow.list(&c).len(), 0);
}
