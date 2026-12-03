# Dependency review for GitHub publication

November 29, 2026. A fresh installation/audit of that review candidate found package advisories beyond the older dated dependency records. This is dependency inventory and maintenance, not a penetration test or evidence that this application was exploited. The [README](../../README.md) distinguishes its dated test baseline from new verification.

## Bounded maintenance plan

Keep Node 22 and the existing app/worker/database architecture. Update Next.js and its lint configuration within major 16, sharp within 0.35, the Prisma configuration's Effect dependency within major 3, and compatible transitive fixes selected by ordinary npm audit resolution. Do not use `npm audit fix --force`, downgrade Inngest, replace Zod across major versions or migrate Prisma as part of publication. Generate the lockfile with the npm 10.9.8 bundled with the project's Node 22.23.2 release, then verify a fresh install and the full isolated/local/adapter matrix. No production configuration or hosted migration changes.

## Source-backed findings

| Package | Initial observation | Intended maintenance |
| --- | --- | --- |
| Next.js | The installed 16.3.4 is included in current audit findings, including the conditional Node `ImageResponse` RCE [GHSA-vcvr-r3jv-pc5j](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j) and later image/cache findings | Require 16.4.5 or a verified patched release in major 16, with matching lint configuration; validate actual APIs/rendering/feature-off behavior. Package inclusion alone does not establish application exploitability. |
| sharp | The installed 0.35.4 precedes the librsvg correction in [GHSA-wq5f-xc86-pv6w](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) | Pin 0.35.6 and verify the actual installed package, build and image/PDF workflows. |
| Effect through Prisma configuration | Current audit reports [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw), fixed in 3.22.1 | Scope a 3.22.1 override to existing `@prisma/config`, retaining its existing deepmerge fix; verify generation/migrations and both database adapters. |
| Zod through existing dependencies | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) identifies a fix at 4.6.6. The current Inngest 4.21.0 and latest same-major 4.27.0 both declare Zod `^3.25.0` | Do not force a cross-major schema-library replacement. Record the final remaining dependency paths/counts and retain a separate compatibility/security release gate. The audit's suggested Inngest 0.3.0 downgrade is not an appropriate automatic fix. |

The Node release index confirms npm 10.9.8 for [Node 22.23.2](https://nodejs.org/download/release/index.json). A newer host npm can report different install-script policy warnings; the maintained review path uses the supported runtime's bundled toolchain.

## Results

Initial root audit: 22 affected package entries (1 critical, 9 high, 12 moderate). The maintained candidate installs **Next.js/eslint-config-next 16.4.5, sharp 0.35.6, scoped Effect 3.22.1 and top-level Zod 4.6.7**. The app/worker APIs and major versions remain unchanged.

The fresh installed-tree audit reports **7 affected entries: 0 critical, 2 high and 5 moderate**. The high entries are Inngest and its Zod 3.25.76 dependency, representing the propagated Zod finding above. The moderate entries are `gcp-metadata` → `gaxios` → `rimraf` → `glob`/`minimatch`, with [glob cancellation](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) and [minimatch amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249) advisories. Ordinary non-forced lockfile fixes did not remove these remaining paths. These entries are not seven independently demonstrated application exploits; reachability and compatibility still need review.

**Remaining release gate:** resolve or independently assess the SDK/schema and Google-auth transitive paths with a supported compatibility update, verified request bounds/signatures, existing worker/provider tests and exact-target acceptance. A local pass does not waive this gate. Do not force Zod 4 beneath a dependency declaring Zod 3, downgrade Inngest to 0.3.0, or describe the repository as vulnerability-free. No security certification or production-release approval follows from a zero-critical package result.

The audit and dependency observations above are dated November 29, 2026. The README's historical baseline section describes its verification scope; this dated dependency record is not a current audit or a security certification. Original audit/install diagnostics remain outside the repository.
