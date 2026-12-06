# Rubik's Cube solver for make.fun

[![make.fun bounty](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/pigo456/rubiks-cube-solver-makefun/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/pigo456/rubiks-cube-solver-makefun/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

An entry for the [make.fun](https://make.fun) bounty
[Build the best Rubik's Cube solver, 6 December 2026](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206),
$150 in USDC across 50 paid places.

## What it is

`main.ts` is a self-contained Rubik's Cube solver: Herbert Kociemba's two-phase algorithm written from scratch on
typed arrays, with no dependencies beyond Node's built-in modules.

* **The cube** is the cubie model of the task's own generator: eight corners (permutation and orientation), twelve
  edges (permutation and orientation), and the eighteen face turns as cubie permutations.
* **Coordinates**: corner twist (2187), edge flip (2048), the four slice-edge slots (495) for phase 1; corner
  permutation (40320), the order of the UD edges over their eight slots (40320) and the order of the slice edges
  over their four (24) for phase 2.
* **Phase 1** searches by iterative deepening into `<U, D, R2, F2, L2, B2>` under two pruning tables that pair each
  orientation coordinate with the slice coordinate (about 1M entries each, built by breadth-first search).
* **Phase 2** solves inside that subgroup under two more pruning tables that pair each permutation coordinate with
  the slice coordinate.
* The driver answers with its first solution of at most 22 moves, then keeps tightening the bound and searching for
  shorter ones until a fixed node budget is spent. It counts nodes, never the clock, so two executions write the
  same bytes.

## Result

On the kit's ten practice cubes it solves all ten, averaging **20.10 moves** in the half-turn metric against the
house baseline's 21.70, in about 16 s wall on one CPU, well inside the task's 60 s budget.

## Run it

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Each instance's `cube.txt` (a 54-letter Kociemba facelet string) is read from `$MAKEFUN_INPUT_DIR/<id>/`, and the
solution is written as a white-space separated move string to `$MAKEFUN_OUTPUT_DIR/<id>/solution.txt`.

## Licence

MIT, see `LICENSE`. The cubie move data matches the task generator's `cube.mjs`, itself a port of cubejs 1.3.2 (MIT).
