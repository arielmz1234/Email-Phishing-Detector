![Phishing check: is this email trying to trick you? Upload an email and get a risk score, with every warning sign behind it.](docs/images/header.png)

# Phishing check

A website and a Gmail add-on that check an email for phishing and explain every point of the score.
It runs on two AWS servers behind a load balancer, saves its history in PostgreSQL, is built with Terraform and watched with CloudWatch.

**[Read this as a web page](https://arielmz1234.github.io/Email-Phishing-Detector/)**, with the website's design and animations.

**In short**

- **Five checks, one score from 0 to 100:** sender, links, wording, attachments, and what you received before.
- **It handles 300 small emails a second for 5 minutes with every result saved, and 600 with nearly everyone still getting a score.** The first version I tested stopped at 16, on the same two small servers. [How I got there](#4-the-tests-from-16-emails-a-second-to-600)
- **Nothing in the email is ever opened or run,** and its text is never saved.
- **The points come from real emails:** more than 13,000 of them, phishing and honest.

![A made-up phishing email got 100 out of 100, with eight warning signs and the points of each one](docs/screenshots/02-scan-result.png)

| The assignment asks for | Where it is |
| --- | --- |
| Suspicious links, fake senders, wording, attachments, risk score | [The scan](#part-1-the-scan) |
| A script that reads an email file and prints a summary | [`app/scan.js`](app/scan.js), see [On your computer](#on-your-computer) |
| History of actions | [The history check](#part-1-the-scan), saved in Amazon RDS |
| A simple UI | The website, in [`app/public`](app/public) |
| Two EC2 instances and an Application Load Balancer | [The network](#part-2-the-network) |
| Availability, permissions, security, reliability | [The network](#part-2-the-network) and [What happens when something breaks](#what-happens-when-something-breaks) |
| Monitoring: healthy servers, CPU, requests, failures, logs | [Watching it](#5-watching-it) |
| Bonus: Gmail add-on | [The Gmail add-on](#6-the-gmail-add-on) |
| Bonus: performance | [The tests](#4-the-tests-from-16-emails-a-second-to-600) |
| Bonus: ElastiCache | Not built, and [here is why](#what-i-didnt-build) |

**Contents:** [1. An email's journey](#1-an-emails-journey) · [2. What each step costs](#2-what-each-step-costs) · [3. How long each step takes](#3-how-long-each-step-takes) · [4. The tests](#4-the-tests-from-16-emails-a-second-to-600) · [5. Watching it](#5-watching-it) · [6. The Gmail add-on](#6-the-gmail-add-on) · [7. Open the project](#7-open-the-project-step-by-step) · [8. The choices](#8-the-choices) · [9. Blacklists, points and sources](#9-blacklists-points-and-sources) · [10. Weak points and production](#10-weak-points-and-what-id-change-for-production)

---

## 1. An email's journey

### Part 1: the scan

![The scan in twelve steps: arrive, check that it is text, get a worker, read it, check the sender, links, wording and attachments, add points, check the links again with the live list, compare with the history, and give a score](docs/images/scan.png)

| Step | What happens | Why |
| --- | --- | --- |
| **1. It arrives** | It takes one of 40 places on the server. All of them together may hold 20 MB, and one email 10 MB. Only what really arrived counts, and an upload that takes over 90 seconds is stopped. When it's full, the visitor gets "We're very busy right now" | Emails wait in memory. A quick "no" is better than a server that falls for everyone, and a slow upload doesn't hold up the others |
| **2. Is it text?** | The website checks the file's name, and the server checks what's inside. A PDF, picture or zip is refused | A name can lie, and anyone can skip the website and send a file straight to the server |
| **3. It gets a worker** | Two workers (threads) start together with the app and wait for emails. Each scans one email at a time, with at most 5 seconds and 200 MB | No time is lost on starting a worker, and an email built to keep us busy can't freeze the server |
| **4. Read it** | [`postal-mime`](https://github.com/postalsys/postal-mime) splits it into sender, subject, text and attachments. Many emails have a plain version and an HTML one, and we check the words and links of both (http, https, www) | Every check needs different parts. A mail app shows only one version, so a scammer could hide the threats in the one we skip |
| **5. Sender** | Did the mail provider confirm the sender (SPF, DKIM, DMARC)? Does the address [copy a company's name](#how-we-catch-a-copied-name), like `paypa1`? Does "Netflix" write from Gmail? | Anyone can write any name in "From" |
| **6. Links** | Where does each one really go? A number instead of a name, a copied name, a hidden address, a shortener, a different site than the one shown. Compared with [our own lists](#what-we-look-for): 334 companies, 240 shorteners, 17 risky endings and free page services | We never open a link. Its address is enough |
| **7. Wording** | [Suspicious phrases](#what-we-look-for): pressure, threats, requests for private details, prizes and "dear customer" | In English and Hebrew, and partly in German, French, Spanish and Portuguese |
| **8. Attachments** | [Dangerous file types](#what-we-look-for): programs, documents with hidden code, web pages, and `invoice.pdf.exe` | We look only at the name, and never run anything |
| **9. Points** | Each sign adds points, [based on real emails](#where-the-points-come-from). The same kind counts only once | Ten bad links aren't ten reasons |
| **10. Links again: the live list** | The links are compared with [about 128,000 phishing sites](#what-we-look-for) that are online now. The list is downloaded again every 6 hours | It's big and keeps changing, so the server keeps one copy outside the workers, and checks it after they finish. No address from your email is sent to anyone |
| **11. History** | Did you already get phishing from this sender, or with this link? | The more you check, the more it knows. It learns only from your own checks |
| **12. Score** | The result is saved and shown. **30** is suspicious, and **60** is likely phishing. [How good is it?](#how-good-is-it) | Without the database you still get a score, only without the history |

**The fingerprint.** We save a short code made from the email (SHA-256) and not the email itself. The code can't be turned back into the email. It tells us that you scanned the same email twice, so it doesn't count against itself.

### Part 2: the network

![The road in AWS: browser or Gmail add-on, CloudFront, load balancer, two private servers in two zones, the database with a standby copy, and a NAT Gateway in each zone as the way out](docs/images/network.png)

| Stop | What it does | Who may connect to it |
| --- | --- | --- |
| **CloudFront** | Gives a free `https://` address and encrypts the visitor's part of the road. It keeps no copies, because every history is private | Everyone |
| **Load balancer** | Sends each request to the next healthy server. It asks each one "are you OK?" every 10 seconds | Only CloudFront's addresses, port 80 |
| **Two servers** (`t3.micro`) | Run our Docker container, one in each zone. They have no public address. Auto Scaling replaces a broken one | Only the load balancer, port 3000 |
| **Database** (PostgreSQL on RDS) | Keeps the history, encrypted. A standby copy in the other zone takes over by itself | Only the two servers, port 5432 |
| **NAT Gateway**, one in each zone | The servers' way out: download the image, get the password, send logs, refresh the live list | Nobody from outside |

**How it's protected**

- **No password in the code.** The servers get the database password from Secrets Manager, and AWS changes it every week. The app needs no restart.
- **No keys and no SSH.** Each server has an IAM role with only what it needs: one password, one image storage, one log group.
- **The rules name groups and not addresses,** so a new server works without changing anything.

**Why each zone has its own NAT Gateway.** A NAT Gateway lives in one zone. If both servers used the same one and its zone failed, the server in the other zone would lose its way out too:

- **No replacement.** Auto Scaling would start a new server, but it couldn't sign in to download our image, so the app would never start.
- **No history.** The app couldn't get the password for new database connections. People would still get a score, but it wouldn't be saved.
- **No logs,** exactly when I need them most.

With one in each zone, the zone that's left has everything it needs. [I tested it](#what-happens-when-something-breaks) by cutting off zone a. The second one costs about $1.22 a day while the project is on.

![Two app servers in two zones, and Grafana's server](docs/screenshots/16-ec2-servers.png)

![Both servers are healthy in the load balancer's target group](docs/screenshots/17-load-balancer-targets.png)

<sub>The deleted server in the first picture was a temporary one for the load test. It isn't part of the project. My account number is covered in the second.</sub>

---

## 2. What each step costs

![A day costs 5.27 dollars: two NAT Gateways 2.45, database 0.96, load balancer 0.81, two app servers 0.52, Grafana 0.26, CPU and memory numbers 0.18, disks and alarms 0.09](docs/images/cost.png)

Most of the money is for things that are simply **on**. What an email adds depends mainly on its **size**, so this is for small ones:

| Stop on the road | A day, just for being on | A million small emails |
| --- | --- | --- |
| CloudFront | $0 | $0.22 |
| Load balancer, with its two addresses | $0.81 | $0.11 |
| The scan itself, on two servers | $0.52 | Up to $0.04 for extra CPU |
| Database, two copies | $0.96 | Up to $0.43 for each month we keep them |
| Logs in CloudWatch | $0 | $0.29 |
| The way out (a NAT in each zone), mostly for those logs | $2.45 | $0.03 |

**Where these numbers come from:** I measured the sizes in a test with 460,000 small emails, and multiplied them by AWS's prices for Stockholm. 9 in 10 emails were 0.6 KB, and 1 in 10 was about 100 KB, so about 11 KB on average.

- **A million small emails cost about $1.30** at 300 a second. That includes about $0.20 for the hour that everything is on, and one month of keeping the results.
- **It would pass the $100 budget if it stayed on for a whole month** (about $160). So the project is split in two: I delete the expensive part when I finish, and the history stays.
- **Paused, it costs about $0.18 a day.**

---

## 3. How long each step takes

![A visitor waits 91 milliseconds. About 82 are the trip to Stockholm and back, and 9 are our server. Which step of the scan is slow depends on the email](docs/images/time.png)

| Step | Small phishing email, 0.6 KB | Newsletter, 60 links | 100 KB of text | 5 MB attachment |
| --- | --- | --- | --- | --- |
| Read it | 0.23 ms | 0.46 ms | 0.92 ms | **60.5 ms** |
| Sender | 0.04 ms | 0.07 ms | 0.05 ms | 0.08 ms |
| Links | 0.05 ms | **1.88 ms** | 0.02 ms | under 0.01 ms |
| Wording | 0.02 ms | 0.13 ms | **2.34 ms** | 0.01 ms |
| Attachments and points | 0.01 ms | under 0.01 ms | under 0.01 ms | 0.01 ms |
| Fingerprint and sites for the history | 0.02 ms | 0.07 ms | 0.08 ms | 11.6 ms |
| **The whole scan** | **0.5 ms** | **2.7 ms** | **3.6 ms** | **76 ms** |

**Where these numbers come from**

- **The table:** timed on my computer. The small AWS servers are slower.
- **91 ms and 9 ms:** measured on the real site in AWS, at up to 300 emails a second. 91 is what a visitor in Israel waits, and 9 is the time inside our server.

---

## 4. The tests: from 16 emails a second to 600

![Emails a second. For one minute: version 1.0.5 reached 16, 1.0.6 reached 300, 1.0.7 reached 500 and 1.0.8 reached 600. For five minutes: 1.0.6 failed even at 50, 1.0.7 held 300 but 3% weren't saved, and 1.0.8 held 300 with every result saved](docs/images/limit.png)

The first load test stopped at 16 emails a second, with the servers' CPU at 91%. Adding servers would have been the easy answer, but the assignment asks for two.
And a scan is small work, so why was the CPU full? I kept measuring, and found three different problems, one behind the other.

### Problem 1: we built a new workshop for every email

- **What I saw:** a scan took about 1 ms of CPU, but every email used about 120.
- **The reason:** each email got a new worker (a thread), which loaded all our code again. 99% of the work wasn't scanning.
- **The fix (1.0.6):** two workers start once and stay ready. A stuck one is replaced.
- **The result:** 300 a second for a minute, with the CPU at about 30%. But a minute was too short to see the next problem.

### Problem 2: the database went quiet, and new people were refused

- **What I saw:** later that evening, with about 100,000 results already saved, even 50 a second failed after 2.5 minutes. Both servers refused people in the same second, so it had to be something they share.
- **The reason:** I asked the database five times a second what it was doing. After many new rows, PostgreSQL studies the table again (`ANALYZE`), and that took 14 to 31 seconds. Emails that were already scanned kept their places while waiting to be saved.
- **The fix (1.0.7):** PostgreSQL studies 3,000 rows instead of 30,000. And an email gives up its place as soon as its scan ends, so a slow database doesn't block new scans.
- **The result:** 500 a second for a minute, and nobody was refused.

The order changed, shortened from [`app.js`](app/src/app.js). Before, the place was free only after the answer:

```js
const scanned = await runScan(req.body);
await history.findPast(...);              // a slow database stops here
await history.save(...);                  // or here
res.json(result);                         // only now the place is free
```

Now it's free right after the scan:

```js
const scanned = await runScan(req.body);
req.body = null;                          // let go of the big email
req.freePlace();                          // a new email may come in

await history.findPast(...);              // only the small result waits here
await history.save(...);
res.json(result);
```

### Problem 3: the test said 0% failed, and an alarm didn't agree

- **What I saw:** everyone got a score, but the `history-not-saved` alarm went off. 2,570 of 90,000 results weren't saved.
- **The reason:** PostgreSQL also tidies new rows (`VACUUM`). It waited until there were about 230 MB of them, and then froze for 5 to 8 seconds.
- **The fix (1.0.8):** it tidies after every 5,000 new rows, a little each time.
- **The result:** the same test again, and **all 90,001 were saved**.

```sql
ALTER TABLE scans SET (
  autovacuum_vacuum_insert_scale_factor = 0,
  autovacuum_vacuum_insert_threshold = 5000
);
```

### Then I pushed it until it broke

| Emails a second | How long | Refused | Got a score, but not saved |
| --- | --- | --- | --- |
| **300** | 5 minutes | 0 | **0** |
| 400 | 5 minutes | 0 | 0.5% |
| 600 | 1 minute | 0 | 0 |
| 600 | 5 minutes | 5 of 180,001 | 2% |
| 700 | 1 minute | 29 of 42,000 | 9% |
| 800 | 1 minute | 0 | 2% |
| **1,000** | stopped after 16 seconds | **7%** | 14% |
| 1,000, later that day | 1 minute, twice | 0.7% and 1.7% | 25% and 20% |

Even at 1,000 a second no server crashed. The ones it couldn't take got "We're very busy right now. Please try again in a moment", and after the test the site worked again by itself.

#### Why it breaks

**Emails arrive faster than they leave, so lines form.** Each line has a limit on purpose, because an endless line would fill the memory and make everyone wait.

![An email first takes one of 40 places to be scanned, then one of 200 places to be saved, and then one of 5 connections to the database. Without room in the first line it's refused, and without room in the second it gets a score that isn't saved](docs/images/break.png)

**1. Usually there's almost no line.** Our server answers in about 9 ms. Even with 500 emails a second on each server, only about 5 would be inside at the same moment (500 × 0.009).

**2. From 400 a second, saving falls behind.** Sometimes the database slows down for a second or two. At 600 a second, each server gets 300 new results every second. If saving stops, its 200 places are full in less than a second. The next people get their score, but it isn't saved.

**3. At 1,000, new emails are refused too.** Now the answers themselves were slow: half of them took over 339 ms and not 9. With 500 emails a second on each server, that's about 170 emails inside at once, in both lines together (500 × 0.339). The 40 places for scanning filled up, and 7% were refused.

The same test in CloudWatch:

![Requests per minute and response time during this test. The green line shows three hills: up to 800 a second, then 600, then 400. The small red bump is the 1,000 a second that broke it](docs/screenshots/12-cloudwatch-visitors.png)

On the left, the green hills are the one-minute tests up to 800 a second, then 5 minutes at 600, and 5 minutes at 400. The **small red bump** after the first hill is the 1,000: people who were refused. On the right, the answers were slowest at that same moment.

- **Why did 700 do worse than 800?** The database slows down in short bursts, and in that minute more emails arrived during one. I repeated both
speeds four times. 700 was worse twice and 800 was worse twice, so the difference was luck.
- **Would more database connections help?** I tried, and it got worse. The test is [below](#i-tried-10-connections-and-went-back-to-5).

#### The real bottleneck: the small database machine

CloudWatch showed the database's CPU at about 50%, but that's an average of a whole minute. So I sent 700 emails a second, four times for 3 minutes, and measured inside the database 4 times a second:

| Inside the database | Normal moment | During a pause |
| --- | --- | --- |
| CPU still free | 37% | **4%** |
| Busy with the operating system's own work | 24% | **56%** |
| Waiting for the disk | 34% | 28% |
| Busy with our questions | 5% | 13% |
| Results saved each second | 653 | **334** |

For about half a second at a time, the machine had almost nothing left, and 98% of the lost results were around those moments. Our questions were only a small part of its work. It's AWS's smallest database, with 2 cores and 1 GB of memory.

I first suspected PostgreSQL's housekeeping, so I turned it off and on during the same load. The pauses came either way, so that wasn't the reason.

This explains the results that weren't saved. The emails refused at 1,000 are a separate problem. I suspect the main part of our app, which receives every request alone, but I haven't proved it.

#### A big history makes it slower

My tests filled the history with 2.7 million results, almost 5 GB, and the same test got slower. So I compared that full history with one that started empty, in turns and on the same evening. Each round was 600, 700 and 800 emails a second, a minute each:

| | Full history | New history |
| --- | --- | --- |
| Results not saved, in each round | 8.9%, 4.8% | **2.3%, 1.5%** |
| Did it finish? | No, both rounds stopped at 700, because the slowest answers took over 2 seconds | Yes, both rounds |
| 300 a second for 5 minutes | 1.9% weren't saved | **All 87,001 were saved.** By then it had about 250,000 results |

- **So the numbers in this chapter are for a small history.** With millions of results it slows down earlier, but almost everyone still gets a score.
- **For real users, I'd delete old results after a fixed time.** It's good for privacy, and it keeps the site fast.

#### I tried 10 connections, and went back to 5

All the connections were busy while the database's CPU was only at about 50%, so more connections looked like the next fix. I tested it on the same evening, on the same database. Each round was 600, 700 and 800 emails a second, a minute each:

| Connections from each server | Results not saved, in each round | Together |
| --- | --- | --- |
| **5** | 5.9%, 1.7%, and after going back: 3.1%, 3.5% | **3.6%** |
| 10 | 15.9%, 15.9%, 16.5% | 16.2% |

- **10 was over 4 times worse.** Two of its three rounds also stopped early, because the slowest answers took over 2 seconds.
- **It wasn't luck or a tired database.** When I went back to 5, it was good again.
- **Why?** More connections don't add power to the database, only more work for the same small machine.
- **What I'd try next:** saving many results in one command, so the database has less to do.

<details open>
<summary><b>How the test works, and with which emails</b></summary>

- **The tool** is [k6](https://k6.io), running in Docker on my home computer, against the real site: CloudFront, load balancer, servers and database.
- **The emails are made up.** 9 in 10 are [`phishing.eml`](app/samples/phishing.eml) (0.6 KB). 1 in 10 is [`normal.eml`](app/samples/normal.eml) with harmless text added, up to about 100 KB.
- **New emails keep coming at the same speed, even when the site is slow,** as in real life. If the test waited for each answer, a slow site would get less work and look better than it is.
- **It stops by itself** when 5% fail, or when the slowest 5% take over 2 seconds. The first third of each step isn't judged.

The script is [`load-test/scans.js`](load-test/scans.js), and every run, including the failed ones, is in [`load-test/RESULTS.md`](load-test/RESULTS.md).
</details>

### What happens when something breaks

I broke things on purpose, on the real site:

| What I did | What visitors felt | How it was repaired |
| --- | --- | --- |
| Stopped the app on one server | 3 of 230 page loads failed, in the first 10 seconds | The load balancer stopped using it. AWS had a new server ready about 5 minutes after the crash |
| Switched the database to its standby copy, at 60 emails a second | Nobody was refused. Answers took about 3 seconds, and 480 of 3,359 weren't saved | By itself, after 22 seconds |
| Cut off zone a's way out, and then replaced the server in each zone | Everyone got a score. While only zone a's server was left, answers took 3 seconds and weren't saved | Zone b's new server was ready after 2 minutes, and saving worked again. Zone a's new server couldn't start |
| Released a new version during traffic | Nothing. All 606 requests worked | New servers start before the old ones stop |

---

## 5. Watching it

### The CloudWatch dashboard: start here

It opens in the browser with one link, and needs only a sign-in to the AWS account where the project runs. From `infra/app`:

```
terraform output -raw dashboard
```

![CloudWatch, overview: two healthy servers, failed requests, response time, 460,000 requests, CPU, memory, and six alarms](docs/screenshots/11-cloudwatch-overview.png)

These pictures are from the test that broke the site. The page answers the questions in the order I'd ask them:

| Question | Where to look |
| --- | --- |
| Is anything wrong right now? | Overview and alarms |
| Do requests arrive, and do they succeed? | Visitors: green worked, red and orange are our fault |
| Are the servers healthy, and is the CPU or memory full? | Servers |
| Is the database the slow part? | Database |
| What happened, and why? | Events and logs |

![CloudWatch, servers: healthy servers, CPU and memory](docs/screenshots/13-cloudwatch-servers.png)

![CloudWatch, database: CPU, open connections and free storage](docs/screenshots/14-cloudwatch-database.png)

![CloudWatch, events and logs: what AWS did and why, the app's errors, and every line the app writes](docs/screenshots/15-cloudwatch-events-and-logs.png)

**The app's logs** are in the CloudWatch log group `/phishing-check/app`, one JSON line for each request and each scan. They never contain the email's text.

### The six alarms

A dashboard helps only when somebody looks at it. An alarm watches one number every minute and sends an email when it's bad, and another when it's fine again.

| Alarm | Goes off when | Where to look first | Did it really go off? |
| --- | --- | --- | --- |
| `server-down` | Fewer than 2 healthy servers, for 2 minutes | The events: is AWS already starting a new one? | Yes, when I stopped the app on a server |
| `no-answer` | The load balancer got no proper answer from a server, even once | The servers' health, then the logs | Yes, in the same test |
| `app-errors` | Our app itself answered with an error, even once. "We're very busy" counts too | The logs | Yes, when the load tests were too fast |
| `history-not-saved` | Someone got a score that wasn't saved, even once | The database | Yes. It found [Problem 3](#problem-3-the-test-said-0-failed-and-an-alarm-didnt-agree) |
| `slow` | The slowest 5% take over 2 seconds, for 3 minutes | CPU, then the database | Not yet |
| `high-cpu` | The servers' average CPU is over 80%, for 5 minutes | How many requests arrive | Not yet. It reached 91% in the first load tests, but only for a minute |

- **Why do some wait and others don't?** One error already hurt someone, so one is enough. A short CPU peak hurts nobody, so it has to last 5 minutes. On a big site I'd use a percentage of the requests, and not a single error.
- **Why does `history-not-saved` read the logs?** Without the database the site still answers "OK", so the load balancer sees nothing wrong. Only our app knows, so CloudWatch counts its log line "history not saved".
- **What if there's no number at all?** No visitors means no errors, and that's fine. But no number for healthy servers means there are no servers, so that alarm goes off.
- **An alarm is slower than AWS itself.** When I stopped the app, the load balancer protected visitors within 20 seconds, and the alarms went off minutes later. AWS does the repair, and the alarm tells me to find out why it happened.

### Grafana: where it started, and now an extra

I built the dashboard in Grafana first. Its pages are easy to shape, it can show numbers from many tools, and many companies use it. But opening it takes a few more steps, so I built the same page in CloudWatch and made that one the main one.

Grafana has **no public address**. You reach it through a private tunnel, which needs an AWS sign-in and the [Session Manager plugin](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html):

1. In `infra/app`, run `terraform output -raw grafana`. It prints a command.
2. Run that command, and keep the window open.
3. Open <http://localhost:3001>.
4. Press Ctrl+C in the window to close the tunnel.

<details open>
<summary><b>See the Grafana dashboard</b></summary>

![Grafana during a load test: 211,596 requests, none failed, and the alarm that showed that some results weren't saved](docs/screenshots/06-grafana-load-test.png)
</details>

---

## 6. The Gmail add-on

Open an email in Gmail, click once, and the result appears beside it. It speaks Hebrew or English, like your Gmail.

![The add-on beside an open email, before the click. It says that nothing is sent until you click](docs/screenshots/18-gmail-add-on.png)

![The result inside Gmail: 95 out of 100, likely phishing, with four warning signs and their points](docs/screenshots/19-gmail-add-on-result.png)

**Why I built it this way**

| Choice | Instead of | Why |
| --- | --- | --- |
| It sends the email to the same server as the website | A second detector inside Google | One detector to improve and to test |
| It can read only the email you opened, and only after your click | "Sign in with Google" and access to the whole mailbox | If our server is ever hacked, nobody's mailbox is behind it |
| You paste two files into Google Apps Script | One click in Google's store | The store needs Google's review and a fixed address of our own |

**Why isn't it in Google's store?** Mainly because of the site's address:

- **The address isn't ours, and it changes.** CloudFront gives us a new one each time everything is deleted and created again, and it's written inside the add-on's code.
- **A new address means a new check.** When the home page's link changes, [Google verifies it again](https://support.google.com/cloud/answer/13464018), and users don't see the change until it's approved. A change only in the code isn't on [the store's list of changes that need a new review](https://developers.google.com/workspace/marketplace/manage-app-listing#trigger-review).
- **It takes time.** Google [estimates](https://support.google.com/cloud/answer/13463817) about 10 business days for a permission to read emails, and then [several more days](https://developers.google.com/workspace/marketplace/about-app-review) for the store's own review.

**To install it,** open the website, choose **Gmail add-on**, and follow the short walkthrough. The Copy buttons already put the site's address in both files. If the address changed, copy both files again.

---

## 7. Open the project, step by step

### What to install

| Program | Needed for | On Windows, in PowerShell |
| --- | --- | --- |
| [Git](https://git-scm.com/downloads) | Downloading the code. On Windows it includes Git Bash | `winget install --id Git.Git -e` |
| [Docker](https://www.docker.com/products/docker-desktop/) | Running the project. Open it once before you start | `winget install --id Docker.DockerDesktop -e` |
| [AWS CLI](https://aws.amazon.com/cli/) | Only for AWS | `winget install --id Amazon.AWSCLI -e` |
| [Terraform](https://developer.hashicorp.com/terraform/install) | Only for AWS | `winget install --id Hashicorp.Terraform -e` |

After installing, open a new terminal window, because the old one doesn't know the new programs. On a Mac or Linux, use the links.

### Download the code

```
git clone https://github.com/arielmz1234/Email-Phishing-Detector.git
cd Email-Phishing-Detector
```

Then choose: [on AWS](#on-aws), the full project, or [on your computer](#on-your-computer), the quick way.

### On AWS

This creates the real site: two servers, the load balancer, the database and the monitoring. It costs about $5 a day while it's on.

You need all four programs from [the list](#what-to-install).

| Step | Run | Good to know |
| --- | --- | --- |
| 1. Sign in | `aws login --region eu-north-1` | First open the AWS Console in your default browser. Then this command lets you choose that session. If it asks for a region, press Enter |
| 2. Make your own bucket | The [commands below](#step-2-your-own-bucket) | Once, in every AWS account except mine. Without it, step 4 fails |
| 3. Choose who gets the alarm emails | Create `infra/foundation/terraform.tfvars` with one line: `alert_email = "you@example.com"` | It stays out of Git. Without it, Terraform asks for the address |
| 4. Network and database | In `infra/foundation`: `terraform init`, then `terraform apply` | About 20 minutes, once |
| 5. Agree to get the alarm emails | Click the link in the email that AWS sent you | Without the click, no alarm emails arrive |
| 6. Upload the app | In `infra`: `bash push-image.sh 1.0.9` | A few minutes |
| 7. Servers, load balancer, monitoring | In `infra/app`: `terraform init`, then `terraform apply` | A few minutes |
| 8. Open the site, and choose [`phishing.eml`](app/samples/phishing.eml). It should get 100 | `terraform output -raw website` | New servers need a few minutes to start |
| 9. Open the dashboard | `terraform output -raw dashboard` | Numbers appear after a minute or two |

#### Step 2: your own bucket

Terraform keeps its notes about what it created in a private S3 bucket. The code has the name of my bucket, which only my account can open.
These commands create yours and write its name in the code. Run them together from the project's main folder, on Windows in Git Bash:

```
BUCKET=phishing-check-terraform-$RANDOM$RANDOM
aws s3api create-bucket --bucket $BUCKET --region eu-north-1 --create-bucket-configuration LocationConstraint=eu-north-1
aws s3api put-public-access-block --bucket $BUCKET --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-versioning --bucket $BUCKET --versioning-configuration Status=Enabled
perl -pi -e "s/phishing-check-terraform-5f38c848/$BUCKET/" infra/foundation/main.tf infra/app/main.tf
```

In an account that never used Auto Scaling, step 7 can fail once with "Access denied". Wait a minute, and run `terraform apply` again.

#### Watch it under load

This sends made-up emails to your site, 20 a second for 3 minutes and then 50. Run it from the project's main folder, in PowerShell on Windows, with your site's address:

```
docker run -it --rm -v "${PWD}/load-test:/project/load-test:ro" -v "${PWD}/app/samples:/project/app/samples:ro" -e SITE=https://YOUR-ADDRESS.cloudfront.net -e STEPS=20,50 -e SECONDS=180 grafana/k6:2.4.0 run /project/load-test/scans.js
```

Keep the dashboard open, and show the last 30 minutes. The numbers arrive a minute or two late. `Ctrl+C` stops the test.

#### When you finish

Delete everything, first `infra/app` and then `infra/foundation`, with `terraform destroy` in each.
The details, and how to pause and keep the history, are in [`infra/README.md`](infra/README.md).

### On your computer

The same website and database, without AWS and without paying. You need only Git and Docker. From the project's main folder:

```
docker compose up --build
```

Open <http://localhost:3000> and choose [`app/samples/phishing.eml`](app/samples/phishing.eml). It should get 100, and `normal.eml` should get 0.
Your history stays between runs. `docker compose down` stops everything, and `docker compose down -v` also deletes the history.

**Without the website,** with [Node.js](https://nodejs.org) 24, one command reads a file and prints a summary:

```
cd app
npm ci
node scan.js samples/phishing.eml
```

```
Verdict: Likely phishing (100/100)
From:    support@paypa1.example
Subject: Urgent: your account will be suspended

Indicators found: 8
  - The mail provider could not confirm that support@paypa1.example is real
  - Sender address support@paypa1.example imitates paypal
  - Link goes to a bare IP address (192.0.2.7) instead of a website name
  - ...
```

`npm test` runs the automatic tests. Eight of them need a database, and are skipped without one.

---

## 8. The choices

| Choice | Instead of | Why |
| --- | --- | --- |
| Node.js and Express | Python with Flask or FastAPI | A small app, in the language I know better (both would work the same) |
| A Docker image | Installing on each server | Both servers run exactly what I tested |
| Auto Scaling Group with exactly two servers | Two servers by hand | A broken server is replaced while I sleep |
| Private servers, with a NAT Gateway in each zone | Public servers, or one NAT for both zones | Nobody can reach the servers directly, and [when one zone fails, the other still has a way out](#part-2-the-network) |
| PostgreSQL on RDS | MySQL on RDS | It's comfortable for saving a list of warning signs that changes from email to email (both would work the same) |
| A standby copy of the database | A single copy | The history survives when a zone fails |
| CloudFront for HTTPS | A certificate on the load balancer | A free `https://` address without buying a domain |
| IAM roles, Secrets Manager, Session Manager | Keys, passwords in files, SSH | Amazon creates the keys and the password, keeps them safe and replaces them by itself. So there's no secret in our code to leak, and no open door |
| CloudWatch, with Grafana as an extra | Datadog | AWS already collects everything, and there's no other account |
| Two Terraform projects | One | The slow database is ready in advance, and the expensive part can be deleted every night |

### What I didn't build

| Idea | Why not |
| --- | --- |
| **ElastiCache** | A cache helps when the same thing is read again and again. Our slow part was **saving**, and a cache doesn't save for us. |
| **Automatic scaling** | I built it and it worked: a third server helped after about 5 minutes. I took it out, because the assignment asks for two servers, and the problem was in our code |
| **Kubernetes** | $73 a month before the first server, for one app |
| **Our own domain** | CloudFront's address is free. The price is that the address changes when everything is created again |

---

## 9. Blacklists, points and sources

### What we look for

| List | How big | Examples |
| --- | --- | --- |
| Phishing sites that are online now | About 128,000, refreshed every 6 hours | From [destroylist](https://github.com/phishdestroy/destroylist) |
| Companies that scammers copy | 334, with 430 real sites | PayPal, Microsoft, Netflix, banks, delivery companies, Israeli companies |
| Link shorteners | 240 | `bit.ly`, `tinyurl.com` |
| Website endings that are common in scams | 17 | `.top` `.xyz` `.icu` `.click` `.tk` `.zip` |
| Services where anyone can open a free page | About 3,600, from the [Public Suffix List](https://publicsuffix.org) | `name.web.app`, `name.github.io` |
| Free email services. Not a warning sign alone, only when the sender claims to be a company | 75 | "PayPal Support" from a `gmail.com` address |
| Suspicious phrases | 5 groups of patterns, each covers many sentences | "verify ... your account", "within 24 hours", "חשבונך ... ננעל" |

<details open>
<summary><b>All the dangerous file types and website endings</b></summary>

| Kind | Endings | Points |
| --- | --- | --- |
| Programs | `exe` `scr` `bat` `cmd` `com` `msi` `js` `vbs` `ps1` `jar` `lnk` `hta` `iso` `img` | 40 |
| Programs dressed as a document | `invoice.pdf.exe` | 50 |
| Web pages | `html` `htm` `svg` | 40 |
| Office files that can run code | `docm` `xlsm` `pptm` | 25 |
| Compressed files | `zip` `rar` `7z` | 5 |

Website endings: `gq` `tk` `cf` `ga` `ml` `icu` `sbs` `top` `cyou` `cfd` `click` `buzz` `vip` `xyz` `cam` `zip` `mov`.
They're at least 4 times more common in a list of 393,000 phishing sites than in the million most popular ones. `zip` and `mov` are there because they look like files.
</details>

### How we catch a copied name

`paypa1`, `rnicrosoft` and `netfilx` all need a different trick:

1. **Letters that look alike are swapped back:** `1` becomes `l`, `rn` becomes `m`, and the Russian `а` becomes `a`.
2. **Then we count spelling mistakes:** a letter that is wrong, missing, extra, or swapped with its neighbour (Damerau-Levenshtein).

| Company's name | What counts as a copy |
| --- | --- |
| Up to 5 letters | Only the exact word, because "visa" is inside "advisable" |
| 6 or 7 letters | One mistake, or the name inside a longer word |
| 8 or more | Two mistakes, if the first letter is right |

Real words are skipped, so "finance" isn't a bad copy of "binance".

#### How two names are compared

We look for the **fewest mistakes** that turn one name into the other. The code fills a small table, one letter at a time. Here is `paypla` against `paypal`:

| | start | p | a | y | p | a | l |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **start** | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
| **p** | 1 | 0 | 1 | 2 | 3 | 4 | 5 |
| **a** | 2 | 1 | 0 | 1 | 2 | 3 | 4 |
| **y** | 3 | 2 | 1 | 0 | 1 | 2 | 3 |
| **p** | 4 | 3 | 2 | 1 | **0** | 1 | 2 |
| **l** | 5 | 4 | 3 | 2 | 1 | 1 | 1 |
| **a** | 6 | 5 | 4 | 3 | 2 | 1 | **1** |

Each box says how many mistakes there are **up to that letter**. "payp" is the same in both, so its box is 0. The last two letters are swapped, and that's one mistake, so the answer in the last box is **1**. PayPal has 6 letters, one mistake is allowed, and it's caught.

**Why this way?** The simpler ways miss common tricks:

| Way to compare | `netfilx` (swapped) | `netflx` (missing letter) |
| --- | --- | --- |
| Letter by letter, in the same place | 2 mistakes, missed | Can't compare different lengths |
| Levenshtein, which doesn't know swaps | 2 mistakes, missed | 1 mistake, caught |
| **Damerau-Levenshtein, ours** | **1 mistake, caught** | **1 mistake, caught** |

**Why is it fast?** Most names are so different that we never fill the table. Each word is compared with 261 company names, and three quick checks save the work:

1. **Length.** If one name is much longer, it can't be a small mistake.
2. **Which letters they have.** The letters of each name are kept as one number, so comparing two names is one quick step. Too many different letters, and we move on.
3. **Stop early.** While filling the table, we stop as soon as there are too many mistakes.

| One word against all 261 names | Time |
| --- | --- |
| The full table every time | 340 millionths of a second |
| **With the three checks** | **5 millionths of a second, about 60 times faster** |

Fewer than 1 in 100 pairs reach the table. I timed this on my computer, with 462 words.

### Where the points come from

I first gave points by feeling, and that's hard to defend. So I took real phishing emails and honest emails, and counted how often each sign appears in both.
**The more typical a sign is of phishing, the more points it gets.** A sign that honest emails also have gets only a few.

| Sign | In phishing | In honest emails | Where it appears | Points |
| --- | --- | --- | --- | --- |
| Company's name, but another address | 6.95% | 0.25% | Almost only in phishing | 40 |
| Website ending common in scams | 3.20% | 0.03% | Almost only in phishing | 40 |
| Shortened link | 10.35% | 1.20% | Much more in phishing | 25 |
| "Act now" | 15.67% | 3.33% | More in phishing, but honest emails say it too | 20 |
| Link shows one site and goes to another | 5.05% | 3.58% | Almost the same in both, because newsletters do it too | 5 |

A few signs were too rare to count, or needed limits, and got points by judgment. The full table says which ones: [`POINTS.md`](app/src/data/POINTS.md).

### How good is it?

On real emails:

| Emails | How many | Got a warning | "Likely phishing" |
| --- | --- | --- | --- |
| Phishing, Nazario 2025 | 454 | 53.1% | 24.4% |
| Phishing, phishing_pot 2026 | 7,497 | 56.5% | 27.3% |
| Honest, public mailing lists 2026 | 3,112 | 1.2% | 0.1% |
| Honest, GitHub notifications in those lists | 709 | 100% | 3.0% |

**The test was fair,** because the emails that were used to calculate the points weren't used in the test.

**The GitHub notifications have their own row,** because all of them got a warning. The sender's name mentions GitHub, but they're sent from Apache's address, `git@apache.org`. A company's name with someone else's address is exactly what a scammer's email looks like, so the detector is wrong here.

The details are in [`POINTS.md`](app/src/data/POINTS.md#a-new-test-of-version-108).

**It misses almost half of the phishing emails, and it's better to say so.** I read 50 of the missed ones: 32 were casinos, prizes, dating and other advertising, and not fake logins.
Others are calm, with no threat and sometimes no link. We could warn about more of them, but then more honest emails would be called suspicious.

### Sources

| What | From |
| --- | --- |
| Phishing emails | [Nazario phishing corpus](https://monkey.org/~jose/phishing/) (CC BY 4.0), [phishing_pot](https://github.com/rf-peixoto/phishing_pot) (CC BY-NC 4.0) |
| Honest emails | Public mailing lists of [Apache](https://lists.apache.org) and [Python](https://mail.python.org/archives/), and newsletters from [Common Crawl](https://commoncrawl.org) |
| Phishing sites | [destroylist](https://github.com/phishdestroy/destroylist) (MIT), [phishunt.io](https://phishunt.io) (CC0), [a phishing dataset on Zenodo](https://zenodo.org/records/8041387) (CC BY 4.0) |
| Popular honest sites | [Tranco](https://tranco-list.eu) |
| Shorteners, free hosting, free email | [Apache SpamAssassin](https://spamassassin.apache.org/), [Public Suffix List](https://publicsuffix.org), [MISP](https://github.com/MISP/misp-warninglists) |

None of those emails are in this project. More about each list is in [`SOURCES.md`](app/src/data/SOURCES.md).

---

## 10. Weak points, and what I'd change for production

This project is built for a demo: easy to open, cheap, and easy to delete. For real users I'd change these things:

| Today | In production | Why |
| --- | --- | --- |
| Results are saved one by one | Saving many results together | In the load tests, saving was the first thing that couldn't keep up, and [more connections made it worse](#i-tried-10-connections-and-went-back-to-5) |
| The smallest database machine | A bigger one | It's [the first thing that runs out](#the-real-bottleneck-the-small-database-machine) |
| The app uses the database's main user | A smaller user, only for this table | If the app is hacked, less can be damaged |
| CloudFront's free address, which changes | A domain of our own | One link that never changes, for people and for the add-on |
| HTTPS up to CloudFront, and HTTP from there to the load balancer | A certificate for our domain on the load balancer too | The email is encrypted on the whole road to the load balancer |
| You paste the add-on's code | The add-on approved by Google, in its store | One click to install, and updates arrive by themselves |
| No privacy policy, and results are kept forever | A page that says what we save, and old results deleted after a fixed time | Google asks for the page, and people should know. And [a big history makes the site slower](#a-big-history-makes-it-slower) |
| A public GitHub repo, so you can read it | A private one, where every change is reviewed | Attackers could read our word lists and points, and write around them |
| I run the tests, upload the image and run Terraform by hand | GitHub Actions does it after every approved change | Nobody forgets a step |
| One AWS account for everything | One for testing and one for the real site | A mistake in a test can't hurt real users |
| Backups for 1 day, and a database that can be deleted | Backups for 30 days, and protection from deletion | The standby copy also copies mistakes, so it isn't a backup |
| Exactly two servers, as the assignment asks | Automatic scaling, from two and up | More visitors get more servers |
| Alarms go to my email | Alarms go to a phone, and to whoever is on duty | Nobody reads emails at 3 in the morning |

---

## What's in each folder

| Folder | What's inside |
| --- | --- |
| [`app`](app) | The server, the detector, the website, the add-on's code, and the tests |
| [`infra`](infra) | Terraform: `foundation` (network, database) and `app` (servers, load balancer, monitoring) |
| [`load-test`](load-test) | The load test and all its results |
| [`gmail-addon`](gmail-addon) | About the add-on, and how its pictures are drawn |
| [`docs`](docs) | The screenshots, the drawings, and the code that turns this README into a web page |

<sub>Made by Ariel M.</sub>
