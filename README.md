# AI answer checker

Score what an AI assistant told customers, settle disagreements between reviewers and see what to fix.

**[Try the live demo](https://answer-check-demo.steven-cc4.workers.dev)** (a two-minute narrated video is at the top of the page)

[![The demo's main screen](screenshots/desktop.png)](https://answer-check-demo.steven-cc4.workers.dev)

## The problem

A website chat helper answers customers all day, and the owner often learns it got something wrong when a customer complains.

## What it does

- Shows each answer beside the shop's own facts, with three marks: pass, fail, not sure
- Compares your marks with two other reviewers
- Asks for a decision, with a reason, wherever people disagree
- Shows how many answers are safe to send and the most common problem
- Downloads the results as a spreadsheet

## What is real and what is simulated

The business is made up. Your marks stay in your browser.

| Part | State |
|---|---|
| Scoring, comparison, decisions, results, CSV download | Real, and all in the visitor's browser |
| The assistant and its 12 answers | Written in advance. No AI runs |
| The two other reviewers | Made up |

## How it is built

- `public/scoring.js`: the scoring rules, including Fleiss' kappa for agreement
- `public/data.js`: the sample questions, answers and shop facts
- `public/app.js`: the page, in plain JavaScript with no framework

## Run it

Needs [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm start
```

Then open http://localhost:4410.

## Test it

The browser tests use Microsoft Edge. Stop the running copy first.

```
npm test
```

## More

[See my other demos](https://stevenjirjisportfolio-d30rdy6d3p.live-website.com/) or [find me on Upwork](https://www.upwork.com/freelancers/~01fefd062f114e8558).
