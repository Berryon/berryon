# 006 The API reports completed generations to GA4

The browser used to send `generation_completed` when it saw a canvas task change to succeeded.
Tasks that finished after the page closed were lost, public tools used a different event, and
restored results could be counted again.

`generation_tasks` is the only place every surface and execution engine writes a success, so the
API reports from that table. When `GA_MEASUREMENT_ID` and `GA_API_SECRET` are both set, a sweep
runs each minute and sends `generation_completed` for every task that succeeded in the last 24
hours and has no `analytics_reported_at`.

- The claim commits before the request because GA4 cannot deduplicate a repeated event. An error
  releases the claim. A crash between the two loses one event, which is better than counting twice.
- A signed-in POST stores the browser's GA client and session IDs on the user, so a task that
  finishes later is credited to the visit that started it. A POST without GA cookies clears the
  stored IDs, so blocking or deleting the cookies also stops server reports. Impersonated sessions
  are ignored.
- Users without GA cookies are not reported. The table remains the complete record, and GA4 is
  only used to split results by traffic source.
- `berryon` provider rows place a logo on an existing image. They are not generations.
- Send errors log only the error name, since the request URL contains the API secret.

The browser sends `generation_result_viewed` when a result finished in the last 24 hours first
appears in that browser. A completion without a view means the user left before seeing it.

App routes load a fallback shell without GA, and React inserts the GA script afterwards. Browsers
do not run inline scripts inserted that way, so opening `/app` or a canvas directly sent no events.
`GoogleAnalytics` now configures `gtag` itself when the inline script did not run.
