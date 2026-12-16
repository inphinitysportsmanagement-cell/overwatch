// Turns a picks file into public/games.json, the daily games for Guess the Lean.
//   node games/build.js games/picks-2026-12-16.txt path/to/edition.json
// The first day comes from the file name; days already in games.json are kept, so run it again with new picks to add more.
const fs = require('fs'), path = require('path');
const [picksFile, editionFile] = process.argv.slice(2);
const out = path.join(__dirname, '../public/games.json');
const e = JSON.parse(fs.readFileSync(editionFile, 'utf8'));
const all = [...e.articles, ...(e.spin || []).flatMap(c => c.outlets)];
const rated = Object.fromEntries(e.sources.map(s => [s.name, s.rated || '']));
const days = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')).days : {};
const first = new Date(picksFile.match(/\d{4}-\d\d-\d\d/)[0] + 'T12:00:00Z');
const blocks = fs.readFileSync(picksFile, 'utf8').split('\n').filter(l => !l.startsWith('#')).join('\n').trim().split(/\n\s*\n/);
blocks.forEach((b, i) => {
  const items = b.split('\n').map(l => {
    const [source, start] = l.split(' | ');
    const a = all.find(x => x.source === source && x.title.startsWith(start) && x.lean);
    if (!a) throw new Error('No rated story for: ' + l);
    return { title: a.title, source: a.source, lean: a.lean, rated: a.rated || rated[a.source] || '', link: a.link, date: new Date(a.published).toISOString().slice(0, 10) };
  });
  if (new Set(items.map(x => x.source)).size !== items.length) throw new Error(`Day ${i + 1} uses an outlet twice`);
  if (items.length !== 5) throw new Error(`Day ${i + 1} has ${items.length} headlines, not 5`);
  days[new Date(first.getTime() + i * 864e5).toISOString().slice(0, 10)] = items;
});
fs.writeFileSync(out, JSON.stringify({ start: Object.keys(days).sort()[0], days }, null, 1));
for (const [d, it] of Object.entries(days)) console.log(d, it.map(x => /left/.test(x.lean) ? 'L' : /right/.test(x.lean) ? 'R' : 'C').join(' '), [...new Set(it.map(x => x.rated))].join('/'));
