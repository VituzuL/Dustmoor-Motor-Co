# Dustmoor Motor Co.: os dados de uma fábrica de motos, de ponta a ponta

[English](README.md) | **Português**

A **Dustmoor** fabrica motos custom old school. A empresa não existe. Eu a inventei para mostrar como trabalho com dados do começo ao fim: como o dado é coletado, limpo, testado, explicado e usado.

Todos os dados da empresa são gerados por código. Nenhum dado, nome, regra ou código de cliente ou empregador está neste repositório. O estudo de mercado é a única exceção: ele usa dados públicos do governo dos Estados Unidos.

[![A página inicial: a foto de uma moto acima de velocímetros com show rate, win rate e OEE](docs/img/home.jpg)](https://vituzul.github.io/Dustmoor-Motor-Co/?lang=pt)

**[Abrir o site](https://vituzul.github.io/Dustmoor-Motor-Co/?lang=pt)** em português ou inglês.

```mermaid
flowchart LR
  A[Anúncios, CRM e sensores da fábrica] --> B[Bronze: bruto]
  B --> C[Silver: limpo]
  C --> D[Gold: uma definição por métrica]
  D --> E{18 testes}
  E -- passa --> F[Site e Power BI]
  E -- passa --> G[Assistente de IA]
  E -- passa --> J[API REST]
  E -- falha --> H[Alerta, e a última versão boa continua no ar]
  C --> I[Previsão de falhas] --> F
```

## Projetos

| Pasta | O que mostra | Resultado |
|---|---|---|
| [01-data-platform](01-data-platform) | Modelo bronze, silver e gold em SQL | 18 de 18 testes de dados passam |
| [02-dashboards](02-dashboards) | Dashboards na web e em Power BI, com os mesmos gráficos em Deneb | 108 de 108 valores comparados são iguais |
| [03-ai-assistant](03-ai-assistant) | O Gasket responde com o número, a definição e o SQL | Só leitura, só a camada gold |
| [04-automations](04-automations) | Workflows do n8n: carregar anúncios, avisar sobre dado quebrado, postar os números do dia | 3 workflows prontos para importar |
| [05-predictive-maintenance](05-predictive-maintenance) | Um modelo que avisa antes de a máquina parar | Avisou antes de 16 de 20 falhas que nunca tinha visto |
| [06-data-health](06-data-health) | Incidentes criados de propósito, para ver qual teste percebe | 5 de 5 percebidos |
| [07-rest-api](07-rest-api) | Servidor FastAPI e um cliente que sobrevive a falhas | 15 testes |
| [08-cloud-warehouses](08-cloud-warehouses) | O mesmo modelo para Snowflake e Databricks | Mesmos totais numa execução local |
| [09-market-study](09-market-study) | Onde abrir a próxima loja? As regras vieram antes do teste | 2 de 2 ideias populares rejeitadas |

O site está em [`docs`](docs). O código e os READMEs de cada pasta estão em inglês. O do [Power BI](02-dashboards/power-bi/README.pt-BR.md) também está em português.

## O relatório em Power BI

[![Página de Marketing do relatório em Power BI: velocímetros, contadores, tendência, barras por canal, funil e tabela](docs/img/power-bi-marketing.jpg)](02-dashboards/power-bi/README.pt-BR.md)

O código escreve o relatório inteiro: modelo, 94 medidas DAX, páginas e gráficos. **[Ver as cinco páginas](02-dashboards/power-bi/README.pt-BR.md)**.

## Como rodar

Você precisa do Python 3.11 ou mais novo. Os testes também precisam do Node.js.

```bash
python -m venv .venv
.venv/Scripts/activate        # macOS e Linux: source .venv/bin/activate
pip install -r requirements.txt
python run_all.py
python -m pytest -q
python -m http.server 8000 --directory docs
```

Depois, abra http://localhost:8000.

## Decisões que eu defenderia numa revisão

- **Definir cada métrica uma vez só.** O site, o Power BI, o assistente e a API leem o mesmo arquivo, [`metrics.json`](02-dashboards/metrics.json).
- **Dividir somas, nunca tirar média de taxas.** A gold guarda as partes de cada taxa, então qualquer período ou filtro continua certo.
- **Corrigir o dado na origem.** Duplicatas e nomes são corrigidos na silver, não no gráfico.
- **Parar em vez de publicar um número errado.** Se um teste crítico falha, o site mantém os últimos dados bons.
- **Não confiar no SQL de um modelo de IA.** O assistente lê só a camada gold, sem escrita, arquivos ou rede.
- **Mostrar o que falhou.** A página de previsão mostra os alarmes falsos, e o estudo mantém as duas ideias rejeitadas.

## O que não está provado aqui

- O código de Snowflake e Databricks não rodou numa conta real.
- Os workflows do n8n não rodaram num servidor n8n real. Os testes rodam o código que está dentro deles.
- Os dados da empresa são simulados. Os resultados mostram o método, e não o que uma empresa real teria.

---

Feito por [Victor Luz Almeida](https://www.linkedin.com/in/victor-luz-almeida/), Senior Analytics Engineer. Foto de [Ryan Waring](https://unsplash.com/photos/black-bobber-motorcycle-inside-garage-MCRCX_b3l-s) no Unsplash, editada. A Dustmoor não fez aquela moto.
