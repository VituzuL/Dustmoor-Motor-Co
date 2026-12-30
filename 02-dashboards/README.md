# Dashboards

The same five pages exist twice: on the [website](../docs) and in [Power BI](power-bi).

- Each page answers one question, which is its title.
- Select a gauge or a counter to change the charts. Select a bar to filter the page.
- Every number compares with the period before of the same length. The period can be a preset or your own dates.
- Green is better, red is worse and yellow is about the same. The color follows the meaning: a rise in cost is red.

| File | Job |
|---|---|
| [`metrics.json`](metrics.json) | The 27 metrics: name, meaning, formula and good direction |
| [`specs`](specs) | The charts, in Vega-Lite and Vega. The site and Deneb in Power BI draw the same files |
| [`export.py`](export.py) | Writes `docs/data.js` from the gold layer |
| [`power-bi`](power-bi) | The Power BI project and the script that writes it |

The site has no framework and no build step. [`docs/pt.js`](../docs/pt.js) holds the Portuguese version.
