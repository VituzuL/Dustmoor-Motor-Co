# Protocol: in which U.S. states will the number of motorcycles grow?

Written on December 30, 2026, after a look at the data up to 2010 and **before** any look at the test years. The commit
that adds this file comes before the commit that adds the results.

**1. Problem.** Dustmoor wants to open its next dealer in a state where the number of motorcycles will grow. Across the 50
states and D.C., is a signal known today related to the growth of registered motorcycles in the next three years?

**2. Type of study.** Descriptive, on records that already exist. It can show an association and a forecast. It cannot show a cause.

**3. Why it could work.**
- *Empty markets.* Vehicle ownership tends to slow down near a saturation level, so places with few vehicles per person have
  more room (Dargay, Gately and Sommer, 2007, *The Energy Journal* 28(4), 143-170). That study is about countries and all
  vehicles. To apply it to states and motorcycles is our assumption.
- *Growth continues.* Buyers imitate other buyers, so adoption spreads in waves (Bass, 1969, *Management Science* 15(5),
  215-227). That study is about first purchases of new products. To apply it here is our assumption too.

**4. Hypotheses.**
- H1: states with fewer motorcycles per 1,000 other vehicles grow more in the next three years.
- H2: states that grew more in the last three years grow more in the next three years.

**5. Variables.**

| Role | Variable | Definition |
|---|---|---|
| Outcome | Growth | Registered motorcycles in year t+3 divided by year t, minus 1 |
| Signal of H1 | Share | Motorcycles per 1,000 cars, buses and trucks in year t-1 |
| Signal of H2 | Past growth | Log of motorcycles in year t-1 divided by year t-4 |
| Control | Bad counts | A state leaves a window if its count moved more than 30% (log) in any single year of the window |

The signal stops at t-1 and the growth starts at t. Without this gap, one bad count in year t would lower the signal
and raise the growth at the same time, and H1 would look right by mistake.

**6. What rejects a hypothesis.** Any one of these: the mean rank correlation of the three test windows is below 0.20; one
window has a correlation of zero or less; the p-value from 5,000 shuffles is above 0.025 (0.05 divided by two hypotheses).

**7. Rival rule.** "Every state grows the same." The ten states that a rule picks must grow more than the median state.

**8. Test plan.** Discovery used the windows that start in 1996, 1999, 2002 and 2005. The mean correlation there was 0.07 for H1
and 0.23 for H2, so H2 is the favorite. The test uses 2012-2015, 2015-2018 and 2018-2021. The federal definition of
a motorcycle changed in 2011, so no test window starts before 2012. The test stops in 2021, because the
2022 and 2023 numbers are federal estimates and not state reports.

**9. Limits.** U.S. states only. Registered is not the same as sold or ridden. The control in section 5 also looks at the growth years, so
the results also show a run with every state. A state can be a good forecast and still a bad place for a dealer.
