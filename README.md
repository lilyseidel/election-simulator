# Same ballots

**One electorate, eleven ways to count it.** Same ballots is an interactive election simulator. 17,835 simulated voters rank fictional candidates, and you see how the winner changes with the counting rule while the ballots stay the same.

**[Open the live site](https://lilyseidel.github.io/election-simulator/)**

A student-led project by a public policy undergraduate.

## What you can do

- Drag candidates across a map of opinions, or tap the lawn to gather a new crowd of voters.
- Fill **one seat** at the White House: most votes, two-round runoff, ranked choice, head to head, approval, or points by rank.
- Fill **435 seats** at the Capitol: districts with most votes, districts with ranked choice, five-seat districts, mixed member, or proportional.
- Compare every rule side by side.

In the opening scenario, each of the four candidates wins under at least one rule.

## How it works

| File | Job |
|---|---|
| `engine.js` | All the vote counting. No graphics code. |
| `app.js` | Controls, scrolling and the type that stretches to show results |
| `stage.js` | The 3D scene, camera and voters |
| `buildings.js` | The White House, Capitol and city |
| `person.js` | The figure and wheel in the About section |
| `ink.js` | Lighting and surface shaders |

There is no build step. The page loads [three.js](https://threejs.org) from jsDelivr and two typefaces, Anybody and Geist, from Google Fonts.

## Run it on your computer

```
npm start
```

Opening `index.html` directly won't work, because browsers block JavaScript modules on `file://` pages.

## Test the counting

```
npm test
```

The tests check the rules against known textbook elections, including the Tennessee capital example and a Condorcet cycle.

## What the model leaves out

Voters are honest, everyone turns out, and opinions cover only two issues. Districts are equal groups of voters, not real maps, so gerrymandering isn't included. The candidates are named after trees and stand for no one.

## Credits

Directed by a student and built with Claude. This is an independent project. It doesn't speak for any office, campaign or school.
