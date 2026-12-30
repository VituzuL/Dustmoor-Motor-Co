# Dustmoor in Power BI

![Overview page of the report](../../docs/img/power-bi-overview.jpg)

Open `Dustmoor.pbip` in Power BI Desktop and select **Refresh**. The data is inside the project, so there is no connection to set up. The charts use Deneb, a certified visual that Desktop gets from AppSource. In Desktop, hold Ctrl when you select a page button.

[`build_pbip.py`](build_pbip.py) writes the whole project: the model in TMDL, the report in PBIR, 94 DAX measures and the chart specs. A change in [`metrics.json`](../metrics.json) or in [`specs`](../specs) reaches the site and Power BI with one command.

I compared 108 values from the DAX measures with the same values on the site. All of them are equal.
