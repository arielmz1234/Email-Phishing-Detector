# Where these lists come from

| File | Source |
| --- | --- |
| `phrases.json` | Our own patterns. Some come from the first list we wrote and from common scams we know. Others come from comparing real phishing emails with normal ones, see [POINTS.md](POINTS.md). The Hebrew ones are written by hand, because the collections have no Hebrew. |
| `shortLinks.json` | [Apache SpamAssassin](https://spamassassin.apache.org/) (`25_url_shortener.cf`), Apache License 2.0. Taken out: addresses that always lead to one known site, like youtu.be. |
| `realBrandSites.json` | The 100,000 most popular websites ([Tranco](https://tranco-list.eu)) with a brand from `brands.json` in their name, without known phishing sites, and checked by hand. |
| `brands.json`, `commonSites.json` | Our own. |
| `points.json` | Calculated from real emails, see [POINTS.md](POINTS.md). |

The list of phishing sites that are online now isn't here. The server downloads it every six hours from
[destroylist](https://github.com/phishdestroy/destroylist) (MIT License), see `knownSites.js`.
Services where anyone can open a page come from the [Public Suffix List](https://publicsuffix.org),
through the `tldts` package (MIT License).
