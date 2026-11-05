# Closed test for recommendation relevance

Use the isolated candidate. Give each consenting tester an anonymous case ID. Record the candidate commit, scoring version and entry path. Keep personal profile text, contact information and purchase details out of the evaluation record.

1. Before showing any results, ask the tester which places they would seriously consider, which places they have ruled out, and what makes each a fit or a dealbreaker. Allow an empty list. Record these judgments before running the ranking. Keep them separate from the inputs the app actually receives.
2. Have the tester complete the normal quiz or profile flow. Record the confirmed structured preferences and whether the app offered a way to express each stated dealbreaker. Check that going back preserves their answers. Record omissions and reversals separately from ranking problems.
3. Shuffle the top five together with two dataset places outside the top five selected before reviewing the output. Hide rank and score. For each place ask whether they would seriously consider it, rule it out, or need more information. Ask for one reason. An unfamiliar place may still be a good recommendation. Count an unsure answer separately.
4. Reveal the order, scores, current-city comparison and reasons. Record each factual error or claim that conflicts with the displayed scores. If a rejected place appeared, distinguish an expressed constraint the engine ignored from a preference the application never collected.
5. Report each tester's number of seriously considered, ruled-out and unsure places among the top five, and how many of their predeclared shortlist were in the dataset and recovered. Report denominators, entry path and missing judgments. Compare with the two comparison places. Keep the original judgments fixed when comparing candidate versions.

Treat a false better-than-current claim or an ignored explicit hard exclusion as a release blocker. Use fresh, consenting testers for a repeat round after tuning on earlier feedback. Keep the launch hold in place while relevance evidence or purchase-to-results validation is incomplete.

To prepare step 3, assign the anonymous case code before running the quiz. From the candidate checkout, run `python3 audits/relevance/ballot.py --case CODE ID1 ID2 ID3 ID4 ID5` with the five actual result IDs in ranked order. Give the tester only the printed ballot. Keep the ranked IDs separately for analysis. Reusing the same code and ranked IDs reproduces the ballot with the same dataset and Python version.
