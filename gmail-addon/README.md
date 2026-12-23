# Gmail add-on

Checks the open email with one click, using the same server as the website. It speaks Hebrew or
English, following Gmail's language.

**To install it,** open the website, choose **Gmail add-on**, and follow the walkthrough. Its Copy
buttons fill in the website's address. After the servers are deleted and created again, the address
changes, so copy both files again.

Use only made-up emails. The email is encrypted on its way to CloudFront, but not from there to the
load balancer. That needs a domain name of our own.

| What | Where |
|---|---|
| The add-on's code and settings | `app/public/gmail-addon/`, so the website can offer them |
| Its tests | `app/test/gmailAddon.test.cjs` |
| Its pictures | `python gmail-addon/draw-pictures.py` draws them again (needs Chrome and Pillow) |
