# Website verification

For visitor reports use the private tracker database. Do not load the public portfolio to read counts.

For live website checks, start in a fresh tab at https://mranmay.github.io/?sitecheck=1 and include the sitecheck=1 query parameter on every direct navigation, including deep links, before loading a page. Close the test tab when done. Never use an unmarked live URL for automated checks, previews or screenshots. Give readers the ordinary clean links in messages.

The check session reads aggregate counts without recording visits, activity, location or messages. Use local mocks to test writes, the Personal gate or a deployment that does not yet include this opt-out. Never infer test traffic from shared IP addresses alone.
