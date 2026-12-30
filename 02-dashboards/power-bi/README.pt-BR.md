# A Dustmoor no Power BI

[English](README.md) | **Português**

Cinco páginas. O título de cada página é a pergunta que ela responde.

Abra o `Dustmoor.pbip` no Power BI Desktop e selecione **Atualizar**. Os dados estão dentro do projeto, então não há conexão para configurar. Os gráficos usam o Deneb, um visual certificado que o Desktop busca no AppSource. No Desktop, segure Ctrl ao clicar num botão de página.

O [`build_pbip.py`](build_pbip.py) escreve o projeto inteiro: o modelo em TMDL, o relatório em PBIR, 94 medidas DAX e as definições dos gráficos. Uma mudança em [`metrics.json`](../metrics.json) ou em [`specs`](../specs) chega ao site e ao Power BI com um comando.

Comparei 108 valores das medidas DAX com os mesmos valores do site. Todos são iguais.

## As páginas

### Overview: como vai a Dustmoor?

![Overview: velocímetros de show rate, win rate e OEE, quatro contadores, receita no tempo e por canal, vendas por modelo e um calendário de agendamentos](../../docs/img/power-bi-overview.jpg)

Os velocímetros mostram as taxas, e os contadores mostram os totais. A marca na borda do velocímetro é o período anterior.

### Marketing: quais canais trazem compradores?

![Marketing: taxa de agendamento e show rate, oito contadores, leads no tempo e por canal, o funil e uma tabela de canais](../../docs/img/power-bi-marketing.jpg)

Um seletor muda a métrica da tendência e das barras. A tabela mantém os números exatos ao lado dos gráficos.

### Sales: a visita à loja vira pedido?

![Sales: show rate e win rate, três contadores, win rate no tempo e por vendedor, e uma tabela de vendedores](../../docs/img/power-bi-sales.jpg)

A venda conta no dia da reunião dela, então cada taxa compara as mesmas reuniões. As últimas semanas ficam baixas porque as reuniões recentes ainda podem fechar.

### Factory: onde a oficina perde tempo?

![Factory: OEE e as suas três partes, motos produzidas, tempo parado, para onde vai o tempo planejado e por que as linhas param](../../docs/img/power-bi-factory.jpg)

O OEE vem com as suas três partes. A cascata mostra quanto tempo planejado cada perda leva.

### Metric guide: o que cada número significa?

![Metric guide: uma tabela com o significado, a fórmula, a direção boa e a tabela de origem de cada métrica](../../docs/img/power-bi-guide.jpg)

Uma definição por métrica, do mesmo arquivo que gera as medidas.
