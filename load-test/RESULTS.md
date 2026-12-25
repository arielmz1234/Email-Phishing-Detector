# Load test results

All runs are on the real site: CloudFront, a load balancer, two `t3.micro` servers and a `db.t4g.micro` PostgreSQL
database with a standby copy. The test (`scans.js`) sends made-up emails from one home computer. 1 in 10 is big (100 KB).

"Failed" means no score. Those were our own polite refusals, "We're very busy right now" (503), plus 3 bad gateway (502) errors.

## Before and after the lighter scans, a minute at each speed

| Scans per second | Version | Half faster than | 95% faster than | Failed |
| --- | --- | --- | --- | --- |
| 16 | 1.0.5 | 328 ms | 490 ms | 0% |
| 18 | 1.0.5 | 1,817 ms | 2,076 ms | 0%, too slow, stopped after 26 seconds |
| 25 | 1.0.6 | 92 ms | 140 ms | 0% |
| 100 | 1.0.6 | 91 ms | 137 ms | 0% |
| 200 | 1.0.6 | 91 ms | 138 ms | 0% |
| 300 | 1.0.6 | 91 ms | 139 ms | 0% |
| 400 | 1.0.6 | 92 ms | 147 ms | 5.6%, stopped |

1.0.5 started a new thread for every email, about 118 ms of CPU for 1 ms of scanning. 1.0.6 keeps two threads ready.

## The same version, later and for longer

Every scan is saved, so by now the history table had about 100,000 rows.

| Scans per second | Planned | What happened |
| --- | --- | --- |
| 400 | 1 minute | 26% failed |
| 200 | 3 minutes | Stopped after 1 minute. 86% failed in its last seconds |
| 200 | 1 minute | 25% failed |
| 100 | 3 minutes | Stopped after 68 seconds, 6.3% failed |
| 50 | 5 minutes | Stopped after 2.5 minutes, 7.1% failed |

So 300 a second is a short peak that worked, not a speed the site can hold.

## What ran out?

| Suspect | What we saw | Guilty? |
| --- | --- | --- |
| The servers' CPU | About 30% at 300 a second, and at most 36% in any minute | No |
| The servers' network | At most 17 Mbit/s for each server. Refusals were answered in 0 ms | No |
| The home connection | It can upload about 65 Mbit/s, and the test used up to 39 | No |
| The database | Its answers became 30 to 400 times slower for 14 to 31 seconds at a time | **Yes** |

**How we found it**

1. The app's logs showed both servers refusing in the same second. So it was something they share.
2. New emails were refused immediately while 40 on each server waited. So the servers were awake and waiting for something.
3. We asked the database what it was doing, five times a second. A tiny question took 3 ms, and then suddenly 100 to 3,600 ms.
4. At that moment PostgreSQL had started its automatic housekeeping (`autovacuum: VACUUM ANALYZE`) on the history table. Its log
   shows five long runs, of 14, 18, 25, 31 and 31 seconds, and all the long slowdowns are inside them.

**Why is it so heavy?** To plan its searches, PostgreSQL studies 30,000 sample rows each time 5% of the table changes. A load
test changes it very quickly. The same work took 0.15 seconds on a normal computer. On our database, free memory fell from
225 MB to about 115 MB, and it used over 100 MB of disk as memory. So lack of memory is the likely reason, but we didn't prove that part.

**Then why are emails refused?** An email keeps its place among the 40 until it's saved in the history. When saving is slow, the places fill up.

## Ideas, not done yet

- Study fewer rows (`default_statistics_target` 10 instead of 100). On a normal computer this was 8 times faster: 19 ms instead of 151.
- Free an email's place when its scan ends, before the history is saved.
- A database with 2 GB of memory. It costs more, so the free ideas come first.
