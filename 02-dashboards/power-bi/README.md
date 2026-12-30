# Dustmoor in Power BI

**English** | [Português](README.pt-BR.md)

Five pages. The title of each page is the question that it answers.

Open `Dustmoor.pbip` in Power BI Desktop and select **Refresh**. The data is inside the project, so there is no connection to set up. The charts use Deneb, a certified visual that Desktop gets from AppSource. In Desktop, hold Ctrl when you select a page button.

[`build_pbip.py`](build_pbip.py) writes the whole project: the model in TMDL, the report in PBIR, 94 DAX measures and the chart specs. A change in [`metrics.json`](../metrics.json) or in [`specs`](../specs) reaches the site and Power BI with one command.

I compared 108 values from the DAX measures with the same values on the site. All of them are equal.

## The pages

### Overview: How is Dustmoor running?

![Overview: gauges for show rate, win rate and OEE, four counters, revenue over time and by channel, sales by model and a calendar of bookings](../../docs/img/power-bi-overview.jpg)

Gauges hold the rates and counters hold the totals. The pointer on the edge of a gauge is the period before.

### Marketing: Which channels bring buyers?

![Marketing: booking rate and show rate, eight counters, leads over time and by channel, the funnel and a table of channels](../../docs/img/power-bi-marketing.jpg)

One picker changes the metric in the trend and in the bars. The table keeps the exact numbers next to the charts.

### Sales: Do shop visits become orders?

![Sales: show rate and win rate, three counters, win rate over time and by sales rep, and a table of sales reps](../../docs/img/power-bi-sales.jpg)

A win counts on the day of its meeting, so each rate compares the same meetings. The last weeks are low because recent meetings can still close.

### Factory: Where does the shop lose time?

![Factory: OEE and its three parts, motorcycles built, downtime, where planned time goes and why the lines stop](../../docs/img/power-bi-factory.jpg)

OEE comes with its three parts. The waterfall shows how much planned time each loss takes.

### Metric guide: What does each number mean?

![Metric guide: a table with the meaning, formula, good direction and source table of each metric](../../docs/img/power-bi-guide.jpg)

One definition per metric, from the same file that the measures come from.
