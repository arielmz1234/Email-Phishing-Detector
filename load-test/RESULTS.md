# Load test results

All runs are on the real site: CloudFront, a load balancer, two `t3.micro` servers and a `db.t4g.micro` PostgreSQL
database with a standby copy. The test (`scans.js`) sends made-up emails from one home computer. 1 in 10 is big (100 KB).

"Failed" means no score. Those were our own polite refusals, "We're very busy right now" (503), plus 3 bad gateway (502) errors.

## The newest versions, 1.0.7 and 1.0.8

Tested on 25 December 2026. The history had about 140,000 rows at the start and 530,000 at the end.

| Scans per second | How long | Version | 95% faster than | Refused | Scored, but not saved in the history |
| --- | --- | --- | --- | --- | --- |
| 100 | 3 minutes | 1.0.7 | 138 ms | 0 | 0 |
| 200 | 3 minutes | 1.0.7 | 139 ms | 0 | 0 |
| 300 | 1 minute | 1.0.7 | 140 ms | 0 | 0 |
| 400 | 1 minute | 1.0.7 | 155 ms | 0 | 0 |
| 500 | 1 minute | 1.0.7 | 220 ms | 0 | 0 |
| 300 | 5 minutes | 1.0.7 | 165 ms | 0 | **2,570 of 90,000** |
| 300 | 5 minutes, again | 1.0.7 | 186 ms | 0 | **2,625 of 90,001** (most of them in the first seconds, soon after a database switch) |
| 300 | 5 minutes | 1.0.7 with the new setting of 1.0.8 | 147 ms | 0 | **0 of 90,001** |

With 1.0.6 and 100,000 rows, 100 a second stopped after 68 seconds with 6.3% refused.
The servers' CPU reached about 40% at most. The next day we went higher, until it broke.

**What changed in 1.0.7**

1. **PostgreSQL studies 3,000 rows instead of 30,000** (`ANALYZE`). RDS logs every run that takes 10 seconds or more. Before the
   change there were seven, of 14 to 31 seconds. After it there were none.
2. **An email gives up its place as soon as its scan ends.** Before, it kept it until the history was saved, so a slow database
   filled all 40 places. Now up to 200 small results wait separately.

**What was still wrong, and how we found it.** Nobody was refused, so the load test said 0% failed. But the `history-not-saved`
alarm went off. The logs showed two freezes of about 5 and 8 seconds, too short for RDS's log. We repeated the test and asked the
database five times a second what it was doing. The freeze came during `VACUUM`, PostgreSQL's other housekeeping job. By default it
tidies new rows only after the table grew by a fifth, so it had about 230 MB to go through at once.

**What changed in 1.0.8:** it tidies after every 5,000 new rows. In the same test it ran 10 times instead of once, each time
under a second, and the longest pause we saw was about 0.7 seconds.

### When the database is really gone

| Test | What happened |
| --- | --- |
| The database frozen for 5 seconds, 60 scans a second, on a normal computer. **1.0.6** | 227 of 720 refused, 35 scored without saving |
| The same, **1.0.7** | **0 refused**, 115 scored without saving |
| Switching to the standby copy on AWS, 60 scans a second. **1.0.7** | **0 of 3,359 refused**. 480 weren't saved, and those answers took about 3 seconds |

In the last test, the load test stopped by itself after a minute, because answers took over 2 seconds. The database was back 22 seconds
after the switch started, and the history worked again without anyone touching the app.

Memory stayed safe too: 60 very big emails at once used 407 of the 700 MB.

## Finding the limit, version 1.0.8

Tested on 26 December 2026, still from one home computer. It had no trouble sending 800 a second.

| Scans per second | How long | 95% faster than | Refused | Scored, but not saved in the history | CPU |
| --- | --- | --- | --- | --- | --- |
| 600 | 1 minute | 153 ms | 0 | 0 | about 40% |
| 700 | 1 minute | 503 ms | 29 | 3,719 of 42,000 (9%) | about 57% |
| 800 | 1 minute | 382 ms | 0 | 1,167 of 48,000 (2%) | about 64% |
| **1,000** | stopped after 16 seconds | 1,231 ms | **1,027 of 15,395 (7%)** | 2,155 | not a full minute |
| 400 | 5 minutes | 252 ms | 0 | 602 of 119,931 (0.5%) | about 36% |
| 600 | 5 minutes | 359 ms | 5 | 3,569 of 180,001 (2%) | about 51% |

**So there are three limits, for small emails like the test's:**

| What you ask for | The limit |
| --- | --- |
| Every scan is also saved, for 5 minutes | 300 a second |
| Nearly everyone gets a score, for 5 minutes | 600 a second |
| It breaks | Between 800 and 1,000 a second |

**What ran out first: saving to the database.** Every unsaved scan had the same reason, "too many scans are waiting for the database". They
came in short bursts of a second or two. In the 5-minute run at 600, most bursts were about 15 seconds apart or a multiple of it. PostgreSQL's
housekeeping also wakes up every 15 seconds by default, so we suspected it, and later ruled it out (see below). The database's own CPU was at most 49%, as an
average of a minute.

At 1,000 a second, half of the answers took over 339 ms inside our server, and usually it's 9 ms. We suspect the main part of the app, which
receives every request alone. It was about 70% busy in later runs at that speed, so this isn't proved.

**How exact is this?** The servers' logs had 1 to 2% fewer lines than the emails we sent, so the unsaved numbers can be a little higher.

**With 1 MB attachments:** 6 a second worked, 95% under 248 ms. That's about as fast as the home connection could send them, so the site's limit is higher and unknown.

## 5 or 10 database connections?

All 10 connections (5 from each server) were busy while the database's CPU was at about 50%, so we tried 10 from each server. Only that number
changed. Each round was 600, 700 and 800 emails a second, a minute each, on 26 December 2026. The rounds are in the order they ran:

| Round | Connections from each server | Not saved at 600 | at 700 | at 800 | Whole round |
| --- | --- | --- | --- | --- | --- |
| 1 | 5 | 0% | 12.4% | 4.7% | 5.9% |
| 2 | 5 | 1.0% | 3.1% | 1.2% | 1.7% |
| 3 | 10 | 16.6% | 4.8% | 39.0%, stopped after 29 seconds | 15.9% |
| 4 | 10 | 7.5% | 44.4%, stopped after 24 seconds | - | 15.9% |
| 5 | 10 | 19.8% | 6.2% | 23.3% | 16.5% |
| 6 | 5 | 0.7% | 1.1% | 6.7% | 3.1% |
| 7 | 5 | 2.6% | 2.9% | 4.8% | 3.5% |

**Together: 3.6% not saved with 5, and 16.2% with 10. So we stayed with 5.** Rounds 3 and 4 stopped by themselves, because the slowest 5% of the
answers took over 2 seconds. At most 0.2% of the emails got no score in any step.

- **It wasn't time or a bigger table:** after going back to 5, rounds 6 and 7 were good again.
- **The pauses are in the database:** almost every time, both servers lost results in the same 5 seconds.
- Most unsaved results had the same reason as before, "too many scans are waiting for the database". About 2% of them waited over 3 seconds for a connection.

**What we'd try next:** saving many results together in one command, so the database has less to do.

## The real bottleneck: the small database machine

On the same evening we measured inside the database 4 times a second (`pg_proctab` and `pg_stat_activity`), with a test copy of the app that isn't
in this project. PostgreSQL's housekeeping of our table was turned on and off in turns:

| Emails a second | How long | Housekeeping | No score | Not saved |
| --- | --- | --- | --- | --- |
| 700 | 3 minutes | on | 0 | 6.2% |
| 700 | 3 minutes | off | 0 | 3.4% |
| 700 | 3 minutes | on | 0 | 6.6% |
| 700 | 3 minutes | off | 0 | 7.1% |
| 1,000 | 1 minute | on | 0.7% | 24.8% |
| 1,000 | 1 minute | off | 1.7% | 20.2% |

In the four runs at 700, a pause is a moment when a simple question to the database took over 0.1 seconds:

| Inside the database | Normal moment | During a pause |
| --- | --- | --- |
| CPU free | 37% | 4% |
| CPU used by the operating system | 24% | 56% |
| CPU waiting for the disk | 34% | 28% |
| CPU used by PostgreSQL itself | 5% | 13% |
| Results saved each second | 653 | 334 |

- **98% of the unsaved results** were within about a second of a pause.
- **Housekeeping isn't the reason:** 6.4% weren't saved with it on, 5.2% with it off, and the pauses came either way.
- **Between the pauses,** about 6 in 10 busy connections were waiting for their result to be written to the disk.
- **Not proved:** why the operating system gets so busy. We wanted to try a database with double the memory, but AWS's free plan doesn't allow it.

## Version 1.0.9, and a bigger history

Tested on AWS on 26 December 2026, in the evening. The history already had about 2.5 million rows from all the earlier tests.

| Version | History | Emails a second | 95% faster than | No score | Not saved |
| --- | --- | --- | --- | --- | --- |
| 1.0.9 | Full | 600, stopped after half a minute | 2,462 ms | 0 | 7% |
| 1.0.9 | Full | 600, 700, 800, a minute each | 655 to 719 ms | up to 1.2% | 9.1% |
| 1.0.9 | Full | 600, stopped after half a minute | 2,330 ms | 0 | 11% |
| 1.0.9 | Full | 300 for 5 minutes | 902 ms | 0 | 1.9% |
| 1.0.8 | Full | 600, stopped after half a minute | 3,180 ms | 0 | 27% |
| 1.0.8 | Full | 300, stopped after 2 minutes | 3,233 ms | 0 | 2.1% |
| 1.0.8 | Full | 600, 700, 800, a minute each | 558 to 1,118 ms | up to 0.8% | 10.1% |

**The versions are about the same.** Both were slower than earlier that day, so we compared the full history with an empty one. A temporary version
of 1.0.9, which isn't in this project, used each of them in turns:

| Round | History | Emails a second | 95% faster than | Not saved |
| --- | --- | --- | --- | --- |
| 1 | Full, 2.7 million rows | 600, 700 (stopped after half a minute) | 322, 2,409 ms | 8.9% |
| 2 | Empty | 600, 700, 800 | 259, 302, 523 ms | 2.3% |
| 3 | Full | 600, 700 (stopped after half a minute) | 550, 2,484 ms | 4.8% |
| 4 | Empty at the start of round 2 | 600, 700, 800 | 281, 380, 374 ms | 1.5% |
| 5 | The same small one | 300 for almost 5 minutes | 141 ms | 0 of 87,001 |

- **A big history makes saving slower.** The full table took 4.7 GB and its indexes 194 MB, and PostgreSQL keeps about 185 MB of pages in memory.
- **Not proved:** we think each new result has to find its place in an index that no longer fits in that memory, because every email in the test comes from a new visitor.
- **What would solve it:** deleting old results after a fixed time.

**One zone without a way out.** We deleted zone a's route to its NAT Gateway, and replaced one server at a time:

| Step | New server | Scans in the meantime |
| --- | --- | --- |
| Replaced zone b's server, so only zone a's was left | Healthy after 121 seconds | 11 of 11 got a score after about 3 seconds, and none was saved |
| Replaced zone a's server, so only zone b's was left | Still not healthy after 331 seconds, when we stopped waiting | 37 of 37 got a score and were saved |

**Slow uploads on the real site:** with 4 and then 20 of them open, 40 of 40 normal emails got a score both times.

## Slow uploads, version 1.0.9

An upload can promise 10 MB and send almost nothing. We opened four like that on one server, and then sent 30 small emails.
Measured on 26 December 2026 in Docker on a normal computer, with 700 MB of memory and one processor.

| | 1.0.8 | 1.0.9 |
| --- | --- | --- |
| Counts towards the 20 MB | The promised size | Only what arrived |
| Small emails that got a score | 0 of 30 | 30 of 30 |
| Small emails a second, without slow uploads (three runs) | 682 to 784 | 692 to 743 |

- A slow upload was stopped after 88 seconds.
- With 60 emails of 9 MB at once, 6 got a score and 54 were refused. The memory reached 289 MB at most.
- Many slow uploads together can still take all 40 places. A limit for each visitor would solve that.

## Where the time goes

Measured with 1.0.8 on a normal computer (Ryzen 5 5600X), the middle value of many scans. The small AWS servers are slower.

| Step | Phishing sample, 0.6 KB | Newsletter with 60 links, 13 KB | 100 KB of text | 5 MB attachment |
| --- | --- | --- | --- | --- |
| Read the email (postal-mime, text, links) | 0.23 ms | 0.46 ms | 0.92 ms | 60.5 ms |
| Sender | 0.04 ms | 0.07 ms | 0.05 ms | 0.08 ms |
| Links | 0.05 ms | 1.88 ms | 0.02 ms | under 0.01 ms |
| Wording | 0.02 ms | 0.13 ms | 2.34 ms | 0.01 ms |
| Attachments, points | 0.01 ms | under 0.01 ms | under 0.01 ms | 0.01 ms |
| Clues for the history (fingerprint, sites) | 0.02 ms | 0.07 ms | 0.08 ms | 11.6 ms |
| **The whole scan, with the trip to its thread and back** | **0.5 ms** | **2.7 ms** | **3.6 ms** | **76 ms** |

| On real AWS, up to 300 a second (25 December 2026) | Half faster than |
| --- | --- |
| Our server's whole answer, measured by the load balancer | about 9 ms |
| What the visitor waits, measured by the load test | about 91 ms |

So about 80 of the 91 ms are the trip between a home in Israel and Stockholm. Inside the server, most of the 9 ms is probably the
database (two searches and one save). We worked that out from the numbers above and didn't time it separately on AWS.

The load test's emails are small (9 in 10 are 0.6 KB, 1 in 10 is 100 KB). With big attachments the site holds far fewer a second.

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

## Version 1.0.6, later and for longer

Every scan is saved, so by now the history table had about 100,000 rows.

| Scans per second | Planned | What happened |
| --- | --- | --- |
| 400 | 1 minute | 26% failed |
| 200 | 3 minutes | Stopped after 1 minute. 86% failed in its last seconds |
| 200 | 1 minute | 25% failed |
| 100 | 3 minutes | Stopped after 68 seconds, 6.3% failed |
| 50 | 5 minutes | Stopped after 2.5 minutes, 7.1% failed |

So 300 a second is a short peak that worked, not a speed the site can hold.

## What ran out in 1.0.6?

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
   showed five long runs, of 14, 18, 25, 31 and 31 seconds, and all the long slowdowns were inside them.

**Why is it so heavy?** To plan its searches, PostgreSQL studies 30,000 sample rows each time 5% of the table changes. A load
test changes it very quickly. The same work took 0.15 seconds on a normal computer. On our database, free memory fell from
225 MB to about 115 MB, and it used over 100 MB of disk as memory. So lack of memory is the likely reason, but we didn't prove that part.

**Then why are emails refused?** An email keeps its place among the 40 until it's saved in the history. When saving is slow, the places fill up.

## Ideas, not done yet

- Deleting old results after a fixed time, so the history stays small and fast.
- A limit for each visitor, so one person can't fill all the places.
- A bigger database machine, because the small one is what limits the site.
