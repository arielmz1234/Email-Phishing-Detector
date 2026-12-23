# Gmail add-on

Checks the open email with one click, using the same server as the website.

1. Open https://script.google.com and create a new project.
2. In **Project Settings**, turn on **Show "appsscript.json" manifest file in editor**.
3. Copy `Code.gs` and `appsscript.json` into the project.
4. In **Project Settings** > **Script Properties**, add `SERVER_URL` with the website's `https://` address.
5. Choose **Deploy** > **Test deployments** > **Install**, then refresh Gmail and open an email.

Use only made-up emails. The address has to start with `https://`, but the last step, from CloudFront to the
load balancer, isn't encrypted. That needs a domain name of our own.

Tests: `node --test gmail-addon/Code.test.js`
