# Gasket, the data assistant

There are two versions:

| Version | How it works |
|---|---|
| Website demo | Follows rules in the browser. It needs no key and has no AI model. |
| [`gasket.py`](gasket.py) | Uses Claude, which writes SQL, reads the result and answers. |

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
python 03-ai-assistant/gasket.py "Which channel brought the most wins in November 2026?"
```

Claude API calls cost money.

## Safety

The model writes the SQL, so [`warehouse.py`](warehouse.py) treats it as untrusted. It accepts one `SELECT` at a time, on gold tables only, in a read-only connection without files or network. It returns at most 200 rows. The tests try 18 ways to break these rules.
