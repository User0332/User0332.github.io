import { writeFile } from 'node:fs/promises';

const owner = 'User0332';
const featuredRepoNames = [
  'uncommon-language-framework/runtime',
  'dotnet/BenchmarkDotNet',
  'User0332/regisbooks',
  'User0332/UntypedScript'
];

const token = process.env.GH_PAT || process.env.GITHUB_TOKEN;
const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'user0332-github-io-updater',
  ...(token ? { Authorization: `Bearer ${token}` } : {})
};

async function fetchJson(url, opts = {}) {
  const resp = await fetch(url, opts);
  if (!resp.ok) {
    throw new Error(`${resp.status} ${resp.statusText} for ${url}`);
  }
  return { data: await resp.json(), link: resp.headers.get('link') };
}

async function fetchAllCount(url, countPage) {
  let total = 0;
  let next = url;
  while (next) {
    const { data, link } = await fetchJson(next, { headers });
    total += countPage(data);
    next = link?.match(/<([^>]+)>;\s*rel="next"/)?.[1] || null;
  }
  return total;
}

async function getRepoDetails(repoName, colors) {
  const [{ data }, commits, prs, issues, { data: langs }] = await Promise.all([
    fetchJson(`https://api.github.com/repos/${repoName}`, { headers }),
    fetchAllCount(`https://api.github.com/repos/${repoName}/commits?author=${owner}&per_page=100`, d => d.length),
    fetchJson(`https://api.github.com/search/issues?q=repo:${repoName}+type:pr+is:merged+author:${owner}&per_page=1`, { headers }).then(r => r.data.total_count),
    fetchJson(`https://api.github.com/search/issues?q=repo:${repoName}+is:issue+author:${owner}&per_page=1`, { headers }).then(r => r.data.total_count),
    fetchJson(`https://api.github.com/repos/${repoName}/languages`, { headers })
  ]);

  const totalBytes = Object.values(langs).reduce((sum, bytes) => sum + bytes, 0);
  const languages = Object.entries(langs)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, bytes]) => ({
      name,
      percent: `${((bytes / totalBytes) * 100).toFixed(1)}%`,
      color: colors[name]?.color || '#ededed'
    }));

  return {
    name: repoName,
    stargazers: data.stargazers_count.toLocaleString('en-US', {
      notation: 'compact',
      compactDisplay: 'short',
      maximumFractionDigits: 1
    }).toLowerCase(),
    description: data.description,
    commits,
    prs,
    issues,
    languages
  };
}

const { data: colors } = await fetchJson('https://raw.githubusercontent.com/ozh/github-colors/master/colors.json');
const repos = [];
for (const repoName of featuredRepoNames) {
  repos.push(await getRepoDetails(repoName, colors));
}

await writeFile('_data/featured_repos.json', `${JSON.stringify(repos, null, 2)}\n`);
