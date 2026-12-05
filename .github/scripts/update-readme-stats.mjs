import { readFile, writeFile } from "node:fs/promises";

const README_PATH = "README.md";
const LEETCODE_USERNAME = "ajitkumarsaini02";
const CODECHEF_USERNAME = "ajitsaini94";
const CODEFORCES_USERNAME = "ajitkumarsaini02";
const GFG_USERNAME = "ajitkumarsaini02";

const numberFrom = (value) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value.replace(/[^0-9.]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const fetchLeetCodeStats = async () => {
  const query = `
    query getUserStats($username: String!) {
      matchedUser(username: $username) {
        submitStatsGlobal {
          acSubmissionNum {
            difficulty
            count
          }
        }
      }
      userContestRanking(username: $username) {
        attendedContestsCount
        rating
        topPercentage
      }
      userContestRankingHistory(username: $username) {
        attended
        rating
      }
    }
  `;

  const response = await fetch("https://leetcode.com/graphql", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, variables: { username: LEETCODE_USERNAME } }),
  });

  if (!response.ok) throw new Error(`LeetCode API failed: ${response.status}`);

  const data = await response.json();
  const allStats = data?.data?.matchedUser?.submitStatsGlobal?.acSubmissionNum ?? [];
  const problems = numberFrom(
    allStats.find((item) => item?.difficulty === "All")?.count,
  );

  const ranking = data?.data?.userContestRanking;
  const history = Array.isArray(data?.data?.userContestRankingHistory)
    ? data.data.userContestRankingHistory
    : [];
  const attendedHistory = history.filter((item) => item?.attended === true);

  const contestsFromRanking = numberFrom(ranking?.attendedContestsCount);
  const contestsFromHistory = attendedHistory.length > 0 ? attendedHistory.length : null;
  const contests =
    contestsFromRanking == null
      ? contestsFromHistory
      : contestsFromHistory == null
        ? contestsFromRanking
        : Math.max(contestsFromRanking, contestsFromHistory);

  const ratingRaw = numberFrom(ranking?.rating);
  const rating = ratingRaw == null ? null : Math.round(ratingRaw);

  const peakRaw = attendedHistory.reduce(
    (max, item) => Math.max(max, numberFrom(item?.rating) ?? 0),
    ratingRaw ?? 0,
  );
  const peakRating = peakRaw > 0 ? Math.round(peakRaw) : rating;

  const topPctRaw = numberFrom(ranking?.topPercentage);
  const topPercent = topPctRaw == null ? null : Math.ceil(topPctRaw);

  return { problems, contests, rating, peakRating, topPercent };
};

const fetchCodeChefStats = async () => {
  const response = await fetch(`https://www.codechef.com/users/${CODECHEF_USERNAME}`, {
    headers: { "User-Agent": "Mozilla/5.0" },
  });
  if (!response.ok) throw new Error(`CodeChef profile failed: ${response.status}`);

  const html = await response.text();
  const rating = numberFrom(html.match(/<div class="rating-number">\s*(\d+)/)?.[1]);
  const peakRating = numberFrom(html.match(/Highest Rating\s*(\d+)/i)?.[1]) ?? rating;
  const starBlock = html.match(/<div class="rating-star">([\s\S]*?)<\/div>/)?.[1] ?? "";
  const stars = (starBlock.match(/&#9733;|★/g) || []).length || null;
  const problems = numberFrom(html.match(/Total Problems Solved:\s*(\d+)/i)?.[1]);
  const contests = numberFrom(html.match(/Contests\s*\((\d+)\)/i)?.[1]);

  return { problems, contests, rating, peakRating, stars };
};

const fetchCodeforcesStats = async () => {
  const [infoRes, statusRes, ratingRes] = await Promise.all([
    fetch(`https://codeforces.com/api/user.info?handles=${CODEFORCES_USERNAME}`),
    fetch(`https://codeforces.com/api/user.status?handle=${CODEFORCES_USERNAME}`),
    fetch(`https://codeforces.com/api/user.rating?handle=${CODEFORCES_USERNAME}`),
  ]);

  if (!infoRes.ok) throw new Error(`Codeforces user.info failed: ${infoRes.status}`);
  if (!statusRes.ok) throw new Error(`Codeforces user.status failed: ${statusRes.status}`);

  const infoData = await infoRes.json();
  const statusData = await statusRes.json();
  const ratingData = ratingRes.ok ? await ratingRes.json() : null;

  const user = infoData?.result?.[0];
  const rating = numberFrom(user?.rating);
  const peakRating = numberFrom(user?.maxRating) ?? rating;

  const solvedSet = new Set();
  for (const sub of statusData?.result ?? []) {
    if (sub?.verdict === "OK" && sub?.problem) {
      solvedSet.add(`${sub.problem.contestId ?? ""}-${sub.problem.index ?? sub.problem.name}`);
    }
  }
  const problems = solvedSet.size > 0 ? solvedSet.size : null;
  const contests = Array.isArray(ratingData?.result) ? ratingData.result.length : null;

  return { problems, contests, rating, peakRating };
};

const fetchGfgStats = async () => {
  const response = await fetch(`https://www.geeksforgeeks.org/user/${GFG_USERNAME}/`, {
    headers: { "User-Agent": "Mozilla/5.0" },
  });
  if (!response.ok) throw new Error(`GFG profile failed: ${response.status}`);

  const html = await response.text();
  const problems = numberFrom(html.match(/total_problems_solved\\?":\s*(\d+)/i)?.[1]);
  return { problems };
};

const replaceBlock = (content, key, value) => {
  const pattern = new RegExp(`<!--${key}-->[\\s\\S]*?<!--\\/${key}-->`, "g");
  return content.replace(pattern, `<!--${key}-->${value}<!--/${key}-->`);
};

const floorMilestone = (n, step = 10) => Math.floor(n / step) * step;

const main = async () => {
  const readme = await readFile(README_PATH, "utf8");
  let nextReadme = readme;

  let lc = {};
  let cc = {};
  let cf = {};
  let gfg = {};

  try {
    lc = await fetchLeetCodeStats();
    console.log("LeetCode:", lc);
  } catch (error) {
    console.log("Skipping LeetCode update:", error.message);
  }

  try {
    cc = await fetchCodeChefStats();
    console.log("CodeChef:", cc);
  } catch (error) {
    console.log("Skipping CodeChef update:", error.message);
  }

  try {
    cf = await fetchCodeforcesStats();
    console.log("Codeforces:", cf);
  } catch (error) {
    console.log("Skipping Codeforces update:", error.message);
  }

  try {
    gfg = await fetchGfgStats();
    console.log("GeeksforGeeks:", gfg);
  } catch (error) {
    console.log("Skipping GeeksforGeeks update:", error.message);
  }

  // Update individual platform table markers
  if (lc.problems != null) {
    nextReadme = replaceBlock(nextReadme, "LEETCODE_PROBLEMS", `**${lc.problems}+** Problems`);
  }
  if (lc.rating != null) {
    const peakPart =
      lc.peakRating != null && lc.topPercent != null
        ? ` *(Peak: ${lc.peakRating}, Top ${lc.topPercent}%)*`
        : lc.peakRating != null
          ? ` *(Peak: ${lc.peakRating})*`
          : "";
    nextReadme = replaceBlock(
      nextReadme,
      "LEETCODE_RATING",
      `**${lc.rating} Rating**${peakPart}`,
    );
  }

  if (cc.problems != null) {
    nextReadme = replaceBlock(nextReadme, "CODECHEF_PROBLEMS", `**${cc.problems}+** Problems`);
  }
  if (cc.rating != null && cc.stars != null) {
    const starSymbols = "★".repeat(cc.stars);
    const peakPart = cc.peakRating != null ? `, Peak: ${cc.peakRating}` : "";
    nextReadme = replaceBlock(
      nextReadme,
      "CODECHEF_RATING",
      `**${cc.stars}-Star (${starSymbols})** *(Rating: ${cc.rating}${peakPart})*`,
    );
  }

  if (cf.problems != null) {
    nextReadme = replaceBlock(nextReadme, "CODEFORCES_PROBLEMS", `**${cf.problems}+** Problems`);
  }
  if (cf.rating != null) {
    const peakPart =
      cf.peakRating != null && cf.peakRating > cf.rating ? ` *(Peak: ${cf.peakRating})*` : "";
    nextReadme = replaceBlock(
      nextReadme,
      "CODEFORCES_RATING",
      `**Rating: ${cf.rating}**${peakPart}`,
    );
  }

  if (gfg.problems != null) {
    nextReadme = replaceBlock(nextReadme, "GFG_PROBLEMS", `**${gfg.problems}+** Problems`);
  }

  // Update aggregate totals when all primary counts are available
  const knownProblems = [lc.problems, cc.problems, cf.problems, gfg.problems].filter(
    (n) => n != null,
  );
  if (knownProblems.length === 4) {
    const totalProblems = knownProblems.reduce((a, b) => a + b, 0);
    const totalRounded = floorMilestone(totalProblems, 50);
    const totalFormatted = `${totalRounded.toLocaleString("en-US")}+`;

    nextReadme = replaceBlock(nextReadme, "TOTAL_SOLVED", `${totalFormatted} DSA problems solved`);
    nextReadme = nextReadme.replace(
      /\d+%2B\+Problems\+Solved\+Across\+LeetCode/,
      `${totalRounded}%2B+Problems+Solved+Across+LeetCode`,
    );
    nextReadme = nextReadme.replace(
      /(totalSolved:\s*")[^"]*(")/,
      `$1${totalFormatted} across all coding platforms$2`,
    );
  }

  const knownContests = [lc.contests, cc.contests, cf.contests].filter((n) => n != null);
  if (knownContests.length === 3) {
    const totalContests = knownContests.reduce((a, b) => a + b, 0);
    const contestsRounded = floorMilestone(totalContests, 5);
    nextReadme = replaceBlock(nextReadme, "TOTAL_CONTESTS", `${contestsRounded}+ contests attended`);
    nextReadme = nextReadme.replace(
      /(contests:\s*")[^"]*(")/,
      `$1${contestsRounded}+ Contests & Hackathons$2`,
    );
  }

  // Update About Me JS block & Quick Highlights
  if (lc.problems != null && lc.rating != null) {
    const peakPart =
      lc.peakRating != null && lc.topPercent != null
        ? ` (Peak: ${lc.peakRating}, Top ${lc.topPercent}%)`
        : "";
    nextReadme = nextReadme.replace(
      /(leetcode:\s*")[^"]*(")/,
      `$1${lc.problems}+ Solved | Contest Rating: ${lc.rating}${peakPart}$2`,
    );
    nextReadme = replaceBlock(nextReadme, "QUICK_LC_RATING", `**LeetCode ${lc.rating} Rating**`);
  }

  if (cc.problems != null && cc.rating != null && cc.stars != null) {
    const peakPart = cc.peakRating != null ? `, Peak: ${cc.peakRating}` : "";
    nextReadme = nextReadme.replace(
      /(codechef:\s*")[^"]*(")/,
      `$1${cc.stars}★ Coder (Rating: ${cc.rating}${peakPart}) | ${cc.problems}+ Solved$2`,
    );
    nextReadme = replaceBlock(nextReadme, "QUICK_CC_STAR", `**CodeChef ${cc.stars}★**`);
  }

  if (nextReadme !== readme) {
    await writeFile(README_PATH, nextReadme, "utf8");
    console.log("README updated.");
  } else {
    console.log("No README changes needed.");
  }
};

await main();
