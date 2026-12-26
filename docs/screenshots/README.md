# Screenshots

Pictures 1 to 10 are from 25 December 2026, and 11 to 15 from 26 December. Every email in them is made up.

| Picture | What it shows |
| --- | --- |
| `01-website.png` | The home page |
| `02-scan-result.png` | A phishing email with 8 warning signs, on the real site |
| `03-history.png` | The history that only this browser can see |
| `04-gmail-add-on-example.png` | The website's drawing of the Gmail add-on. It isn't a real Gmail screenshot |
| `05-how-it-works.png` | The five checks |
| `06-grafana-load-test.png` | Grafana during the load test: 211,596 requests, no failed ones, and the alarm that showed that some scans weren't saved |
| `07-cloudwatch-graphs.png` | The same half hour, drawn by CloudWatch from our dashboard's graphs. It isn't a picture of the AWS page |
| `08-healthy-servers.png` | Two healthy servers in two zones, from the AWS command line |
| `09-database.png` | The database with its standby copy in another zone, encrypted and not public |
| `10-alarms.png` | The six alarms |
| `11-cloudwatch-overview.png` | The CloudWatch dashboard in the AWS Console, after the test that found the limit: 460,000 requests, about 1,060 refused, and the alarm for unsaved scans |
| `12-cloudwatch-visitors.png` | The same test: requests per minute and response time. The small red bump is the 1,000 a second that broke it |
| `13-cloudwatch-servers.png` | Healthy servers, CPU (up to about 64%) and memory (about 50%) |
| `14-cloudwatch-database.png` | The database: CPU up to about 50%, and all 10 connections open |
| `15-cloudwatch-events-and-logs.png` | What AWS did, the app's errors with their reason, and every line the app writes |

Still missing: the EC2 and load balancer pages in the AWS Console, and the add-on in real Gmail.
