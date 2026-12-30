# n8n automations

| File | Job | Protection |
|---|---|---|
| `ads-to-warehouse.json` | Loads the last 3 days of ads every morning | Drops repeated rows and stops on bad ones |
| `data-health-alert.json` | Checks the tests every 15 minutes | Posts only when something breaks or recovers |
| `daily-kpi-post.json` | Posts the daily numbers | Shows n/a when a rate has no base |

To use one, import the file in n8n, add your credentials and replace the `example.com` addresses and the Slack channel. The workflows arrive inactive.

The automated tests run the code inside each workflow with good and bad input. They do not call n8n, Slack or an ad platform.
