# How each sign got its points

Measured on 25 December 2026. "Phishing" is the average of two collections, and "normal" is the average of two others,
so a big collection doesn't decide alone. Attachments and senders are compared only with the mailing lists.

    points = 9 x log2( phishing / (normal + 0.1%) ), rounded to 5, at least 5 and at most 50

Every doubling adds 9 points. The extra 0.1% is caution: a sign we never saw in normal emails can still appear there.
We tried several scales and took the biggest one with under 1% of the normal emails used here at "Likely phishing" and under 6% at "Suspicious".

| Sign | In phishing | In normal | Points |
| --- | --- | --- | --- |
| `web_page_file` | 2.98% | 0.02% | 40 |
| `rare_ending` | 3.20% | 0.03% | 40 |
| `shared_sender` | 2.83% | 0.02% | 40 |
| `false_name` | 6.95% | 0.25% | 40 |
| `lookalike_link` | 0.96% | 0.01% | 30 |
| `threat` | 24.59% | 1.10% | 25 (formula: 40) |
| `generic_greeting` | 15.95% | 0.58% | 25 (formula: 40) |
| `asks_secrets` | 26.07% | 1.71% | 25 (formula: 35) |
| `short_link` | 10.35% | 1.20% | 25 |
| `odd_letters` | 0.85% | 0.02% | 25 |
| `free_hosting` | 12.97% | 1.76% | 25 |
| `ip_link` | 1.47% | 0.14% | 25 |
| `urgency` | 15.67% | 3.33% | 20 |
| `money_bait` | 7.58% | 1.77% | 20 |
| `brand_mismatch` | 1.04% | 0.19% | 15 |
| `link_mismatch` | 5.05% | 3.58% | 5 |

Wording stops at 25, so one kind of wording is never enough for "Suspicious". Our normal emails have no messages from
banks and shops, and honest ones also write "dear customer" or "verify your account".

## Points by judgment

These were too rare in the emails, or couldn't be measured there.

| Sign | Points | Why |
| --- | --- | --- |
| `known_phishing_site` | 50 | Already reported as phishing |
| `disguised_program`, `program_file` | 50, 40 | Can take over a computer, but seen only twice |
| `lookalike_sender` | 40 | Seen 35 times in phishing and never in normal emails |
| `at_sign` | 35 | The address is written to mislead, but seen only 26 times |
| `past_bad_sender`, `past_bad_site` | 35, 30 | Depends on what the visitor checked before |
| `forged_sender` | 30 | Honest forwarded emails fail DMARC too, so it isn't enough alone for "Likely phishing" |
| `macro_file` | 25 | Not seen |
| `unproven_sender` | 15 | Weaker than a DMARC failure |
| `archive_file` | 5 | Common in honest emails |

## The emails

| Collection | Used to choose | Kept for the test |
| --- | --- | --- |
| [Nazario phishing corpus](https://monkey.org/~jose/phishing/) (CC BY 4.0) | 2015-2024: 2,558 | 2025: 432 |
| [phishing_pot](https://github.com/rf-peixoto/phishing_pot) (CC BY-NC 4.0) | Until 2025: 4,839 | 2026: 6,372 |
| Public [Apache](https://lists.apache.org) and [Python](https://mail.python.org/archives/) mailing lists | 2024-2025: 5,281 | 2026: 2,278 |
| Newsletters by companies and governments, from [Common Crawl](https://commoncrawl.org) | 797 | 397 others |

## The test

| Emails | Likely phishing: before | Now | Suspicious or worse: before | Now |
| --- | --- | --- | --- | --- |
| Phishing, Nazario 2025 | 3.9% | 17.4% | 31.9% | 44.2% |
| Phishing, phishing_pot 2026 | 5.6% | 25.0% | 50.4% | 53.2% |
| Normal, mailing lists 2026 | 0 of 2,278 | 0 of 2,278 | 1.1% | 1.1% |
| Normal, new newsletters | 0 of 397 | 0 of 397 | 2.5% | 1.3% |

"Before" is the version with points by judgment and fewer phrases. The list of known phishing sites isn't counted.

## Version 1.0.7: more brands, looser comparison

The points stayed the same, and the checks behind three signs found more. These are samples, so the numbers differ a little
from the table above.

| Emails | Suspicious or worse: 1.0.6 | 1.0.7 | Likely phishing: 1.0.6 | 1.0.7 |
| --- | --- | --- | --- | --- |
| Phishing, 1,115 from phishing_pot | 41.3% | 47.4% | 19.0% | 26.9% |
| Phishing, 477 from Nazario 2025 | 45.5% | 53.5% | 18.0% | 24.9% |
| Normal, 1,500 from mailing lists | 12.7% | 12.5% | 0.3% | 0.3% |

- `false_name` went from 60 to 170 of the 1,115, and `lookalike_sender` from 1 to 62.
- The normal emails are flagged more than in the test above mainly because these lists include GitHub notifications
  that were sent from Apache's own address.
- We also tried the usual sender addresses of 133 real companies. The first try accused 18 of them, so we added their other
  sites. Now it accuses none.
- By the formula `false_name` could get 50 points now. It stays at 40, because our normal emails have few senders with
  a company's name.

Some of the phishing_pot and mailing list emails in this comparison were also used to choose the points, so it only compares two versions.
The fair test of the current version is below.

## A new test of version 1.0.8

Measured on 26 December 2026, only on emails that weren't used to choose the points. We downloaded the collections again, so there are
more emails than before. The list of known phishing sites isn't counted.

| Emails | How many | Suspicious or worse | Likely phishing |
| --- | --- | --- | --- |
| Phishing, Nazario 2025 | 454 | 53.1% | 24.4% |
| Phishing, phishing_pot 2026 | 7,497 | 56.5% | 27.3% |
| Normal, mailing lists 2026, without GitHub notifications | 3,112 | 1.2% (36) | 0.1% (3) |
| Normal, GitHub notifications sent from Apache's address | 709 | 100% | 3.0% (21) |

- **All the GitHub notifications are flagged.** The detector knows GitHub as a company, and "someone (via GitHub)" writes from
  `git@apache.org`. Together with them, 19.5% of the normal emails get a warning.
- **Some of the other 36 may be real phishing** that was sent to a public list, like "IONOS Support" writing through Apache's lists.
- The newsletters weren't tested again.

## Version 1.0.9: both versions of an email

Many emails have a plain text version and an HTML one. The words and links of both are checked, because a scammer can make them different.
We scanned the same emails with 1.0.8 and 1.0.9 on 26 December 2026:

| Emails | How many | Suspicious or worse: 1.0.8 | 1.0.9 | Likely phishing: 1.0.8 | 1.0.9 |
| --- | --- | --- | --- | --- | --- |
| Phishing, Nazario 2025 | 481 | 256 | 262 | 120 | 127 |
| Phishing, a quarter of phishing_pot 2026 | 1,891 | 1,058 | 1,061 | 518 | 520 |
| Normal, Apache's mailing lists 2026 | 8,091 | 522 | 522 | 10 | 10 |

No normal email got a new sign. The normal emails here include some GitHub notifications, so this only compares the two versions.

## What we still miss

This part was measured with 1.0.6. About half of the phishing emails in the test get under 30 points. We scanned them again with the full check on
25 December 2026 and looked at why. One email can be in several rows.

| Why | Nazario 2025, 248 missed | phishing_pot 2026, 2,946 missed |
| --- | --- | --- |
| No sign at all | 48% | 62% |
| Exactly one kind of sign, which is kept under 30 points to protect honest emails | 50% | 38% |
| The sender check passed: scammers use their own sites, or real accounts and services | 60% | 62% |
| A link is on today's list of known phishing sites | 1 email | 7 emails |

- **Many are advertising, not fake logins.** We read 50 random missed emails from phishing_pot, and 32 were casinos,
  insurance, prizes, dating and similar. Our signs look for stolen names, passwords and pressure.
- **Calm emails.** "Your order is complete, call this number" has no threat, no question and sometimes no link.
- **Languages.** We miss 87% of the Dutch and 80% of the French ones there, against 58% of the English ones.
- **What we can't see.** We don't open the links, read text inside pictures, or check how old a website is.

We could lower the limit of 30, but then more honest emails would be called suspicious.
