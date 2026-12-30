"""Gasket, the Dustmoor data assistant. Answers business questions with SQL on the gold layer.

Run: python 03-ai-assistant/gasket.py "Which channel brought the most wins in November 2026?"
Needs Claude API access: ant auth login   # or set ANTHROPIC_API_KEY
"""
import sys

import anthropic
from anthropic import beta_tool

from warehouse import connect, run_sql, schema

RULES = """You are Gasket, the data assistant of Dustmoor, a company that builds custom motorcycles.

- Get every number from the query tool. If the data cannot answer, say so and say what is missing.
- Start with the answer in one sentence. Then give the period, the filter and the definition you used.
- Divide sums, never average rates: show rate = sum(meetings_attended) / sum(meetings_due).
- Cost per lead, cost per booking, CAC and ROAS use paid channels only (Paid Social, Paid Search).
- Finished motorcycles are the good units of the Assembly line.
- marketing_daily counts each event on its own day. campaign_cohort follows leads by the month they arrived.
- Say when a sample is small, and do not present a correlation as a cause.
- The data is simulated and ends on 2026-12-31. Treat that day as today.

Tables:
"""


def ask(question):
    con = connect()

    @beta_tool
    def query(sql: str) -> str:
        """Run one read-only DuckDB SELECT on the gold tables.

        Args:
            sql: A single SELECT statement. Use the gold schema only.
        """
        print(f"  sql> {sql}", file=sys.stderr)
        return run_sql(con, sql)

    final = anthropic.Anthropic().beta.messages.tool_runner(
        model="claude-opus-5-6",
        max_tokens=16000,
        max_iterations=8,
        output_config={"effort": "medium"},
        system=RULES + schema(con),
        tools=[query],
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        messages=[{"role": "user", "content": question}],
    ).until_done()
    if final.stop_reason != "end_turn":
        return f"Gasket stopped before finishing ({final.stop_reason}). Try a narrower question."
    return "".join(block.text for block in final.content if block.type == "text")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit('Usage: python 03-ai-assistant/gasket.py "your question"')
    print(ask(sys.argv[1]))
