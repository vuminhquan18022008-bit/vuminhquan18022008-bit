import { readFile, writeFile, mkdir } from 'node:fs/promises';
const token = process.env.GITHUB_TOKEN;
if (!token) { console.log('No GITHUB_TOKEN, skipping fetch.'); process.exit(0); }
const { username } = JSON.parse(await readFile('profile/config.json', 'utf8'));
const query = `query($login:String!,$after:String){user(login:$login){
 followers{totalCount} pullRequests{totalCount} issues{totalCount}
 contributionsCollection{totalCommitContributions contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}
 repositories(first:100,after:$after,ownerAffiliations:OWNER,privacy:PUBLIC){totalCount pageInfo{hasNextPage endCursor}
  nodes{isFork stargazerCount languages(first:20){edges{size node{name}}}}}}}`;
let after = null, user, repos = [];
do {
  const res = await fetch('https://api.github.com/graphql', { method: 'POST',
    headers: { authorization: `bearer ${token}`, 'user-agent': username },
    body: JSON.stringify({ query, variables: { login: username, after } }) });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  user = json.data.user; repos.push(...user.repositories.nodes);
  const p = user.repositories.pageInfo; after = p.hasNextPage ? p.endCursor : null;
} while (after);
const languages = {};
for (const r of repos.filter(r => !r.isFork))
  for (const e of r.languages.edges) languages[e.node.name] = (languages[e.node.name] ?? 0) + e.size;
const c = user.contributionsCollection;
await mkdir('profile/data', { recursive: true });
await writeFile('profile/data/github.json', JSON.stringify({
  total: c.contributionCalendar.totalContributions,
  days: c.contributionCalendar.weeks.flatMap(w => w.contributionDays.map(d => [d.date, d.contributionCount])),
  commits: c.totalCommitContributions, prs: user.pullRequests.totalCount, issues: user.issues.totalCount,
  stars: repos.reduce((s, r) => s + r.stargazerCount, 0), repos: user.repositories.totalCount,
  followers: user.followers.totalCount, languages }, null, 1));
console.log('Saved profile/data/github.json');
