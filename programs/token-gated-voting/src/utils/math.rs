//! Pure integer math helpers. No floats, no Anchor types, so they are easy to unit test.

/// Basis points denominator (10_000 bps = 100%).
pub const BPS_DENOMINATOR: u128 = 10_000;

/// Integer square root: the largest `r` such that `r * r <= n`.
///
/// Binary search over `[1, u32::MAX]`, so it always finishes in at most 32 iterations
/// (bounded compute, no Newton convergence edge cases).
pub fn isqrt_u64(n: u64) -> u64 {
    if n < 2 {
        return n;
    }
    let mut lo: u64 = 1;
    let mut hi: u64 = u32::MAX as u64;
    while lo < hi {
        // Upper midpoint so the loop always makes progress.
        let mid = lo + (hi - lo).div_ceil(2);
        if (mid as u128) * (mid as u128) <= n as u128 {
            lo = mid;
        } else {
            hi = mid - 1;
        }
    }
    lo
}

/// Quadratic voting weight for a deposit measured in base units: `isqrt(deposit)`.
///
/// Note: this uses raw base units, so the result depends on the token's decimals.
/// For a 9-decimals token, 1 whole token (1e9 base units) weighs 31_622.
pub fn quadratic_weight(deposited: u64) -> u64 {
    isqrt_u64(deposited)
}

/// Returns `Some(part / total >= bps / 10_000)` using cross-multiplication
/// (`part * 10_000 >= bps * total`), or `None` if a multiplication overflows `u128`.
///
/// With `total == 0` the right side is 0, so the result is `Some(true)`.
/// Callers must reject a zero total before relying on this.
pub fn meets_bps(part: u128, total: u128, bps: u16) -> Option<bool> {
    let left = part.checked_mul(BPS_DENOMINATOR)?;
    let right = (bps as u128).checked_mul(total)?;
    Some(left >= right)
}

/// Voting weight of `deposited` raw base units under the proposal's weight mode.
/// Linear: one unit, one vote. Quadratic: integer square root of the deposit.
pub fn vote_weight(mode: crate::state::WeightMode, deposited: u64) -> u64 {
    match mode {
        crate::state::WeightMode::Linear => deposited,
        crate::state::WeightMode::Quadratic => quadratic_weight(deposited),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn isqrt_small_values() {
        let cases: [(u64, u64); 10] = [
            (0, 0),
            (1, 1),
            (2, 1),
            (3, 1),
            (4, 2),
            (8, 2),
            (9, 3),
            (99, 9),
            (100, 10),
            (101, 10),
        ];
        for (n, expected) in cases {
            assert_eq!(isqrt_u64(n), expected, "isqrt({n})");
        }
    }

    #[test]
    fn isqrt_max_u64() {
        // floor(sqrt(2^64 - 1)) = 2^32 - 1
        assert_eq!(isqrt_u64(u64::MAX), u32::MAX as u64);
    }

    #[test]
    fn isqrt_perfect_squares_and_neighbors() {
        for k in 0u64..=5_000 {
            let sq = k * k;
            assert_eq!(isqrt_u64(sq), k, "isqrt({sq})");
            if sq > 0 {
                assert_eq!(isqrt_u64(sq - 1), k.saturating_sub(1), "isqrt({})", sq - 1);
            }
            assert_eq!(
                isqrt_u64(sq + 1),
                if k == 0 { 1 } else { k },
                "isqrt({})",
                sq + 1
            );
        }
    }

    #[test]
    fn isqrt_property_dense_range() {
        for n in 0u64..=100_000 {
            let r = isqrt_u64(n) as u128;
            assert!(r * r <= n as u128, "r*r > n for n={n}");
            assert!((r + 1) * (r + 1) > n as u128, "(r+1)^2 <= n for n={n}");
        }
    }

    #[test]
    fn isqrt_property_large_values() {
        // Deterministic pseudo-random values across the whole u64 range (LCG, no extra crates).
        let mut x: u64 = 0x9E37_79B9_7F4A_7C15;
        for _ in 0..10_000 {
            x = x
                .wrapping_mul(6364136223846793005)
                .wrapping_add(1442695040888963407);
            let r = isqrt_u64(x) as u128;
            assert!(r * r <= x as u128, "r*r > n for n={x}");
            assert!((r + 1) * (r + 1) > x as u128, "(r+1)^2 <= n for n={x}");
        }
    }

    #[test]
    fn quadratic_weight_examples() {
        assert_eq!(quadratic_weight(0), 0);
        assert_eq!(quadratic_weight(100_000_000), 10_000);
        // 100 tokens -> 10 votes, 10_000 tokens -> 100 votes (100x tokens = 10x weight)
        assert_eq!(quadratic_weight(100), 10);
        assert_eq!(quadratic_weight(10_000), 100);
    }

    #[test]
    fn meets_bps_basic() {
        assert_eq!(meets_bps(50, 100, 5_000), Some(true)); // exactly 50%
        assert_eq!(meets_bps(49, 100, 5_000), Some(false)); // just below
        assert_eq!(meets_bps(51, 100, 5_000), Some(true));
        assert_eq!(meets_bps(100, 100, 10_000), Some(true)); // 100% of 100%
        assert_eq!(meets_bps(0, 100, 1), Some(false));
    }

    #[test]
    fn meets_bps_zero_total_is_true() {
        // Documented behavior: callers must reject a zero total before using this.
        assert_eq!(meets_bps(0, 0, 5_000), Some(true));
    }

    #[test]
    fn meets_bps_overflow_returns_none() {
        assert_eq!(meets_bps(u128::MAX, 1, 5_000), None);
        assert_eq!(meets_bps(1, u128::MAX, 10_000), None);
    }

    #[test]
    fn vote_weight_follows_the_mode() {
        use crate::state::WeightMode;
        assert_eq!(vote_weight(WeightMode::Linear, 10_000), 10_000);
        assert_eq!(vote_weight(WeightMode::Quadratic, 10_000), 100);
        assert_eq!(vote_weight(WeightMode::Linear, 0), 0);
        assert_eq!(vote_weight(WeightMode::Quadratic, 0), 0);
        // A whale gets less than proportional weight in quadratic mode.
        assert!(vote_weight(WeightMode::Quadratic, 1_000_000) < 1_000_000 / 100);
    }
}
