# Where these lists come from

| File | Source |
| --- | --- |
| `phrases.json` | Our own patterns. Some come from the first list we wrote and from common scams we know. Others come from comparing real phishing emails with normal ones, see [POINTS.md](POINTS.md). The Hebrew ones are written by hand, because the collections have no Hebrew. |
| `shortLinks.json` | [Apache SpamAssassin](https://spamassassin.apache.org/) (`25_url_shortener.cf`), Apache License 2.0. Taken out: addresses that always lead to one known site, like youtu.be. |
| `brands.json` | 334 companies and 430 of their real sites, plus five longer names like "chasebank". We chose them by counting names in 128,000 live phishing sites ([destroylist](https://github.com/phishdestroy/destroylist), MIT), and by looking at the companies that [phishunt.io](https://phishunt.io) (CC0) and a [phishing dataset on Zenodo](https://zenodo.org/records/8041387) (CC BY 4.0) follow, plus known Israeli ones. The new sites were compared with the million most popular ones ([Tranco](https://tranco-list.eu)). |
| `realBrandSites.json` | Honest sites with a brand in their name, like zalando.fr. They're popular ([Tranco](https://tranco-list.eu)) and not known as phishing. Those from the top 100,000 were also checked by eye. |
| `realWords.json` | Real words and names that look like a misspelled brand, like "finance" (binance) and "Trevor" (trezor). From the names of the 300,000 most popular sites, checked by eye, and from lists of [people's names](https://github.com/smashew/NameDatabases). |
| `freeMail.json` | The best known email services where anyone can open an address, chosen from a list by [MISP](https://github.com/MISP/misp-warninglists) (CC0). |
| `commonSites.json` | Our own. |
| `points.json` | Calculated from real emails, see [POINTS.md](POINTS.md). |

The list of phishing sites that are online now isn't here. The server downloads it every six hours from
[destroylist](https://github.com/phishdestroy/destroylist) (MIT License), see `knownSites.js`.
Services where anyone can open a page come from the [Public Suffix List](https://publicsuffix.org),
through the `tldts` package (MIT License).

## How strict is the name comparison?

Measured on 25 December 2026. The normal sites here are 100,000 from places 300,001 to 600,000 in Tranco, which we didn't
use to build the lists. Some of them really are copies, so the real share of false alarms is lower.

| Comparison | Phishing sites found | Normal sites accused |
| --- | --- | --- |
| Before: 42 brands, one mistake | 3.6% | 0.14% |
| 334 brands, one mistake | 15.9% | 0.55% |
| **Chosen: one mistake, and two from 8 letters if the first letter is right** | **16.3%** | **0.61%** |
| The same, but two mistakes already from 7 letters | 16.5% | 0.74% |

After taking out names that are parts of ordinary words, the chosen one finds 15.4% and accuses 0.52%.
Most phishing sites have no company's name in their address, so no comparison of names can find them.
